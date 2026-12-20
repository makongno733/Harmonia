#!/usr/bin/env python3
"""Recover timed-out archives as shallow, code-focused sparse Git checkouts."""
import concurrent.futures
import datetime
import json
import os
import pathlib
import signal
import subprocess
import threading

ROOT=pathlib.Path(__file__).resolve().parents[1]
GIT='/Library/Developer/CommandLineTools/usr/bin/git'
if not pathlib.Path(GIT).exists():
    GIT='git'
LOCK=threading.Lock()
EXCLUDE=['wav','mp3','flac','ogg','aif','aiff','mp4','mov','png','jpg','jpeg','webp','gif',
         'pdf','pt','pth','onnx','safetensors','ckpt','h5','hdf5','bin','dll','exe','dylib',
         'zip','gz','7z','sf2','dmg','pkg']


def get_code(repo):
    key=repo.replace('/','__')
    dest=ROOT/'sources/working'/(key+'-code')
    log=ROOT/'research'/(key+'-code.log')
    env=dict(os.environ,GIT_LFS_SKIP_SMUDGE='1',GIT_TERMINAL_PROMPT='0')
    result={'repository':repo,'source_method':'git_sparse_checkout','working_copy':str(dest.relative_to(ROOT)),
            'downloaded_at':datetime.datetime.now(datetime.timezone.utc).isoformat(),
            'omitted':'History, submodules, LFS and common audio/image/model/binary file extensions are not fetched.'}
    def run(args):
        p=subprocess.Popen([GIT]+args,cwd=str(ROOT),env=env,stdout=subprocess.PIPE,
                           stderr=subprocess.STDOUT,text=True,start_new_session=True)
        try:
            output,_=p.communicate(timeout=240)
        except subprocess.TimeoutExpired:
            os.killpg(p.pid,signal.SIGTERM)
            try: output,_=p.communicate(timeout=10)
            except subprocess.TimeoutExpired:
                os.killpg(p.pid,signal.SIGKILL)
                output,_=p.communicate()
            with log.open('a') as f: f.write(output)
            raise RuntimeError('Git operation exceeded 240 seconds; stopped its process group')
        with log.open('a') as f: f.write(output)
        if p.returncode: raise RuntimeError(output[-700:])
        return output.strip()
    try:
        if not (dest/'.git').exists():
            run(['clone','--depth','1','--filter=blob:none','--no-checkout','--no-recurse-submodules','https://github.com/'+repo+'.git',str(dest)])
        patterns=['/*']+['!*.'+x for x in EXCLUDE]
        run(['-C',str(dest),'sparse-checkout','set','--no-cone']+patterns)
        run(['-C',str(dest),'checkout'])
        result['commit']=run(['-C',str(dest),'rev-parse','HEAD'])
        files=[x for x in dest.rglob('*') if x.is_file() and '.git' not in x.relative_to(dest).parts]
        result['file_count']=len(files)
        result['expanded_bytes']=sum(x.stat().st_size for x in files)
        if len(files)<2: raise RuntimeError('Sparse source has fewer than two files')
        result['status']='source_checkout_verified'
    except Exception as e:
        result.update(status='source_checkout_failed',error=str(e))
    with LOCK:
        with (ROOT/'research/code-fallback-events.jsonl').open('a') as f:
            f.write(json.dumps(result,ensure_ascii=False)+'\n')
        print(result['status'],repo,result.get('file_count'),flush=True)
    return result


def main():
    latest={}
    for line in (ROOT/'research/download-events.jsonl').read_text().splitlines():
        r=json.loads(line);latest[r['repository']]=r
    prior={}
    p=ROOT/'research/code-fallback-events.jsonl'
    if p.exists():
        for line in p.read_text().splitlines():
            r=json.loads(line);prior[r['repository']]=r
    active_commands=subprocess.check_output(['ps','-axo','command'],text=True)
    failed=[repo for repo,r in latest.items() if r['status']=='failed'
            and prior.get(repo,{}).get('status')!='source_checkout_verified'
            and str(ROOT/'sources/working'/(repo.replace('/','__')+'-code')) not in active_commands]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        list(pool.map(get_code,failed))


if __name__=='__main__': main()
