#!/usr/bin/env python3
"""Build a local, searchable research catalog from verified metadata and downloads."""
import collections
import html
import json
import pathlib

ROOT = pathlib.Path(__file__).resolve().parents[1]
LABELS = {'宿主':'01_宿主与音序器','作曲编曲':'04_作曲和声与MIDI','音乐生成':'05_音乐与歌声生成',
          '转谱':'03_哼唱转谱与音乐分析','AI宿主':'08_AI宿主控制与实验','合成器':'07_音源合成与鼓机',
          '音乐信息检索':'03_哼唱转谱与音乐分析','音频插件':'02_引擎与插件框架',
          '分轨':'06_分轨降噪与混音','音乐资源索引':'10_资源导航','乐谱':'09_乐谱与界面组件',
          'MIDI工具':'04_作曲和声与MIDI'}
CORE = {'LMMS/lmms','Ardour/ardour','zrythm/zrythm','Tracktion/tracktion_engine',
        'andremichelle/openDAW','BespokeSynth/BespokeSynth','helio-fm/helio-sequencer','ryohey/signal'}
BLOCKS = {'spotify/basic-pitch','DamRsn/NeuralNote','DBraun/DawDreamer','spotify/pedalboard',
          'mido/mido','cuthbertLab/music21','tonaljs/tonal','FluidSynth/fluidsynth',
          'sfztools/sfizz','librosa/librosa','free-audio/clap','juce-framework/JUCE'}


