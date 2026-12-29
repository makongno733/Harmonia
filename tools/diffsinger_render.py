#!/usr/bin/env python3
"""KITHARA DiffSinger 本地渲染 helper（Chiaki 声库，OpenVPI DiffSinger 接口）。

输入：JSON（音符 + 歌词 + 语言），输出：44.1 kHz 单声道 WAV。
只做本地推理，不上传、不联网；模型与声库不进 APP 包。
用法：
  ds-env/bin/python tools/diffsinger_render.py --voicebank installers/Chiaki/Chiaki \
      --spec /tmp/spec.json --out /tmp/out.wav
"""
import argparse, json, math, re, struct, sys, os
import numpy as np
import onnxruntime as ort

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
try:
    import g2p  # 英语 CMUdict、法语规则、中文拼音、日语假名/罗马音
except Exception:  # pragma: no cover
    g2p = None

SAMPLE_RATE = 44100
HOP = 512
FPS = SAMPLE_RATE / HOP  # 86.13 帧/秒


def _unit(value, fallback):
    try:
        number = float(value)
    except (TypeError, ValueError):
        return fallback
    if not math.isfinite(number):
        return fallback
    return max(0.0, min(1.0, number))


def sample_curve(points, progress, minimum, maximum, fallback):
    values = {}
    for point in (points or [])[:65]:
        at, value = point.get('at'), point.get('value')
        if isinstance(at, (float, int)) and isinstance(value, (float, int)) and math.isfinite(at) and math.isfinite(value):
            values[min(1, max(0, at))] = min(maximum, max(minimum, value))
    if not values:
        return fallback
    ordered = sorted(values.items())
    return np.interp(progress, [item[0] for item in ordered], [item[1] for item in ordered])


def pitch_curve(notes, expression):
    """Build one F0 value per acoustic frame, in Hz."""
    expression = expression or {}

    def bounded(key, maximum):
        try:
            value = float(expression.get(key, 0))
        except (TypeError, ValueError):
            return 0.0
        return min(maximum, max(0.0, value)) if math.isfinite(value) else 0.0

    portamento = bounded('portamento', 0.5)
    vibrato = bounded('vibrato', 2.0)
    rate = bounded('vibratoRate', 12.0)
    auto_scoop = bool(expression.get('autoScoop', False))
    scoop_semis = float(expression.get('scoopSemis') or 0.0)
    scoop_sec = max(0.0, min(0.12, float(expression.get('scoopSec') or 0.0)))
    overshoot_val = max(0.0, min(0.8, float(expression.get('overshoot') or 0.0)))
    fall_semis = float(expression.get('fallSemis') or 0.0)
    curves = []
    previous = None
    prev_was_rest = True
    for idx_n, item in enumerate(notes):
        midi = item['midi']
        frames = item['frames']
        is_rest = bool(item.get('rest'))
        next_is_rest = idx_n + 1 >= len(notes) or bool(notes[idx_n + 1].get('rest'))
        pit = max(-12.0, min(12.0, float(item.get('pit') or 0.0)))
        vib_scale = max(0.0, min(2.0, float(item.get('vib') if item.get('vib') is not None else 1.0)))
        time = np.arange(frames) / FPS
        dur_sec = max(1e-3, frames / FPS)
        pitches = np.full(frames, float(midi))
        if not is_rest and previous is not None and not prev_was_rest and previous != midi and portamento:
            glide = min(portamento, 0.55 * dur_sec)
            progress = np.minimum(1, time / glide)
            smooth = progress ** 2 * (3 - 2 * progress)
            pitches += (previous - midi) * (1 - smooth)
        # SynthV AI / DECO*27 起音短滑音（しゃくり）+ 微过冲 + 乐句尾音自然下坠
        if not is_rest and auto_scoop and scoop_semis and scoop_sec > 0 and dur_sec >= 0.16 and not item.get('pitCurve'):
            leap = (midi - previous) if (previous is not None and not prev_was_rest) else 0
            if prev_was_rest or leap >= 3:
                eff_sec = min(scoop_sec, dur_sec * 0.24)
                eff_semi = scoop_semis if prev_was_rest else max(-2.6, scoop_semis * (0.78 + min(0.42, leap * 0.06)))
                t_sc = np.clip(time / max(1e-4, eff_sec), 0.0, 1.0)
                curve_sc = 1.0 - np.power(1.0 - t_sc, 2.4)
                pitches += eff_semi * (1.0 - curve_sc)
                if overshoot_val and leap >= 3:
                    mask_ov = (time >= eff_sec * 0.7) & (time < eff_sec * 1.8)
                    if np.any(mask_ov):
                        p_ov = np.clip((time[mask_ov] - eff_sec * 0.7) / max(1e-4, eff_sec * 1.1), 0.0, 1.0)
                        pitches[mask_ov] += overshoot_val * np.sin(np.pi * p_ov)
        progress = time * FPS / frames
        vib_scale = sample_curve(item.get('vibCurve'), progress, 0, 2, vib_scale)
        if not is_rest and vibrato and rate:
            phase_time = np.maximum(0, time - 0.14)
            envelope = np.minimum(1, phase_time / 0.09)
            pitches += vibrato * vib_scale * envelope * np.sin(2 * np.pi * rate * phase_time)
        drawn_pitch = sample_curve(item.get('pitCurve'), progress, -2, 2, None)
        if drawn_pitch is not None:
            pitches += drawn_pitch
        elif pit:
            start = dur_sec * 0.45
            ramp = np.clip((time - start) / max(1e-3, dur_sec - start), 0.0, 1.0)
            pitches += pit * (0.5 - 0.5 * np.cos(np.pi * ramp))
        elif not is_rest and auto_scoop and fall_semis and next_is_rest and dur_sec >= 0.50:
            mask_f = progress > 0.82
            if np.any(mask_f):
                tf = np.clip((progress[mask_f] - 0.82) / 0.18, 0.0, 1.0)
                pitches[mask_f] += fall_semis * (tf * tf)
        curves.append(440 * np.exp2((pitches - 69) / 12))
        if not is_rest:
            previous = midi
        prev_was_rest = is_rest
    return np.concatenate(curves).astype(np.float32)[None, :]

