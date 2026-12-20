#!/usr/bin/env python3
"""KITHARA DiffSinger 本地渲染 helper（Chiaki 声库，OpenVPI DiffSinger 接口）。

输入：JSON（音符 + 歌词 + 语言），输出：44.1 kHz 单声道 WAV。
只做本地推理，不上传、不联网；模型与声库不进 APP 包。
用法：
  ds-env/bin/python tools/diffsinger_render.py --voicebank installers/Chiaki/Chiaki \
      --spec /tmp/spec.json --out /tmp/out.wav
"""
import argparse, json, math, struct, sys, os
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
    curves = []
    previous = None
    for item in notes:
        midi = item['midi']
        frames = item['frames']
        pit = max(-12.0, min(12.0, float(item.get('pit') or 0.0)))
        vib_scale = max(0.0, min(2.0, float(item.get('vib') if item.get('vib') is not None else 1.0)))
        time = np.arange(frames) / FPS
        pitches = np.full(frames, float(midi))
        if previous is not None and previous != midi and portamento:
            # Reach the target within the note, even if a short note interrupts the glide.
            glide = min(portamento, 0.6 * frames / FPS)
            progress = np.minimum(1, time / glide)
            smooth = progress ** 2 * (3 - 2 * progress)
            pitches += (previous - midi) * (1 - smooth)
        progress = time * FPS / frames
        vib_scale = sample_curve(item.get('vibCurve'), progress, 0, 2, vib_scale)
        if vibrato and rate:
            phase_time = np.maximum(0, time - 0.12)
            envelope = np.minimum(1, phase_time / 0.08)
            pitches += vibrato * vib_scale * envelope * np.sin(2 * np.pi * rate * phase_time)
        # 逐音符 PIT：最后 55% 用余弦弯到 midi+pit（和 UTAU 引擎一致的语义）
        drawn_pitch = sample_curve(item.get('pitCurve'), progress, -2, 2, None)
        if drawn_pitch is not None:
            pitches += drawn_pitch
        elif pit:
            duration = max(1e-3, frames / FPS)
            start = duration * 0.45
            ramp = np.clip((time - start) / max(1e-3, duration - start), 0.0, 1.0)
            pitches += pit * (0.5 - 0.5 * np.cos(np.pi * ramp))
        curves.append(440 * np.exp2((pitches - 69) / 12))
        previous = midi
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


def build(voicebank, spec):
    root = voicebank.rstrip('/')
    phon = json.load(open(f'{root}/files/phonemes.json'))
    langs = json.load(open(f'{root}/files/languages.json'))
    language = spec.get('language', 'ja')
    lang_id = langs.get(language)
    if lang_id is None:
        raise SystemExit(f'Chiaki 不支持语言 {language}')

    tokens, durations, note_frames = [], [], []
    for note in spec['notes']:
        explicit = note.get('phonemes') or []
        if len(explicit) > 32:
            raise ValueError('一个音符最多包含 32 个音素')
        seq = [item['symbol'] for item in explicit] if explicit else phonemes_for(note.get('lyric', ''), language)
        ids = []
        for ph in seq:
            key = f'{language}/{ph}'
            if key not in phon:
                key = f'{language}/{ph.lower()}'
            if explicit and key not in phon:
                raise ValueError(f'{language} 声库没有手动指定的音素 {ph}')
            if key not in phon:
                # 找不到就退回该语言存在的中性元音
                for fallback in ('ah', 'a', 'aa', 'ax'):
                    if f'{language}/{fallback}' in phon:
                        key = f'{language}/{fallback}'
                        break
            ids.append(phon[key])
        if not ids:
            continue
        seconds = float(note['duration'])
        frames = max(1, int(round(seconds * FPS)))
        if explicit:
            weights = [item['weight'] for item in explicit]
            allocation = allocate_frames(weights, frames, strict=True)
        else:
            per = max(1, frames // len(ids))
            allocation = [per] * (len(ids) - 1) + [max(1, frames - per * (len(ids) - 1))]
        tokens.extend(ids)
        durations.extend(allocation)
        total = int(sum(allocation))
        note_frames.append({
            'midi': int(note['pitch']),
            'frames': total,
            'pit': note.get('pit'),
            'vib': note.get('vib'),
            'pitCurve': note.get('pitCurve'),
            'vibCurve': note.get('vibCurve'),
            # 歌姬表情 → 模型的方差输入
            'open': _unit(note.get('open'), 1.0),
            'breath': _unit(note.get('breath'), 0.0),
            'velocity': _unit(note.get('velocity'), 0.8),
        })

    if not tokens:
        raise SystemExit('没有可渲染的音素')

    n_frames = sum(durations)
    f0 = pitch_curve(note_frames, spec.get('expression'))

    embed = np.fromfile(f'{root}/embeds/chiaki.emb', dtype=np.float32)
    if embed.size != 384:
        raise SystemExit(f'spk embed 维度异常：{embed.size}')
    spk = np.tile(embed, (1, n_frames, 1)).astype(np.float32)

    acoustic = ort.InferenceSession(f'{root}/files/acoustic.onnx', providers=['CPUExecutionProvider'])
    vocoder = ort.InferenceSession(f'{root}/dsvocoder/chiaki_vocoder_2026.11.1.onnx', providers=['CPUExecutionProvider'])
    # 表情 → 方差输入：BRE→breathiness，DYN→velocity。
    # OPE（张口度）模型没有对应输入，改用逐音符低通后处理（和 UTAU 引擎同一套语义）。
    breathiness = np.concatenate([
        np.full(item['frames'], item['breath'], dtype=np.float32) for item in note_frames
    ])[:n_frames] if note_frames else np.zeros(n_frames, dtype=np.float32)
    if breathiness.shape[0] < n_frames:
        breathiness = np.pad(breathiness, (0, n_frames - breathiness.shape[0]))
    feeds = {
        'tokens': np.array([tokens], dtype=np.int64),
        'languages': np.full((1, len(tokens)), lang_id, dtype=np.int64),
        'durations': np.array([durations], dtype=np.int64),
        'f0': f0,
        'tension': np.zeros((1, n_frames), dtype=np.float32),
        'breathiness': breathiness[None, :].astype(np.float32),
        'gender': np.zeros((1, n_frames), dtype=np.float32),
        'velocity': np.zeros((1, n_frames), dtype=np.float32),
        'spk_embed': spk,
        'depth': np.array(0.0, dtype=np.float32),
        'steps': np.array(int(spec.get('steps', 8)), dtype=np.int64),
    }
    mel = acoustic.run(None, feeds)[0]
    wav = vocoder.run(None, {'mel': mel.astype(np.float32), 'f0': f0})[0][0]
    wav = np.asarray(wav, dtype=np.float32)
    wav = apply_expression(wav, note_frames, SAMPLE_RATE)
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


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--voicebank')
    parser.add_argument('--spec', required=True)
    parser.add_argument('--out')
    parser.add_argument('--plan', action='store_true', help='只算音素时间分配并打印，不跑模型')
    args = parser.parse_args()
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