def main():
    groups = json.loads((ROOT / 'research/curated-seeds.json').read_text())
    category = {repo.lower(): group for group,repos in groups.items() for repo in repos}
    searches = json.loads((ROOT / 'research/search-results.json').read_text())['searches']
    discovered = set()
    for search in searches:
        for repo in search['data'].get('repositories', []):
            name = repo['repository_full_name']
            discovered.add(name.lower())
            category.setdefault(name.lower(), LABELS[search['category']])
    downloads = {}
    events = ROOT / 'research/download-events.jsonl'
    if events.exists():
        for line in events.read_text().splitlines():
            d = json.loads(line)
            downloads[d['repository'].lower()] = d
    fallback = ROOT / 'research/code-fallback-events.jsonl'
    if fallback.exists():
        for line in fallback.read_text().splitlines():
            d = json.loads(line)
            if d['status'] == 'source_checkout_verified':
                original = downloads.get(d['repository'].lower(), {})
                downloads[d['repository'].lower()] = dict(original, **d, archive_status=original.get('status'),
                                                         archive_note='源码采用 Git 稀疏检出，已排除常见音频/模型/二进制资源；整包下载失败')
    metadata = json.loads((ROOT / 'research/repository-metadata.json').read_text())
    excluded = json.loads((ROOT / 'research/excluded-repositories.json').read_text())
    reviewed = json.loads((ROOT / 'research/reviewed-license-notes.json').read_text())
    category.update({
        'musescore/musescore':'09_乐谱与界面组件', 'helge17/tuxguitar':'09_乐谱与界面组件',
        'powertab/powertabeditor':'09_乐谱与界面组件', 'dawvert/dawvert':'02_引擎与插件框架',
        'lsxprime/soundflow':'02_引擎与插件框架', 'rserota/wad':'02_引擎与插件框架',
        'vastdynamics/vaporizer2':'07_音源合成与鼓机', 'mixxxdj/mixxx':'07_音源合成与鼓机',
        'surikov/webaudiofont':'07_音源合成与鼓机', 'audiokit/audiokit':'02_引擎与插件框架',
        'distrho/cardinal':'07_音源合成与鼓机','vcvrack/rack':'07_音源合成与鼓机',
        'eodowd/virtualplayingorchestra':'07_音源合成与鼓机',
        'jatinchowdhury18/chowdsp-vcv':'07_音源合成与鼓机',
        'tuneflow/tuneflow':'04_作曲和声与MIDI','tuneflow/tuneflow-devkit':'04_作曲和声与MIDI',
        'tuneflow/tuneflow-plugin-basic':'04_作曲和声与MIDI'})
    records = {}
    failures = []
    for item in metadata:
        d = item.get('data') or {}
        if not d.get('full_name') or item.get('error'):
            failures.append(item['requested'])
            continue
        repo = d['full_name']
        if repo in excluded:
            continue
        download = downloads.get(repo.lower(), {})
        if repo == 'Ardour/ardour' and (ROOT / 'research/ardour-git.json').exists():
            actual = json.loads((ROOT / 'research/ardour-git.json').read_text())
            download = dict(download, working_copy=actual['path'], source_method='git_shallow_clone',
                            commit=actual['commit'], archive_note='自动归档仅为说明文件，实际源码见 Git 展开目录')
        spdx = (d.get('license') or {}).get('spdx_id') or '未识别'
        record = {'repository':repo,'url':d['html_url'],'description':d.get('description') or '',
                  'category':category.get(item['requested'].lower(), '11_扩展候选'),
                  'language':d.get('language') or '—','license':spdx,
                  'license_review':'需逐项查看许可证' if spdx in ('NOASSERTION','未识别') else 'GitHub 识别结果，未作依赖兼容性审查',
                  'stars':d.get('stargazers_count',0),'pushed_at':d.get('pushed_at'),
                  'archived':d.get('archived',False),'fork':d.get('fork',False),
                  'priority':'宿主候选' if repo in CORE else ('关键组件' if repo in BLOCKS else '研究候选'),
                  'download':download,'status':download.get('status','pending'),
                  'maturity':'未编译、未试听验证；README 功能宣称不等于实测',
                  'metadata_url':'https://api.github.com/repos/'+repo}
        records[repo.lower()] = record
        if repo in reviewed:
            record['license_github'] = spdx
            record['license'] = reviewed[repo]['license']
            record['license_review'] = reviewed[repo]
        if download.get('source_method') == 'git_sparse_checkout':
            record['description'] += ' [本地为代码稀疏检出，音频/模型/图片等资源已省略。]'
        if repo == 'Ardour/ardour':
            record['description'] += ' [自动归档仅含说明；实际源码请打开 Git 展开目录。]'
    rows = sorted(records.values(),key=lambda r:(r['category'],r['repository'].lower()))
    good = [r for r in rows if r['status'] in ('downloaded_verified','source_checkout_verified')]
    summary = {'date':'2026-11-29','search_queries':len(searches),'search_unique_results':len(discovered),
               'verified_unique_repositories':len(rows),'downloaded':len(good),
               'download_bytes':sum(r['download'].get('bytes',0) for r in good),
               'verified_archives':sum(r['status']=='downloaded_verified' for r in rows),
               'sparse_source_checkouts':sum(r['status']=='source_checkout_verified' for r in rows),
               'failed_downloads':[r['repository'] for r in rows if r['status']=='failed'],
               'pending_downloads':[r['repository'] for r in rows if r['status']=='pending'],
               'metadata_failures':failures,'excluded':excluded,'categories':dict(collections.Counter(r['category'] for r in rows))}
    extended = json.loads((ROOT / 'research/extended-discovery.json').read_text())
    summary['extended_unverified_references'] = extended['count']
    extended_lines = ['# 扩展项目线索（未逐项核实）', '',
                      '以下链接从八个音乐开源资源导航提取。它们可能与主清单重叠，可能包含通用依赖、旧链接或非开源项目；未逐项核实许可与存续，未全部下载。', '',
                      '| 仓库线索 | 来源导航 |', '|---|---|']
    for ref in extended['repositories']:
        origins = '、'.join('['+v+'](https://github.com/'+v+')' for v in ref['sources'])
        extended_lines.append('| ['+ref['repository']+']('+ref['url']+') | '+origins+' |')
    (ROOT / 'docs/扩展项目线索.md').write_text('\n'.join(extended_lines)+'\n')
    (ROOT/'research/catalog.json').write_text(json.dumps({'summary':summary,'repositories':rows},ensure_ascii=False,indent=2))
    (ROOT/'research/summary.json').write_text(json.dumps(summary,ensure_ascii=False,indent=2))
    checksums = [r['download']['sha256']+'  '+r['download']['archive'] for r in rows
                 if r['status']=='downloaded_verified' and r['download'].get('sha256')]
    (ROOT/'research/SHA256SUMS.txt').write_text('\n'.join(checksums)+'\n')
    lines = ['# 音乐制作开源项目清单', '', '检索日期：2026-11-29。此清单是限定检索范围内的研究库，不代表 GitHub 全量。', '',
             '只下载官方仓库源码快照；未安装执行第三方项目。快照不包含 Git 子模块的内容，Git LFS 大文件可能仅有指针。',
             '许可证是 GitHub 元数据识别结果；未识别不代表允许任意使用。代码、模型权重和训练数据的许可必须分别核查。', '',
             '| 分类 | 项目 | 用途（原作者描述） | 许可证识别 | 下载 |', '|---|---|---|---|---|']
    for r in rows:
        desc=r['description'].replace('|','／').replace('\n',' ')
        lines.append('| '+r['category']+' | ['+r['repository']+']('+r['url']+') | '+desc+' | '+r['license']+' | '+r['status']+' |')
    (ROOT/'docs/开源项目清单.md').write_text('\n'.join(lines)+'\n')
    data=json.dumps({'summary':summary,'rows':rows},ensure_ascii=False).replace('<','\\u003c')
    template='''<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>音乐创造实验室 · 开源研究库</title><style>
:root{color-scheme:dark;font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;background:#101215;color:#edf0ee}body{max-width:1320px;margin:0 auto;padding:40px 28px}header{border-bottom:1px solid #39413e;padding-bottom:28px}small{color:#a4b0a9;letter-spacing:.12em}h1{font-size:40px;letter-spacing:-1px;margin:16px 0}p{color:#aab7af;line-height:1.8;max-width:950px}.stats{display:flex;gap:35px;flex-wrap:wrap;margin:24px 0}.stats b{font-size:30px;color:#bceba1}.stats span{font-size:13px;color:#b8c3bc;display:block;margin-top:6px}.toolbar{position:sticky;top:0;background:#101215f5;padding:20px 0;display:flex;gap:10px;flex-wrap:wrap}input,select{background:#1d2320;color:#edf0ee;border:1px solid #414f45;padding:12px;border-radius:8px;font-size:14px}input{flex:1;min-width:220px}a{color:#c6ebaf;text-decoration:none}a:hover{text-decoration:underline}.cards{display:grid;grid-template-columns:repeat(auto-fill,minmax(330px,1fr));gap:16px}.card{background:#191e1b;border:1px solid #354039;border-radius:12px;padding:22px;display:flex;flex-direction:column;gap:12px}.card h2{font-size:17px;margin:0;overflow-wrap:anywhere}.desc{font-size:13px;color:#b4c0b8;line-height:1.7;min-height:66px;overflow-wrap:anywhere}.tags{display:flex;flex-wrap:wrap;gap:7px}.tag{border:1px solid #52634f;border-radius:5px;padding:4px 7px;font-size:11px;color:#ccddc6}.warn{color:#ffc68d;border-color:#88633f}.meta{font-size:11px;color:#94a797;line-height:1.8}.links{margin-top:auto;display:flex;gap:14px;font-size:12px}.notice{border-left:3px solid #bceba1;padding-left:16px;font-size:13px}.count{margin:0 0 16px;color:#9aab9f}footer{margin-top:32px;border-top:1px solid #39413e;padding:25px 0;font-size:12px;color:#91a398}@media(max-width:600px){body{padding:22px 16px}h1{font-size:29px}.cards{grid-template-columns:1fr}}
</style><header><small>COMPOSER × AI / OPEN SOURCE RESEARCH / 2026.11.29</small><h1>让旋律，长成一首作品。</h1><p>你决定旋律与审美，AI 协助完成可编辑的编曲。从宿主、哼唱转 MIDI，到和声、音源与混音：这里收集用于构建音乐创作工具的开源项目。</p><div class="stats" id="stats"></div><p class="notice">这是研究资料库。项目未经过完整编译、插件兼容和试听测试；公开源码与模型权重的授权范围可能不同。源码压缩包已校验可读取并记录 SHA-256；这不等于软件安全性或功能已验证。</p></header>
<div class="toolbar"><input id="q" placeholder="搜索：宿主、MIDI、和声、项目名、许可证…" aria-label="搜索项目"><select id="category" aria-label="分类"><option value="">全部分类</option></select><select id="priority" aria-label="用途"><option value="">全部用途</option><option>宿主候选</option><option>关键组件</option><option>研究候选</option></select><select id="license" aria-label="许可证"><option value="">全部许可证</option></select></div><div id="count" class="count"></div><main id="cards" class="cards"></main><footer>来源：各项目官方 GitHub 仓库。检索范围、原始元数据、失败记录、下载哈希与工具脚本均保存在本项目 research/ 与 tools/ 目录。大模型外置权重及音色库未批量下载。</footer>
<script>const data=__DATA__;const $=id=>document.getElementById(id);const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));const s=data.summary;$('stats').innerHTML=`<div><b>${s.verified_unique_repositories}</b><span>已核实的独立仓库</span></div><div><b>${s.downloaded}</b><span>已下载源码快照</span></div><div><b>${(s.download_bytes/1024**3).toFixed(2)} GB</b><span>源码压缩包</span></div><div><b>${s.search_queries}</b><span>主题检索</span></div>`;for(const v of Object.keys(s.categories))$('category').add(new Option(v.replace(/^\\d+_/,''),v));for(const v of [...new Set(data.rows.map(r=>r.license))].sort())$('license').add(new Option(v,v));function render(){const q=$('q').value.toLowerCase();const rows=data.rows.filter(r=>(!$('category').value||r.category===$('category').value)&&(!$('priority').value||r.priority===$('priority').value)&&(!$('license').value||r.license===$('license').value)&&JSON.stringify([r.repository,r.description,r.category,r.license]).toLowerCase().includes(q));$('count').textContent=`显示 ${rows.length} / ${data.rows.length} 个项目`;$('cards').innerHTML=rows.map(r=>{const d=r.download;const ok=r.status==='downloaded_verified';return `<article class="card"><div class="tags"><span class="tag">${esc(r.category.replace(/^\\d+_/,''))}</span><span class="tag">${esc(r.priority)}</span></div><h2><a href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.repository)}</a></h2><div class="desc">${esc(r.description||'请查看项目 README')}</div><div class="tags"><span class="tag ${['NOASSERTION','未识别'].includes(r.license)?'warn':''}">${esc(r.license)}</span><span class="tag">${esc(r.language)}</span><span class="tag ${ok?'':'warn'}">${ok?'源码已下载':r.status==='failed'?'下载失败':'待下载'}</span>${r.archived?'<span class="tag warn">已归档</span>':''}</div><div class="meta">上游更新：${esc((r.pushed_at||'').slice(0,10))} · ★ ${r.stars}<br>${d.commit?'快照提交：'+esc(d.commit.slice(0,12)):'提交标识待补充'}${d.bytes?' · '+(d.bytes/1024**2).toFixed(1)+' MiB':''}<br>未经编译与试听验证</div><div class="links"><a href="${esc(r.url)}">官方仓库 ↗</a>${ok?`<a href="${esc(d.archive)}">本地源码包</a>`:''}${d.working_copy?`<a href="${esc(d.working_copy)}/">展开目录</a>`:''}</div></article>`}).join('')}for(const id of ['q','category','priority','license'])$(id).addEventListener(id==='q'?'input':'change',render);render();</script></html>'''
    template = template.replace("const ok=r.status==='downloaded_verified'", "const ok=['downloaded_verified','source_checkout_verified'].includes(r.status)")
    template = template.replace('已下载源码快照','已获取源码／资料')
    template = template.replace('${ok?`<a href=', '${ok&&d.archive_status!==\'failed\'?`<a href=')
    template = template.replace('本地源码包','本地归档')
    template = template.replace('<div class="toolbar">', '<p><a href="README.md">项目说明</a> · <a href="docs/宿主选型初评.md">宿主选型</a> · <a href="docs/扩展项目线索.md">'+str(extended['count'])+' 条扩展线索（未逐项核实）</a></p><div class="toolbar">')
    (ROOT/'开源音乐研究库.html').write_text(template.replace('__DATA__',data))
    print(json.dumps(summary,ensure_ascii=False,indent=2))


if __name__=='__main__':
    main()