# 假名 → 音素（Chiaki 的 ja 音素集：辅音 + 元音 + N）
KANA = {
 'あ':'a','い':'i','う':'u','え':'e','お':'o',
 'か':'k a','き':'k i','く':'k u','け':'k e','こ':'k o',
 'さ':'s a','し':'sh i','す':'s u','せ':'s e','そ':'s o',
 'た':'t a','ち':'ch i','つ':'ts u','て':'t e','と':'t o',
 'な':'n a','に':'n i','ぬ':'n u','ね':'n e','の':'n o',
 'は':'h a','ひ':'h i','ふ':'f u','へ':'h e','ほ':'h o',
 'ま':'m a','み':'m i','む':'m u','め':'m e','も':'m o',
 'や':'y a','ゆ':'y u','よ':'y o',
 'ら':'r a','り':'r i','る':'r u','れ':'r e','ろ':'r o',
 'わ':'w a','を':'o','ん':'N',
 'が':'g a','ぎ':'g i','ぐ':'g u','げ':'g e','ご':'g o',
 'ざ':'z a','じ':'j i','ず':'z u','ぜ':'z e','ぞ':'z o',
 'だ':'d a','ぢ':'j i','づ':'z u','で':'d e','ど':'d o',
 'ば':'b a','び':'b i','ぶ':'b u','べ':'b e','ぼ':'b o',
 'ぱ':'p a','ぴ':'p i','ぷ':'p u','ぺ':'p e','ぽ':'p o',
}
SMALL = {'ゃ':'y a','ゅ':'y u','ょ':'y o'}
ROMAJI = {'a':'a','i':'i','u':'u','e':'e','o':'o','ka':'k a','ki':'k i','ku':'k u','ke':'k e','ko':'k o',
 'sa':'s a','shi':'sh i','su':'s u','se':'s e','so':'s o','ta':'t a','chi':'ch i','tsu':'ts u','te':'t e','to':'t o',
 'na':'n a','ni':'n i','nu':'n u','ne':'n e','no':'n o','ha':'h a','hi':'h i','fu':'f u','he':'h e','ho':'h o',
 'ma':'m a','mi':'m i','mu':'m u','me':'m e','mo':'m o','ya':'y a','yu':'y u','yo':'y o','ra':'r a','ri':'r i',
 'ru':'r u','re':'r e','ro':'r o','wa':'w a','n':'N','ga':'g a','gi':'g i','gu':'g u','ge':'g e','go':'g o'}


