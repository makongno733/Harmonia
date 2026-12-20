#!/usr/bin/env python3
"""Download official GitHub source snapshots without running third-party code."""
import argparse
import concurrent.futures
import datetime
import hashlib
import json
import pathlib
import shutil
import subprocess
import tarfile
import threading
import urllib.parse

ROOT = pathlib.Path(__file__).resolve().parents[1]
LOCK = threading.Lock()
DOWNLOAD_TIMEOUT = 180
CORE = {'LMMS/lmms', 'Ardour/ardour', 'zrythm/zrythm',
        'Tracktion/tracktion_engine', 'andremichelle/openDAW',
        'BespokeSynth/BespokeSynth', 'helio-fm/helio-sequencer', 'ryohey/signal'}


def collect(entry, extract_core=False):
    repo = entry['data']['full_name']
    branch = entry['data']['default_branch']
    key = repo.replace('/', '__')
    archive = ROOT / 'sources/archives' / (key + '.tar.gz')
    partial = archive.with_suffix('.gz.part')
    result = {'repository': repo, 'branch': branch, 'url': entry['data']['html_url'],
              'downloaded_at': datetime.datetime.now(datetime.timezone.utc).isoformat(),
              'archive': str(archive.relative_to(ROOT))}
    try:
        if shutil.disk_usage(ROOT).free < 25 * 1024**3:
            raise RuntimeError('Disk guard: less than 25 GiB free')
        if not archive.exists():
            url = 'https://codeload.github.com/' + repo + '/tar.gz/refs/heads/' + urllib.parse.quote(branch, safe='')
            result['archive_url'] = url
            p = subprocess.run(['curl', '-L', '--fail', '--silent', '--show-error',
                                '--connect-timeout', '20', '--max-time', str(DOWNLOAD_TIMEOUT),
                                '--max-filesize', str(250 * 1024**2),
                                '--retry', '0', '-o', str(partial), url],
                               capture_output=True, text=True, timeout=380)
            if p.returncode:
                raise RuntimeError(p.stderr[-700:] or ('curl exit ' + str(p.returncode)))
            partial.rename(archive)
        sha = hashlib.sha256()
        with archive.open('rb') as f:
            for chunk in iter(lambda: f.read(1024 * 1024), b''):
                sha.update(chunk)
        result.update(bytes=archive.stat().st_size, sha256=sha.hexdigest())
        with tarfile.open(archive, 'r:gz') as tf:
            members = tf.getmembers()
            result['commit'] = tf.pax_headers.get('comment')
            result['file_count'] = sum(m.isfile() for m in members)
            result['expanded_bytes'] = sum(m.size for m in members if m.isfile())
            roots = set(m.name.split('/')[0] for m in members)
            if len(roots) != 1:
                raise RuntimeError('Archive has multiple roots')
            base = next(iter(roots))
            licenses = []
            for m in members:
                rel = pathlib.PurePosixPath(m.name).relative_to(base)
                if '..' in rel.parts or rel.is_absolute():
                    raise RuntimeError('Unsafe archive path')
                if not m.isfile():
                    continue
                if len(rel.parts) == 1 and m.size < 200000:
                    name = rel.name.lower()
                    evidence = None
                    if name.startswith(('license', 'copying', 'notice')):
                        evidence = ROOT / 'evidence/licenses' / key / rel.name
                        licenses.append(str(evidence.relative_to(ROOT)))
                    elif name.startswith('readme'):
                        evidence = ROOT / 'evidence/readmes' / key / rel.name
                    elif name == '.gitmodules':
                        evidence = ROOT / 'evidence/readmes' / key / rel.name
                        result['has_submodules'] = True
                    if evidence:
                        evidence.parent.mkdir(parents=True, exist_ok=True)
                        evidence.write_bytes(tf.extractfile(m).read())
            result['license_files'] = licenses
            if extract_core and repo in CORE:
                dest = ROOT / 'sources/working' / key
                if not dest.exists():
                    dest.mkdir(parents=True)
                    for m in members:
                        rel = pathlib.PurePosixPath(m.name).relative_to(base)
                        if not rel.parts:
                            continue
                        target = dest.joinpath(*rel.parts)
                        if m.isdir():
                            target.mkdir(parents=True, exist_ok=True)
                        elif m.isfile():
                            target.parent.mkdir(parents=True, exist_ok=True)
                            with tf.extractfile(m) as src, target.open('wb') as dst:
                                shutil.copyfileobj(src, dst)
                            target.chmod(m.mode & 0o777)
                        # Skip symbolic/hard links, devices and other special members.
                result['working_copy'] = str(dest.relative_to(ROOT))
                result['working_copy_note'] = 'Source snapshot; no .git history; links skipped; submodules/LFS external content not fetched'
        result['status'] = 'downloaded_verified'
    except Exception as exc:
        result.update(status='failed', error=str(exc))
        partial.unlink(missing_ok=True)
    with LOCK:
        with (ROOT / 'research/download-events.jsonl').open('a') as f:
            f.write(json.dumps(result, ensure_ascii=False) + '\n')
        print(result['status'], repo, round(result.get('bytes', 0) / 1024**2, 1), 'MiB', flush=True)
    return result


def main():
    global DOWNLOAD_TIMEOUT
    parser = argparse.ArgumentParser()
    parser.add_argument('--workers', type=int, default=6)
    parser.add_argument('--extract-core', action='store_true')
    parser.add_argument('--timeout', type=int, default=180)
    args = parser.parse_args()
    DOWNLOAD_TIMEOUT = args.timeout
    for folder in ('sources/archives', 'sources/working', 'evidence/licenses', 'evidence/readmes', 'research'):
        (ROOT / folder).mkdir(parents=True, exist_ok=True)
    raw = json.loads((ROOT / 'research/repository-metadata.json').read_text())
    unique = {}
    for item in raw:
        if (item.get('data') or {}).get('full_name') and not item.get('error'):
            unique[item['data']['full_name'].lower()] = item
    entries = sorted(unique.values(), key=lambda x: (x['data']['full_name'] not in CORE, x['data']['full_name'].lower()))
    with concurrent.futures.ThreadPoolExecutor(max_workers=args.workers) as pool:
        results = list(pool.map(lambda e: collect(e, args.extract_core), entries))
    (ROOT / 'research/download-manifest.json').write_text(json.dumps(results, ensure_ascii=False, indent=2))
    print(json.dumps({'total': len(results), 'downloaded': sum(r['status'] == 'downloaded_verified' for r in results),
                      'bytes': sum(r.get('bytes', 0) for r in results)}, ensure_ascii=False), flush=True)


if __name__ == '__main__':
    main()
