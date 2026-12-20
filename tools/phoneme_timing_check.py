"""音素时间轴“显示 = 实际”的对账：JS 界面的分配必须与 python 渲染逐帧一致。

用法：installers/ds-env/bin/python tools/phoneme_timing_check.py
"""
import json
import os
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import diffsinger_render as ds  # noqa: E402

CASES = [
    {'name': '三音素 30/50/20 · 2 秒', 'seconds': 2.0, 'weights': [30, 50, 20]},
    {'name': '三音素等分 · 1 秒', 'seconds': 1.0, 'weights': [1, 1, 1]},
    {'name': '两音素 90/10 · 0.4 秒', 'seconds': 0.4, 'weights': [90, 10]},
    {'name': '五音素 · 1.7 秒', 'seconds': 1.7, 'weights': [5, 10, 20, 35, 30]},
    {'name': '极端 9000/1000 · 1.2 秒', 'seconds': 1.2, 'weights': [9000, 1000]},
    {'name': '四音素 · 0.09 秒（逼近下限）', 'seconds': 0.09, 'weights': [1, 1, 1, 1]},
]

NODE = r"""
import fs from 'node:fs';
const input = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const { phonemeTiming } = await import(process.argv[3]);
const out = input.map((item) => {
  const phonemes = item.weights.map((weight, index) => ({ symbol: 'p' + index, weight }));
  const timing = phonemeTiming(phonemes, { duration: item.duration }, item.bpm, 'diffsinger');
  return {
    frames: timing.frames,
    allocation: timing.spans.map((span) => span.frames),
    ms: timing.spans.map((span) => span.ms),
    exactMs: timing.spans.map((span) => span.exactMs)
  };
});
console.log(JSON.stringify(out));
"""

cases_payload = [
    {'weights': case['weights'], 'duration': case['seconds'] * 2, 'bpm': 120}  # bpm120 → 1 拍 = 0.5 s
    for case in CASES
]
work = os.path.join(os.environ.get('TMPDIR', '/tmp'), 'kithara-timing-parity')
os.makedirs(work, exist_ok=True)
spec_path = os.path.join(work, 'cases.json')
node_path = os.path.join(work, 'js.mjs')
with open(spec_path, 'w', encoding='utf-8') as handle:
    json.dump(cases_payload, handle)
with open(node_path, 'w', encoding='utf-8') as handle:
    handle.write(NODE)

result = subprocess.run(
    ['node', node_path, spec_path, os.path.join(ROOT, 'app/src/vocal/articulation.mjs')],
    capture_output=True, text=True
)
if result.returncode != 0:
    print(json.dumps({'ok': False, 'error': result.stderr.strip()[:400]}))
    sys.exit(1)
js = json.loads(result.stdout)

report = {'cases': [], 'fps': round(ds.FPS, 4)}
worst = 0.0
for case, js_case in zip(CASES, js):
    frames = max(1, int(round(case['seconds'] * ds.FPS)))
    if frames < len(case['weights']):
        py = None
    else:
        py = ds.allocate_frames(case['weights'], frames, strict=False)
    same = py == js_case['allocation']
    drift = 0.0
    if js_case['ms'] and all(value is not None for value in js_case['ms']):
        drift = max(abs(a - b) for a, b in zip(js_case['ms'], js_case['exactMs']))
        worst = max(worst, drift)
    report['cases'].append({
        'name': case['name'],
        'frames': frames,
        'python': py,
        'js': js_case['allocation'],
        'same': same,
        'maxDriftMs': round(drift, 2)
    })

report['allocationMatches'] = all(item['same'] for item in report['cases'])
report['worstDriftMs'] = round(worst, 2)
report['driftWithin15ms'] = worst < 15
report['ok'] = bool(report['allocationMatches'] and report['driftWithin15ms'])
print(json.dumps(report, ensure_ascii=False, indent=1))
sys.exit(0 if report['ok'] else 1)