def phonemes_for(lyric, language):
    text = str(lyric or '').strip()
    if not text:
        return ['SP']
    if g2p is not None and language in ('en', 'fr', 'zh'):
        return g2p.phonemes(text, language)
    if language == 'ja':
        if all(ch in KANA or ch in SMALL for ch in text):
            out = []
            i = 0
            while i < len(text):
                ch = text[i]
                if i + 1 < len(text) and text[i + 1] in SMALL:
                    base = KANA.get(ch, '')
                    if base:
                        consonant = base.split(' ')[0]
                        out.append((consonant + ' ' + SMALL[text[i + 1]]).strip())
                        i += 2
                        continue
                out.append(KANA.get(ch, 'a'))
                i += 1
            # CV 合并为「辅音 元音」两组音素
            seq = []
            for item in out:
                seq.extend(item.split(' '))
            return seq or ['SP']
        low = text.lower()
        if low in ROMAJI:
            return ROMAJI[low].split(' ')
        # 逐音节贪心
        seq, i = [], 0
        while i < len(low):
            for size in (3, 2, 1):
                piece = low[i:i + size]
                if piece in ROMAJI:
                    seq.extend(ROMAJI[piece].split(' '))
                    i += size
                    break
            else:
                i += 1
        return seq or ['SP']
    if language == 'zh':
        # 拼音：声母 + 韵母
        initials = ['zh','ch','sh','b','p','m','f','d','t','n','l','g','k','h','j','q','x','r','z','c','s','y','w']
        plain = text.lower()
        initial = next((item for item in initials if plain.startswith(item)), '')
        final = plain[len(initial):] or plain
        return ([initial] if initial else []) + [final]
    return [text]


def allocate_frames(weights, frames, strict=True):
    """把整数声学帧按权重分给各音素：先保底 1 帧，余数按小数部分从大到小补。

    与 app/src/vocal/articulation.mjs 的 diffSingerAllocation() 必须逐帧一致，
    界面显示的“实际帧”就是这里算出来的结果。
    """
    weights = np.asarray(weights, dtype=np.float64)
    count = int(weights.shape[0])
    if count <= 0:
        return []
    if np.any(~np.isfinite(weights)) or np.any(weights <= 0) or np.any(weights > 10000):
        raise ValueError('音素时长权重无效')
    if frames < count:
        if strict:
            raise ValueError('音符太短，至少需要给每个音素保留一个声学帧')
        return [1] * count
    quotas = weights / weights.sum() * (frames - count)
    allocation = np.floor(quotas).astype(int) + 1
    left = frames - int(allocation.sum())
    if left > 0:
        allocation[np.argsort(-(quotas % 1), kind='stable')[:left]] += 1
    return [int(value) for value in allocation]


