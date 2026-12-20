"""Render four short Chiaki phrases for pronunciation checks and native-speaker review."""

import argparse
import json
from pathlib import Path

import numpy as np

import diffsinger_render as ds


ROOT = Path(__file__).resolve().parent.parent
BANK = ROOT / 'installers' / 'Chiaki' / 'Chiaki'

# One lyric unit per note. Pitch follows the score, independently of spoken tone.
PHRASES = {
    'ja': ('朝日が昇る', ['あ', 'さ', 'ひ', 'が', 'の', 'ぼ', 'る']),
    'zh': ('今天去看海', ['jin1', 'tian1', 'qu4', 'kan4', 'hai3']),
    'en': ('Sing with me', ['Sing', 'with', 'me']),
    'fr': ('J’aime le vent', ['J’aime', 'le', 'vent']),
}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('out', type=Path, help='Directory for WAVs and the verification report')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    inventory = json.loads((BANK / 'files' / 'phonemes.json').read_text(encoding='utf-8'))
    expected = {
        ('fr', 'J’aime'): ['j', 'eh', 'm'],
        ('fr', 'vent'): ['v', 'en'],
        ('zh', 'qu4'): ['q', 'v'],
        ('zh', 'ri4'): ['r', 'ir'],
    }
    for (language, lyric), phones in expected.items():
        actual = ds.phonemes_for(lyric, language)
        if actual != phones:
            raise AssertionError(f'{language} {lyric}: {actual} != {phones}')

    pitches = [60, 62, 64, 62, 65, 64, 60]
    report = {}
    for language, (phrase, lyrics) in PHRASES.items():
        notes = [
            {'lyric': lyric, 'pitch': pitches[index], 'duration': 0.65 if index == len(lyrics) - 1 else 0.40}
            for index, lyric in enumerate(lyrics)
        ]
        phones = [ds.phonemes_for(lyric, language) for lyric in lyrics]
        missing = {
            phone for unit in phones for phone in unit
            if f'{language}/{phone}' not in inventory and f'{language}/{phone.lower()}' not in inventory
        }
        if missing:
            raise AssertionError(f'{language}: missing model tokens {sorted(missing)}')
        samples, _ = ds.build(str(BANK), {'language': language, 'notes': notes, 'steps': 8})
        peak = float(np.max(np.abs(samples)))
        rms = float(np.sqrt(np.mean(samples ** 2)))
        if not np.all(np.isfinite(samples)) or rms <= 0.001:
            raise AssertionError(f'{language}: invalid or silent render')
        ds.write_wav(args.out / f'chiaki-{language}.wav', samples)
        report[language] = {
            'phrase': phrase, 'lyrics': lyrics, 'phonemes': phones,
            'seconds': round(len(samples) / ds.SAMPLE_RATE, 3), 'peak': round(peak, 4), 'rms': round(rms, 4),
            'missing_model_tokens': 0, 'native_review': 'pending',
        }
    output = json.dumps(report, ensure_ascii=False, indent=2)
    (args.out / 'listening-report.json').write_text(output + '\n', encoding='utf-8')
    print(output)


if __name__ == '__main__':
    main()
