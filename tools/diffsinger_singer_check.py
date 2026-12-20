"""DiffSinger 歌姬操作验收：手填音素权重、PIT/VIB 曲线、旧工程兼容、未知音素回退。

用法：installers/ds-env/bin/python tools/diffsinger_singer_check.py
缺少本地 Chiaki 声库时明确跳过（退出码 0）。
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

EXPRESSION = {'portamento': 0.0, 'vibrato': 0.0, 'vibratoRate': 5.4}


def render(note):
    spec = {'language': 'ja', 'steps': 8, 'expression': EXPRESSION, 'notes': [note]}
    return ds.build(BANK, spec)[0]


def rms(values):
    return float(np.sqrt(np.mean(values ** 2)))


def waveform_delta(a, b):
    length = min(len(a), len(b))
    return float(np.sqrt(np.mean((a[:length] - b[:length]) ** 2)))


base = {'lyric': 'あ', 'pitch': 60, 'duration': 0.9, 'velocity': 0.8}
legacy = render(dict(base))
coarse = render(dict(base, phonemes=[{'symbol': 'k', 'weight': 30}, {'symbol': 'a', 'weight': 70}]))
fine = render(dict(base, phonemes=[{'symbol': 'k', 'weight': 70}, {'symbol': 'a', 'weight': 30}]))
try:
    render(dict(base, phonemes=[{'symbol': 'zzz', 'weight': 100}]))
    unknown_error = ''
except Exception as error:  # 手动写了模型不认识的音素时必须明确报错，不能静默回退
    unknown_error = str(error)
pit = render(dict(base, pitCurve=[{'at': 0, 'value': 0}, {'at': 1, 'value': 1.2}]))
vib = render(dict(base, vibCurve=[{'at': 0, 'value': 0}, {'at': 0.35, 'value': 2}, {'at': 1, 'value': 2}]))

# VIB：用 f0 曲线的摆动衡量（曲线直接进模型 f0）
vib_curve = ds.pitch_curve(
    [{'midi': 60, 'frames': 45, 'vibCurve': [{'at': 0, 'value': 0}, {'at': 0.35, 'value': 2}, {'at': 1, 'value': 2}]}],
    {'portamento': 0, 'vibrato': 0.4, 'vibratoRate': 5.4})
flat_curve = ds.pitch_curve([{'midi': 60, 'frames': 45}], {'portamento': 0, 'vibrato': 0.4, 'vibratoRate': 5.4})
pit_curve = ds.pitch_curve(
    [{'midi': 60, 'frames': 45, 'pitCurve': [{'at': 0, 'value': 0}, {'at': 1, 'value': 1.2}]}],
    {'portamento': 0, 'vibrato': 0})

report = {
    'lengths': {'legacy': len(legacy), 'coarse': len(coarse), 'fine': len(fine), 'pit': len(pit), 'vib': len(vib)},
    'sameLength': len(coarse) == len(fine) == len(legacy),
    'weightDelta': round(waveform_delta(coarse, fine), 4),
    'legacyDelta': round(waveform_delta(legacy, coarse), 4),
    'unknownRejected': '没有手动指定的音素' in unknown_error,
    'pitTailRatio': round(float(pit_curve[0, -1] / flat_curve[0, -1]), 4),
    'vibSpreadHz': round(float(np.max(vib_curve[0]) - np.min(vib_curve[0])), 2),
    'finite': bool(np.all(np.isfinite(coarse)) and np.all(np.isfinite(pit)) and np.all(np.isfinite(vib))),
    'legacyPeak': round(float(np.max(np.abs(legacy))), 4),
}
report['ok'] = bool(
    report['sameLength']
    and report['weightDelta'] > 0.01
    and report['legacyPeak'] > 0.05
    and report['unknownRejected']
    and 1.03 < report['pitTailRatio'] < 1.08
    and report['vibSpreadHz'] > 4
    and report['finite']
)
print(json.dumps(report, ensure_ascii=False, indent=1))
sys.exit(0 if report['ok'] else 1)