def plan_timing(spec):
    """只算时间分配（不跑模型）：给界面/验收核对“显示 = 实际”。"""
    out = []
    for note in spec.get('notes', []):
        explicit = note.get('phonemes') or []
        seconds = float(note.get('duration') or 0)
        frames = max(1, int(round(seconds * FPS)))
        if explicit:
            weights = [item['weight'] for item in explicit]
            try:
                allocation = allocate_frames(weights, frames, strict=False)
            except ValueError as error:
                out.append({'error': str(error), 'frames': frames})
                continue
            symbols = [item['symbol'] for item in explicit]
        else:
            symbols = phonemes_for(note.get('lyric', ''), spec.get('language', 'ja'))
            per = max(1, frames // max(1, len(symbols)))
            allocation = [per] * (len(symbols) - 1) + [max(1, frames - per * (len(symbols) - 1))] if symbols else []
        out.append({
            'symbols': symbols,
            'frames': frames,
            'allocation': allocation,
            'ms': [round(value / FPS * 1000, 3) for value in allocation],
            'totalFrames': int(sum(allocation)),
        })
    return {'fps': FPS, 'notes': out}


_DSDICT_CACHE = {}
_SESSION_CACHE = {}


def _discover_file(root, patterns):
    import glob
    for pat in patterns:
        hits = sorted(glob.glob(os.path.join(root, pat), recursive=True))
        for h in hits:
            if os.path.isfile(h):
                return h
    return None


def _get_sessions(root):
    """常驻内存 ONNX 会话池（多线程优化），自动发现任意 DiffSinger 声库的声学模型、声码器与说话人向量。"""
    if root in _SESSION_CACHE:
        return _SESSION_CACHE[root]
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = min(8, max(2, os.cpu_count() or 4))
    opts.inter_op_num_threads = 2
    opts.graph_optimization_level = ort.GraphOptimizationLevel.ORT_ENABLE_ALL

    phon_path = _discover_file(root, ['files/phonemes.json', 'phonemes.json', '**/phonemes.json'])
    if not phon_path:
        raise FileNotFoundError(f'声库缺少 phonemes.json：{root}')
    langs_path = _discover_file(root, ['files/languages.json', 'languages.json', '**/languages.json'])
    acoustic_path = _discover_file(root, ['files/acoustic.onnx', 'acoustic.onnx', '**/*acoustic*.onnx'])
    if not acoustic_path:
        raise FileNotFoundError(f'声库缺少 acoustic.onnx：{root}')
    vocoder_path = _discover_file(root, ['dsvocoder/*.onnx', 'vocoder/*.onnx', 'files/*vocoder*.onnx', '**/*vocoder*.onnx', '**/*hifigan*.onnx'])
    if not vocoder_path:
        raise FileNotFoundError(f'声库缺少声码器 .onnx：{root}')
    embed_path = _discover_file(root, ['embeds/*.emb', '*.emb', '**/*.emb'])

    with open(phon_path, 'r', encoding='utf-8') as fh:
        phon = json.load(fh)
    if langs_path:
        with open(langs_path, 'r', encoding='utf-8') as fh:
            langs = json.load(fh)
    else:
        langs = {'ja': 0}

    acoustic = ort.InferenceSession(acoustic_path, sess_options=opts, providers=['CPUExecutionProvider'])
    vocoder = ort.InferenceSession(vocoder_path, sess_options=opts, providers=['CPUExecutionProvider'])
    bundle = {
        'phon': phon,
        'langs': langs,
        'embed': np.fromfile(embed_path, dtype=np.float32) if embed_path else None,
        'acoustic': acoustic,
        'acoustic_inputs': {inp.name for inp in acoustic.get_inputs()},
        'vocoder': vocoder,
        'lv': None,
        'var': None,
        'var_inputs': set(),
        'phon_v': None,
        'inv_phon': None,
    }
    lv_path = _discover_file(root, ['files/linguistic-variance.onnx', 'linguistic-variance.onnx'])
    var_path = _discover_file(root, ['files/variance.onnx', 'variance.onnx'])
    phon_v_path = _discover_file(root, ['files/phonemes-variance.json', 'phonemes-variance.json'])
    if lv_path and var_path and phon_v_path:
        with open(phon_v_path, 'r', encoding='utf-8') as fh:
            bundle['phon_v'] = json.load(fh)
        bundle['inv_phon'] = {v: k for k, v in bundle['phon'].items()}
        bundle['lv'] = ort.InferenceSession(lv_path, sess_options=opts, providers=['CPUExecutionProvider'])
        bundle['var'] = ort.InferenceSession(var_path, sess_options=opts, providers=['CPUExecutionProvider'])
        bundle['var_inputs'] = {inp.name for inp in bundle['var'].get_inputs()}
    _SESSION_CACHE[root] = bundle
    return bundle


def load_dsdict(root, language):
    """解析 OpenUtau DiffSinger 官方 dsdict-<lang>.yaml（零第三方依赖），返回 (entries_map, vowel_symbols)。"""
    key = (root, language)
    if key in _DSDICT_CACHE:
        return _DSDICT_CACHE[key]
    entries = {}
    vowels = set()
    candidates = [
        f'{root}/dsdur/dsdict-{language}.yaml',
        f'{root}/dsdur/dsdict.yaml',
        f'{root}/dsdict-{language}.yaml',
    ]
    path = next((p for p in candidates if os.path.exists(p)), None)
    if path:
        entry_re = re.compile(r'-\s*\{grapheme:\s*"?([^",}]+)"?\s*,\s*phonemes:\s*\[([^\]]*)\]\}')
        sym_re = re.compile(r'-\s*\{symbol:\s*([^,\s}]+)\s*,\s*type:\s*([^,\s}]+)\}')
        with open(path, 'r', encoding='utf-8', errors='ignore') as fh:
            for line in fh:
                m = entry_re.search(line)
                if m:
                    g = m.group(1).strip()
                    phs = [p.strip().strip('"\'') for p in m.group(2).split(',') if p.strip()]
                    if g and phs and g not in entries:
                        entries[g] = phs
                    continue
                s = sym_re.search(line)
                if s:
                    sym, typ = s.group(1).strip(), s.group(2).strip().lower()
                    if typ in ('vowel', 'diphthong', 'glide'):
                        vowels.add(sym)
    _DSDICT_CACHE[key] = (entries, vowels)
    return entries, vowels


def _kata_to_hira(text):
    return ''.join(chr(ord(c) - 0x60) if 0x30A1 <= ord(c) <= 0x30F6 else c for c in text)


def natural_allocate_frames(keys, frames, vowel_symbols):
    """按 OpenUtau 人声发音规律分配帧数：辅音保持自然短促（~45-70ms），元音承接绝大部分长音。"""
    count = len(keys)
    if count <= 1:
        return [frames] if count == 1 else []
    if frames <= count:
        return [1] * count

    def is_vowel(sym):
        if sym in vowel_symbols:
            return True
        bare = sym.split('/')[-1]
        return bare in ('a', 'i', 'u', 'e', 'o', 'N', 'aa', 'ah', 'ax', 'ae', 'ao', 'eh', 'er', 'ey', 'ih', 'iy', 'ow', 'uh', 'uw', 'ai', 'ei', 'ou', 'ia', 'ie', 'iE', 'io', 'iu', 'ua', 'uo', 'ui', 'v', 'vE', 'an', 'en', 'in', 'un', 'ang', 'eng', 'ing', 'ong', 'U', 'I')

    vowel_indices = [i for i, k in enumerate(keys) if is_vowel(k)]
    if not vowel_indices:
        vowel_indices = [count - 1]

    alloc = [0] * count
    cons_budget_max = max(1, int(frames * 0.22))
    used = 0
    for i, k in enumerate(keys):
        if i in vowel_indices:
            continue
        bare = k.split('/')[-1]
        # 紧致清脆咬字：流音/滑音 3 帧 (~35ms)，爆破/摩擦辅音 5 帧 (~58ms)
        target = 3 if bare in ('y', 'w', 'r', 'l', 'cl') else 5
        c_frames = max(1, min(target, cons_budget_max))
        alloc[i] = c_frames
        used += c_frames

    # 防止辅音总计抢占元音空间
    min_vowel_total = len(vowel_indices)
    if used > frames - min_vowel_total:
        scale = max(0.1, (frames - min_vowel_total) / max(1, used))
        used = 0
        for i in range(count):
            if i not in vowel_indices:
                alloc[i] = max(1, int(round(alloc[i] * scale)))
                used += alloc[i]
        while used > frames - min_vowel_total:
            for i in range(count):
                if i not in vowel_indices and alloc[i] > 1 and used > frames - min_vowel_total:
                    alloc[i] -= 1
                    used -= 1

    rem = max(min_vowel_total, frames - used)
    per_v = rem // len(vowel_indices)
    extra = rem - per_v * len(vowel_indices)
    for idx_pos, vi in enumerate(vowel_indices):
        alloc[vi] = per_v + (1 if idx_pos == len(vowel_indices) - 1 else 0) * extra
    return alloc


def _detect_note_lang(text, default_lang, available_langs):
    """按单音符歌词字形自动匹配最合适的 Chiaki 语言，彻底杜绝跨语种静音或报错。"""
    if not text:
        return default_lang
    # 含平假名/片假名 -> 日语
    if any(0x3040 <= ord(c) <= 0x30FF for c in text) and 'ja' in available_langs:
        return 'ja'
    # 含中文汉字 -> 中文（Chiaki 原生支持 zh）
    if any(0x4E00 <= ord(c) <= 0x9FFF for c in text) and 'zh' in available_langs:
        return 'zh'
    return default_lang


def build(voicebank, spec):
    root = voicebank.rstrip('/')
    sess = _get_sessions(root)
    phon = sess['phon']
    langs = sess['langs']
    req_language = str(spec.get('language') or 'ja').lower()
    if req_language in langs:
        language = req_language
    elif req_language in ('ko', 'jp'):
        language = 'ja' if 'ja' in langs else next(iter(langs))
    elif req_language in ('de', 'it', 'es', 'la'):
        language = 'en' if 'en' in langs else ('fr' if 'fr' in langs else next(iter(langs)))
    else:
        language = 'ja' if 'ja' in langs else next(iter(langs))
    lang_id = langs[language]
    ds_entries, vowel_symbols = load_dsdict(root, language)

    # 在乐句首尾填充 10 帧（~116ms）SP 静音边界，对齐 OpenUtau 推理边界，渲染后精确裁掉
    SP_PAD = 10
    sp_id = phon.get('SP', 0)
    clamp_midi = lambda p: max(36, min(96, int(round(float(p))) if p is not None else 60))
    first_midi = next((clamp_midi(n.get('pitch', 60)) for n in spec.get('notes', []) if not n.get('rest')), 60)
    last_midi = next((clamp_midi(n.get('pitch', 60)) for n in reversed(spec.get('notes', [])) if not n.get('rest')), first_midi)

    tokens, token_langs, durations, note_frames = [sp_id], [0], [SP_PAD], [
        {'midi': first_midi, 'frames': SP_PAD, 'open': 1.0, 'breath': 0.0, 'velocity': 0.8, 'rest': True}
    ]
    for note in spec.get('notes', []):
        raw_dur = float(note.get('duration') or 0.25)
        if not math.isfinite(raw_dur):
            raw_dur = 0.25
        seconds = max(0.045, min(16.0, raw_dur))
        frames = max(1, int(round(seconds * FPS)))
        lyric_raw = str(note.get('lyric', '') or '').strip()
        is_rest = bool(note.get('rest')) or lyric_raw in ('', 'SP', 'R', '-')
        if is_rest:
            tokens.append(sp_id)
            token_langs.append(0)
            durations.append(frames)
            prev_midi = note_frames[-1]['midi'] if note_frames else first_midi
            note_frames.append({
                'midi': prev_midi, 'frames': frames, 'open': 1.0, 'breath': 0.0, 'velocity': 0.8, 'rest': True
            })
            continue

        note_lang = _detect_note_lang(lyric_raw, language, langs)
        note_lang_id = langs.get(note_lang, lang_id)
        note_ds_entries, note_vowels = load_dsdict(root, note_lang) if note_lang != language else (ds_entries, vowel_symbols)

        explicit = note.get('phonemes') or []
        if len(explicit) > 32:
            raise ValueError('一个音符最多包含 32 个音素')
        if explicit:
            seq = [item['symbol'] for item in explicit]
        else:
            # 优先查 Chiaki 官方 OpenUtau dsdict 词典（支持假名、片假名、拗音、拼音、英语）
            lookup_keys = [lyric_raw, _kata_to_hira(lyric_raw), lyric_raw.lower()]
            dict_hit = next((note_ds_entries[k] for k in lookup_keys if k in note_ds_entries), None)
            if dict_hit:
                seq = dict_hit
            else:
                seq = phonemes_for(_kata_to_hira(lyric_raw) if note_lang == 'ja' else lyric_raw, note_lang)
                # 若当前语言查不到有效音素且歌词是纯英文字母，自动跨语种尝试英语 G2P
                if (not seq or seq == ['SP']) and re.match(r'^[A-Za-z]+$', lyric_raw) and 'en' in langs:
                    note_lang = 'en'
                    note_lang_id = langs['en']
                    en_entries, note_vowels = load_dsdict(root, 'en')
                    seq = en_entries.get(lyric_raw.lower()) or phonemes_for(lyric_raw, 'en')
            if not seq or seq == ['SP']:
                seq = ['a']

        ids, resolved_keys, resolved_langs = [], [], []
        for ph in seq:
            if ph in ('SP', 'AP', 'cl', 'vf', 'wh', 'hh') and ph in phon:
                ids.append(phon[ph])
                resolved_keys.append(ph)
                resolved_langs.append(0)
                continue
            key = ph if '/' in ph else f'{note_lang}/{ph}'
            if key not in phon:
                key = ph.lower() if '/' in ph else f'{note_lang}/{ph.lower()}'
            if explicit and key not in phon:
                raise ValueError(f'{note_lang} 声库没有手动指定的音素 {ph}')
            if key not in phon:
                for fallback in ('ah', 'a', 'aa', 'ax'):
                    if f'{note_lang}/{fallback}' in phon:
                        key = f'{note_lang}/{fallback}'
                        break
            if key in phon:
                ids.append(phon[key])
                resolved_keys.append(key)
                resolved_langs.append(langs.get(key.split('/')[0], note_lang_id) if '/' in key else note_lang_id)
        if not ids:
            fb_key = next((f'{note_lang}/{fb}' for fb in ('a', 'ah', 'aa') if f'{note_lang}/{fb}' in phon), None)
            if fb_key:
                ids, resolved_keys, resolved_langs = [phon[fb_key]], [fb_key], [note_lang_id]
            else:
                continue
        if explicit:
            weights = [item['weight'] for item in explicit]
            allocation = allocate_frames(weights, frames, strict=True)
        else:
            allocation = natural_allocate_frames(resolved_keys, frames, note_vowels)
        tokens.extend(ids)
        token_langs.extend(resolved_langs)
        durations.extend(allocation)
        total = int(sum(allocation))
        note_frames.append({
            'midi': clamp_midi(note.get('pitch', 60)),
            'frames': total,
            'pit': note.get('pit'),
            'vib': note.get('vib'),
            'pitCurve': note.get('pitCurve'),
            'vibCurve': note.get('vibCurve'),
            'open': _unit(note.get('open'), 1.0),
            'breath': _unit(note.get('breath'), 0.0),
            'velocity': _unit(note.get('velocity'), 0.8),
        })

    if len(tokens) <= 1:
        raise ValueError('没有可渲染的音素')

    tokens.append(sp_id)
    token_langs.append(0)
    durations.append(SP_PAD)
    note_frames.append({'midi': last_midi, 'frames': SP_PAD, 'open': 1.0, 'breath': 0.0, 'velocity': 0.8, 'rest': True})

    n_frames = sum(durations)
    f0 = pitch_curve(note_frames, spec.get('expression'))
    midi_curve = (69.0 + 12.0 * np.log2(np.maximum(f0, 20.0) / 440.0)).astype(np.float32)

    embed = sess['embed']
    spk = None
    if embed is not None and embed.size > 0:
        spk = np.tile(embed, (1, n_frames, 1)).astype(np.float32)
    elif 'spk_embed' in sess['acoustic_inputs']:
        raise SystemExit(f'声库模型需要 spk_embed，但未在 {root} 中找到 .emb 文件')

    # 1) OpenUtau 完整神经方差管线（常驻会话池，免重复加载）
    user_breath = np.concatenate([
        np.full(item['frames'], item['breath'], dtype=np.float32) for item in note_frames
    ])[:n_frames] if note_frames else np.zeros(n_frames, dtype=np.float32)
    if user_breath.shape[0] < n_frames:
        user_breath = np.pad(user_breath, (0, n_frames - user_breath.shape[0]))

    durs_arr = np.array([durations], dtype=np.int64)
    langs_arr = np.array([token_langs], dtype=np.int64)
    tension_boost = float((spec.get('expression') or {}).get('tensionBoost') or 0.0)

    if sess['lv'] is not None and sess['var'] is not None:
        phon_v = sess['phon_v']
        inv_phon = sess['inv_phon']
        tokens_v = [phon_v.get(inv_phon.get(tid, 'SP'), phon_v.get('SP', 0)) for tid in tokens]
        lv_feeds = {
            'tokens': np.array([tokens_v], dtype=np.int64),
            'languages': langs_arr,
            'ph_dur': durs_arr,
        }
        lv_expected = {inp.name for inp in sess['lv'].get_inputs()}
        enc_v = sess['lv'].run(None, {k: v for k, v in lv_feeds.items() if k in lv_expected})[0]
        var_feeds = {
            'encoder_out': enc_v,
            'ph_dur': durs_arr,
            'pitch': midi_curve,
            'breathiness': np.zeros((1, n_frames), dtype=np.float32),
            'tension': np.zeros((1, n_frames), dtype=np.float32),
            'retake': np.ones((1, n_frames, 2), dtype=bool),
            'steps': np.array(6, dtype=np.int64),
        }
        if spk is not None:
            var_feeds['spk_embed'] = spk
        bre_pred, ten_pred = sess['var'].run(None, {k: v for k, v in var_feeds.items() if k in sess['var_inputs']})
        breathiness_db = np.clip(bre_pred + user_breath[None, :] * 12.0, -48.0, -14.0).astype(np.float32)
        tension_db = np.clip(ten_pred + tension_boost, -6.0, 9.0).astype(np.float32)
    else:
        breathiness_db = np.clip(-34.0 + user_breath[None, :] * 14.0, -48.0, -14.0).astype(np.float32)
        tension_db = np.full((1, n_frames), 2.0 + tension_boost, dtype=np.float32)

    all_feeds = {
        'tokens': np.array([tokens], dtype=np.int64),
        'languages': langs_arr,
        'durations': durs_arr,
        'f0': f0,
        'tension': tension_db,
        'breathiness': breathiness_db,
        'gender': np.zeros((1, n_frames), dtype=np.float32),
        'velocity': np.ones((1, n_frames), dtype=np.float32),
        'depth': np.array(0.3, dtype=np.float32),
        'steps': np.array(int(spec.get('steps', 6)), dtype=np.int64),
    }
    if spk is not None:
        all_feeds['spk_embed'] = spk
    feeds = {k: v for k, v in all_feeds.items() if k in sess['acoustic_inputs']}
    mel = sess['acoustic'].run(None, feeds)[0]
    wav = sess['vocoder'].run(None, {'mel': mel.astype(np.float32), 'f0': f0})[0][0]
    wav = np.asarray(wav, dtype=np.float32)
    wav = apply_expression(wav, note_frames, SAMPLE_RATE)
    # 精确裁去首尾 SP 填充帧，保持与时间轴逐采样对齐
    pad_samples = SP_PAD * HOP
    if wav.shape[0] > pad_samples * 2:
        wav = wav[pad_samples:-pad_samples]
    # 音频安全净化：过滤 NaN/Inf、去除微弱直流偏置、温和防削波上限
    wav = np.nan_to_num(wav, nan=0.0, posinf=0.0, neginf=0.0).astype(np.float32)
    if wav.size > 64:
        wav = wav - float(np.mean(wav))
    return wav, mel.shape


def apply_expression(samples, note_frames, rate):
    """逐音符后处理，和 UTAU 引擎同一套语义：

    - OPE 张口度：一阶低通（1 = 原样，越低越闷）
    - DYN 音量：0.35 + 0.65 * velocity 的增益曲线
    """
    if not note_frames:
        return samples
    total = len(samples)
    offset = 0
    for item in note_frames:
        frames = int(item['frames'])
        # 声学帧 → 采样点（FPS 帧对应 vocoder 的上采样倍率）
        start = int(round(offset / FPS * rate))
        end = int(round((offset + frames) / FPS * rate))
        offset += frames
        if end <= start:
            continue
        start = max(0, min(total - 1, start))
        end = max(start + 1, min(total, end))
        samples[start:end] *= 0.35 + 0.65 * float(item['velocity'])
        openness = float(item['open'])
        if openness >= 0.999:
            continue
        cutoff = 420.0 + 7600.0 * openness * openness
        alpha = 1.0 - math.exp(-2.0 * math.pi * cutoff / rate)
        state = float(samples[start])
        segment = samples[start:end]
        # Sweep a broad first-formant resonance as the virtual mouth closes.
        center = 290.0 + 570.0 * openness
        omega = 2.0 * math.pi * center / rate
        resonance = math.sin(omega) / 2.4
        a1, a2 = -2.0 * math.cos(omega) / (1.0 + resonance), (1.0 - resonance) / (1.0 + resonance)
        b0 = resonance / (1.0 + resonance)
        x1 = x2 = state
        y1 = y2 = 0.0
        fade = max(1, min(int(rate * 0.007), len(segment) // 2))
        for index in range(segment.shape[0]):
            dry = float(segment[index])
            state += alpha * (dry - state)
            band = b0 * (dry - x2) - a1 * y1 - a2 * y2
            x2, x1, y2, y1 = x1, dry, y1, band
            mix = min(1.0, index / fade, (len(segment) - 1 - index) / fade)
            segment[index] = dry + mix * (state + 0.26 * (1.0 - openness) * band - dry)
    return samples


def write_wav(path, samples):
    data = np.clip(samples, -1.0, 1.0)
    pcm = (data * 32767).astype('<i2').tobytes()
    with open(path, 'wb') as handle:
        handle.write(b'RIFF' + struct.pack('<I', 36 + len(pcm)) + b'WAVEfmt ')
        handle.write(struct.pack('<IHHIIHH', 16, 1, 1, SAMPLE_RATE, SAMPLE_RATE * 2, 2, 16))
        handle.write(b'data' + struct.pack('<I', len(pcm)) + pcm)


def run_daemon():
    """常驻渲染进程：模型只加载一次，通过 JSON Lines 极速连续出声。"""
    for raw in sys.stdin:
        line = raw.strip()
        if not line:
            continue
        req_id = None
        try:
            req = json.loads(line)
            req_id = req.get('id')
            vb = req['voicebank']
            spec = req['spec']
            out_path = req['out']
            samples, mel_shape = build(vb, spec)
            peak_value = float(np.abs(samples).max()) if len(samples) else 0.0
            if peak_value > 0.94:
                samples = samples * (0.94 / peak_value)
            write_wav(out_path, samples)
            peak = float(np.abs(samples).max()) if len(samples) else 0.0
            resp = {
                'id': req_id, 'ok': True, 'out': out_path,
                'seconds': round(len(samples) / SAMPLE_RATE, 3),
                'peak': round(peak, 4), 'mel': list(mel_shape)
            }
        except Exception as err:
            resp = {'id': req_id, 'ok': False, 'error': str(err)}
        sys.stdout.write(json.dumps(resp, ensure_ascii=False) + '\n')
        sys.stdout.flush()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--voicebank')
    parser.add_argument('--spec')
    parser.add_argument('--out')
    parser.add_argument('--plan', action='store_true', help='只算音素时间分配并打印，不跑模型')
    parser.add_argument('--daemon', action='store_true', help='常驻 JSONL 极速渲染模式')
    args = parser.parse_args()
    if args.daemon:
        run_daemon()
        return
    if not args.spec:
        raise SystemExit('缺少 --spec 参数')
    spec = json.load(open(args.spec))
    if args.plan:
        print(json.dumps(plan_timing(spec), ensure_ascii=False))
        return
    if not args.voicebank or not args.out:
        raise SystemExit('渲染需要 --voicebank 与 --out')
    samples, mel_shape = build(args.voicebank, spec)
    peak_value = float(abs(samples).max()) if len(samples) else 0.0
    if peak_value > 0.99:
        samples = samples * (0.99 / peak_value)
    write_wav(args.out, samples)
    peak = float(np.abs(samples).max()) if len(samples) else 0.0
    print(json.dumps({'out': args.out, 'seconds': round(len(samples) / SAMPLE_RATE, 3), 'peak': round(peak, 4), 'mel': list(mel_shape), 'tokens': sum(len(phonemes_for(n.get('lyric',''), spec.get('language','ja'))) for n in spec['notes'])}))


if __name__ == '__main__':
    main()
