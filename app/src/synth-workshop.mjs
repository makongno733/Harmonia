import { defaultSynth, synthNode, validateSynth, importSynth, SYNTH_MODULES, SYNTH_LIMITS } from './synth.mjs';
import { enhanceParameters } from './parameter-controls.mjs';
import { makeIcon } from './icons.mjs';
const icon = makeIcon({});
const escape = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const names = { level: '电平', transpose: '移调 / 半音', detune: '微调 / 音分', frequency: '截止 / Hz', q: '共振 Q', gain: '增益', attack: '启动 / 秒', decay: '衰减 / 秒', sustain: '维持', release: '释放 / 秒', rate: '速率 / Hz', depth: '深度 / 音分' };

export function openSynthWorkshop({ openModal, trackId, getTrack, change, preview, exportDesign, notify }) {
  const dialog = openModal('合成器工坊', '<div id="synth-workshop"></div>');
  const panel = dialog.querySelector('#synth-workshop');
  const current = () => getTrack(trackId);
  let warnings = [], imported = null;
  const commit = (label, fn) => {
    try { const next = structuredClone(current().synth); fn(next); validateSynth(next); change(trackId, next, label); paint(); }
    catch (error) { notify(error); }
  };
  function paint() {
    const track = current(); if (!track?.synth) { dialog.close(); return; } const design = track.synth;
    panel.innerHTML = `<div class="workshop-toolbar"><label>设计名称<input id="synth-name" maxlength="100" value="${escape(design.name)}"></label><label>复音<select id="synth-voices">${[1,2,4,6,8,12,16].map(v=>`<option value="${v}" ${design.voiceLimit===v?'selected':''}>${v}</option>`).join('')}</select></label><button id="synth-audition" title="试听 C 大三和弦" aria-label="试听">${icon('ear')}</button><button id="synth-import" title="导入设计" aria-label="导入设计">${icon('import')}</button><button id="synth-export" title="导出预设" aria-label="导出预设">${icon('export')}</button></div>
      <div class="workshop-presets">${[['warm','青铜弦'],['pluck','拨弦'],['bass','深石贝斯']].map(([id,name])=>`<button data-synth-preset="${id}">${name}</button>`).join('')}</div>
      
      ${warnings.length?`<div class="workshop-warning">${warnings.map(escape).join('<br>')}${imported?'<button id="synth-accept-import">接受转换并替换当前设计</button>':''}</div>`:''}
      <div class="synth-nodes">${design.nodes.map(node=>`<section class="synth-module"><header><b>${escape(node.id)}</b><span>${SYNTH_MODULES[node.type]}</span><button data-synth-remove="${node.id}" aria-label="移除 ${node.id}">${icon('close')}</button></header><div class="synth-params">${node.wave?`<label>波形<select data-synth-node="${node.id}" data-synth-key="wave">${['sine','triangle','sawtooth','square'].map((w,i)=>`<option value="${w}" ${node.wave===w?'selected':''}>${['正弦','三角','锯齿','方波'][i]}</option>`).join('')}</select></label>`:''}${node.mode?`<label>模式<select data-synth-node="${node.id}" data-synth-key="mode">${['lowpass','highpass','bandpass','notch'].map((w,i)=>`<option value="${w}" ${node.mode===w?'selected':''}>${['低通','高通','带通','陷波'][i]}</option>`).join('')}</select></label>`:''}${Object.entries(SYNTH_LIMITS[node.type]).map(([key,[min,max]])=>`<label>${names[key]}<input type="number" min="${min}" max="${max}" step="${['transpose','frequency','detune','depth'].includes(key)?1:.001}" value="${node[key]}" data-synth-node="${node.id}" data-synth-key="${key}" data-reset="${synthNode(node.type,node.id)[key]}" aria-label="${node.id} ${names[key]}"></label>`).join('')}</div></section>`).join('')}</div>
      <div class="workshop-add"><select id="synth-module-type" aria-label="新增模块类型">${Object.entries(SYNTH_MODULES).map(([key,name])=>`<option value="${key}">${name}</option>`).join('')}</select><button id="synth-add-module" title="添加模块" aria-label="添加模块">${icon('plus')}</button></div>
      <section class="synth-routing"><h3>信号连接</h3><p>音频 → 音频输入；包络 → 放大器；LFO → 音高 / 截止（音分）。不允许反馈回路。</p>${design.cables.map((c,i)=>`<div class="synth-cable"><code>${escape(c.from)}</code><span>→ ${escape(c.port)} →</span><code>${escape(c.to)}</code><span>× ${c.gain}</span><button data-synth-unlink="${i}" aria-label="断开 ${c.from} 到 ${c.to}">${icon('close')}</button></div>`).join('')}
      <div class="synth-connect"><select id="synth-from" aria-label="连接来源">${design.nodes.map(n=>`<option>${n.id}</option>`).join('')}</select><select id="synth-port" aria-label="连接类型"><option value="audio">音频</option><option value="envelope">包络</option><option value="pitch">音高调制</option><option value="cutoff">截止调制</option></select><select id="synth-to" aria-label="连接目标">${design.nodes.map(n=>`<option ${n.type==='output'?'selected':''}>${n.id}</option>`).join('')}</select><button id="synth-link" title="连接" aria-label="连接">${icon('send')}</button></div></section>`;
    const $ = id => panel.querySelector('#' + id);
    $('synth-name').onchange = e => commit('重命名合成器', d => { d.name = e.target.value.trim() || '自定义合成器'; });
    $('synth-voices').onchange = e => commit('调整合成复音', d => { d.voiceLimit = Number(e.target.value); });
    $('synth-audition').onclick = () => Promise.resolve(preview(trackId)).catch(notify);
    $('synth-export').onclick = () => Promise.resolve(exportDesign(current().synth)).catch(notify);
    $('synth-import').onclick = () => {
      const file = document.createElement('input'); file.type = 'file'; file.accept = '.json,.design,.synth';
      file.onchange = async () => { try { if (!file.files[0]) return; if (file.files[0].size > 1024*1024) throw new Error('设计文件超过 1 MB。'); const result = importSynth(JSON.parse(await file.files[0].text())); warnings = result.warnings; if (warnings.length) { imported = result.design; paint(); } else { imported = null; change(trackId, result.design, '导入合成器'); paint(); } } catch (error) { notify(error); } }; file.click();
    };
    if ($('synth-accept-import')) $('synth-accept-import').onclick = () => { change(trackId, imported, '导入 Reface 基础设计'); imported = null; warnings = []; paint(); };
    panel.querySelectorAll('[data-synth-preset]').forEach(button => { button.onclick = () => { change(trackId, defaultSynth(button.dataset.synthPreset), '选择合成器起点'); warnings = []; imported = null; paint(); }; });
    panel.querySelectorAll('[data-synth-key]').forEach(input => { input.onchange = () => {
      const nodeId = input.dataset.synthNode, key = input.dataset.synthKey, value = input.type === 'number' ? Number(input.value) : input.value;
      commit('编辑合成模块', d => { d.nodes.find(n=>n.id===nodeId)[key] = value; });
    }; });
    panel.querySelectorAll('[data-synth-remove]').forEach(button => { button.onclick = () => commit('移除合成模块', d => { const id = button.dataset.synthRemove; d.nodes = d.nodes.filter(n=>n.id!==id); d.cables = d.cables.filter(c=>c.from!==id && c.to!==id); }); });
    panel.querySelectorAll('[data-synth-unlink]').forEach(button => { button.onclick = () => commit('断开合成连接', d => { d.cables.splice(Number(button.dataset.synthUnlink),1); }); });
    $('synth-add-module').onclick = () => { const type = $('synth-module-type').value; commit('添加合成模块', d => { let n=1; while(d.nodes.some(node=>node.id===type.toUpperCase()+n))n++; d.nodes.push(synthNode(type,type.toUpperCase()+n)); }); };
    $('synth-link').onclick = () => { const cable = { from: $('synth-from').value, to: $('synth-to').value, port: $('synth-port').value, gain: 1 }; commit('连接合成模块', d => d.cables.push(cable)); };
    enhanceParameters(panel);
  }
  paint();
}
