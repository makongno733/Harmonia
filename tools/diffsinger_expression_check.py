"""歌姬表情在 DiffSinger 上的验收：OPE / BRE / PIT / DYN 必须真的改变输出。

用法（需要 installers/ds-env 与 Chiaki 声库，缺失时明确跳过并返回 0）：
  installers/ds-env/bin/python tools/diffsinger_expression_check.py
"""
import json
import os
import sys

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
BANK = os.path.join(ROOT, 'installers', 'Chiaki', 'Chiaki')
sys.path.insert(0, HERE)

if not os.path.isdir(BANK):
    print(json.dumps({'ok': True, 'skipped': '没有本地 Chiaki 声库'}))
    sys.exit(0)

import diffsinger_render as ds  # noqa: E402

BASE = {'language': 'ja', 'steps': 8, 'expression': {'portamento': 0.0, 'vibrato': 0.0, 'vibratoRate': 5.4}}


def render(**note):
    spec = dict(BASE)
    spec['notes'] = [dict({'lyric': 'あ', 'pitch': 60, 'duration': 0.9}, **note)]
    return ds.build(BANK, spec)[0]


def brightness(samples):
    segment = samples[int(0.2 * 44100):int(0.7 * 44100)]
    delta = np.diff(segment)
    return float(np.sum(delta * delta) / max(1e-12, np.sum(segment ** 2)))


def rms(samples):
    return float(np.sqrt(np.mean(samples ** 2)))


loud = render(open=1.0, velocity=1.0)
dark = render(open=0.15, velocity=1.0)
quiet = render(open=1.0, velocity=0.3)
breathy = render(open=1.0, velocity=1.0, breath=1.0)
curl_flat = ds.pitch_curve([{'midi': 60, 'frames': 40, 'pit': 0.0}], {'portamento': 0, 'vibrato': 0})
curl_bent = ds.pitch_curve([{'midi': 60, 'frames': 40, 'pit': 0.8}], {'portamento': 0, 'vibrato': 0})

split_a = render(phonemes=[{'symbol': 'k', 'weight': 20}, {'symbol': 'a', 'weight': 80}])
split_b = render(phonemes=[{'symbol': 'k', 'weight': 65}, {'symbol': 'a', 'weight': 35}])
shaped = ds.pitch_curve([{
    'midi': 60, 'frames': 40, 'pit': 2,
    'pitCurve': [{'at': 0, 'value': -1}, {'at': 1, 'value': 1}]
}], {})
dry_vib = ds.pitch_curve([{'midi': 60, 'frames': 40, 'vibCurve': [{'at': 0, 'value': 0}]}],
                         {'vibrato': 0.5, 'vibratoRate': 5.4})
wet_vib = ds.pitch_curve([{'midi': 60, 'frames': 40, 'vibCurve': [{'at': 0, 'value': 2}]}],
                         {'vibrato': 0.5, 'vibratoRate': 5.4})

report = {
    'ope': {'loud': round(brightness(loud), 4), 'dark': round(brightness(dark), 4), 'ratio': round(brightness(dark) / brightness(loud), 3)},
    'bre': {'dry': round(rms(loud), 4), 'wet': round(rms(breathy), 4), 'ratio': round(rms(breathy) / rms(loud), 3)},
    'dyn': {'full': round(rms(loud), 4), 'quiet': round(rms(quiet), 4), 'ratio': round(rms(quiet) / rms(loud), 3)},
    'pit': {'start': round(float(curl_bent[0, 0] / curl_flat[0, 0]), 4), 'tail': round(float(curl_bent[0, -1] / curl_flat[0, -1]), 4)},
    'phoneme_timing': {'samples': len(split_a), 'same_length': len(split_a) == len(split_b),
                       'rms_delta': round(rms(split_a - split_b), 4)},
    'drawn_curves': {'pit_start': round(float(shaped[0, 0] / curl_flat[0, 0]), 4),
                     'pit_tail': round(float(shaped[0, -1] / curl_flat[0, -1]), 4),
                     'vib_dry_hz': round(float(np.ptp(dry_vib)), 3),
                     'vib_wet_hz': round(float(np.ptp(wet_vib)), 3)},
    'finite': bool(np.all(np.isfinite(dark)) and np.all(np.isfinite(breathy)))
}
report['ok'] = bool(
    report['finite']
    and report['ope']['ratio'] < 0.5
    and 0.9 < report['bre']['ratio'] < 1.3
    and 0.45 < report['dyn']['ratio'] < 0.65
    and 1.03 < report['pit']['tail'] < 1.07
    and report['pit']['start'] == 1.0
    and report['phoneme_timing']['same_length'] and report['phoneme_timing']['rms_delta'] > 0.05
    and report['drawn_curves']['pit_start'] < 0.95 and report['drawn_curves']['pit_tail'] > 1.05
    and report['drawn_curves']['vib_dry_hz'] == 0 and report['drawn_curves']['vib_wet_hz'] > 8
)
print(json.dumps(report, ensure_ascii=False, indent=1))
sys.exit(0 if report['ok'] else 1)
