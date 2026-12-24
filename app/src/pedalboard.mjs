// HARMONIA 像素实体单块效果器工作台
// BOSS 工业设计压铸单块（CHECK 指示灯 / 滚花铝盖旋钮 / 两侧 1/4" 螺母 / 橡胶防滑脚踏与底部大拇指螺钉）
// + FabFilter Pro-Q 风格实时交互式曲线均衡坞 + FL Studio 风格 Soundgoodizer (A/B/C/D) + 底部 ADSR 包络坞
import { PEDAL_PRESETS, GOODIZER_MODES, normalizePedals, readAdsr } from './pedals.mjs';
import { POST_FX_SCENES, normalizePostFx, postFxSummary } from './post-fx.mjs';
import { REVERB_MODELS, REVERB_SIZES } from './reverb.mjs';
import {
  PEDAL_THEMES,
  pedalBadgeSvg,
  pixelPatchCableSvg,
  stompFootswitchSvg,
  pixelJackTerminalSvg
} from './pixel-art.mjs';

const knob = (label, path, value, min, max, step, unit = '', reset = null) => {
  const digits = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3;
  const resetAttr = reset !== null ? ` data-reset="${reset}"` : '';
  return `<label class="pedal-knob"><span>${label}</span><input type="number" data-pedal-path="${path}" value="${Number(value).toFixed(digits)}" min="${min}" max="${max}" step="${step}" aria-label="${label}" data-unit="${unit}"${resetAttr}></label>`;
};

function stompBox({ id, switchId = id, on, knobsHtml, knobCount = 2, extraHtml = '', statusText, actionHtml = '' }) {
  const theme = PEDAL_THEMES[id] || PEDAL_THEMES.eq;
  const style = [
    `--stomp-body:${theme.body}`,
    `--stomp-light:${theme.bodyLight}`,
    `--stomp-dark:${theme.bodyDark}`,
    `--stomp-deck:${theme.deck}`,
    `--stomp-plate:${theme.plateBg || theme.bodyDark}`,
    `--stomp-accent:${theme.accent}`,
    `--stomp-led:${theme.led}`
  ].join(';');

  return `<section class="pedal stomp-box pedal-${id} ${theme.lightBody ? 'is-light-body' : ''} ${on ? 'on' : ''}" data-pedal="${id}" data-pedal-slot="${id}" data-knobs="${knobCount}" draggable="true" style="${style}">
    <i class="stomp-screw tl" aria-hidden="true"></i>
    <i class="stomp-screw tr" aria-hidden="true"></i>
    <i class="stomp-screw bl" aria-hidden="true"></i>
    <i class="stomp-screw br" aria-hidden="true"></i>
    <i class="stomp-jack stomp-jack-l" aria-hidden="true"></i>
    <i class="stomp-jack stomp-jack-r" aria-hidden="true"></i>
    <div class="stomp-deck">
      <div class="stomp-deck-top">
        <span class="stomp-code" title="按住单块拖动可自由调整串联顺序">⋮⋮ ${theme.code}</span>
        <span class="stomp-check-bay" title="${on ? 'CHECK · 效果已激活' : 'CHECK · 旁通'}">
          <span class="stomp-led-wrap"><i class="pedal-led"></i></span>
          <em class="stomp-check-txt">CHECK</em>
        </span>
        <span class="stomp-cn">${theme.cn}</span>
      </div>
      <div class="pedal-knobs pedal-knobs-n${knobCount}">${knobsHtml}</div>
      ${extraHtml}
    </div>
    <div class="stomp-ridge" aria-hidden="true"><i class="stomp-thumbscrew"></i></div>
    <div class="stomp-plate">
      <div class="stomp-plate-left">
        ${pedalBadgeSvg(id)}
        <div class="stomp-titles">
          <b>${theme.name}</b>
          <code>${statusText || theme.series || (on ? 'ACTIVE' : 'BYPASS')}</code>
        </div>
      </div>
      ${actionHtml ? `<div class="stomp-plate-action">${actionHtml}</div>` : ''}
    </div>
    <button type="button" class="pedal-switch stomp-footswitch ${on ? 'on' : ''}" data-pedal-switch="${switchId}" aria-pressed="${on}" title="踩下切换 ${theme.cn}（${on ? '当前开启' : '当前旁通'}）" aria-label="${theme.cn} 脚踏开关">
      <span class="stomp-rubber-pad">
        ${stompFootswitchSvg(id, on)}
        <span class="stomp-foot-label">HARMONIA · ${on ? 'ON' : 'OFF'}</span>
      </span>
    </button>
  </section>`;
}

const FAB_QUICK_PRESETS = [
  ['vocal', '人声通透'],
  ['warm', '温暖低频'],
  ['air', '空气提亮'],
  ['deMud', '去闷浑'],
  ['flat', '平直']
];

function fabFilterDockMarkup(track, icon, eqActive, eqBandCount) {
  return `<section class="fabfilter-dock ${eqActive ? 'on' : ''}" aria-label="FabFilter Pro-Q 风格可视化曲线均衡">
    <div class="ff-head">
      <div class="ff-title">
        <i class="ff-dot"></i>
        <b>PRO-Q CURVE EQ</b>
        <span class="ff-sub">${eqActive ? `${eqBandCount} 频段生效` : '已旁通'}</span>
      </div>
      <div class="ff-presets" role="group" aria-label="快捷均衡曲线">
        ${FAB_QUICK_PRESETS.map(([key, label]) => `<button type="button" class="ff-chip" data-ff-preset="${key}">${label}</button>`).join('')}
      </div>
      <button type="button" class="ff-expand-btn" data-pedal-detail="eq" title="打开完整 Pro-Q 8 段均衡器">${icon('eq')}<span>全屏精调</span></button>
    </div>
    <div class="ff-stage">
      <canvas id="pedal-fabfilter-canvas" class="fabfilter-canvas"></canvas>
      <span class="ff-tip">拖节点调频点/增益 · 滚轮调 Q · 单击空白加点 · 双击删除</span>
    </div>
  </section>`;
}

function soundgoodizerDockMarkup(goodizer) {
  const activeMode = GOODIZER_MODES[goodizer.mode] || GOODIZER_MODES.A;
  const pct = Math.round((goodizer.amount ?? 0.45) * 100);
  return `<section class="pedal soundgoodizer-dock sg-flagship ${goodizer.on ? 'on' : ''}" data-pedal="goodizer" style="--sg-glow:${(goodizer.on ? 0.25 + (goodizer.amount ?? 0.45) * 0.75 : 0).toFixed(2)}" aria-label="Soundgoodizer 听感魔术师">
    <div class="sg-head">
      <div class="sg-brand">
        <span class="sg-badge">FL-STYLE</span>
        <b>SOUNDGOODIZER</b>
      </div>
      <button type="button" class="pedal-switch sg-power ${goodizer.on ? 'on' : ''}" data-pedal-switch="goodizer" aria-pressed="${goodizer.on}" title="${goodizer.on ? '关闭 Soundgoodizer' : '开启 Soundgoodizer'}">
        <i class="sg-led"></i><span>${goodizer.on ? 'ON' : 'OFF'}</span>
      </button>
    </div>
    <div class="sg-body sg-centered">
      <div class="sg-modes sg-modes-left" role="group" aria-label="Soundgoodizer 预设 A B">
        ${['A', 'B'].map((code) => {
          const m = GOODIZER_MODES[code];
          return `<button type="button" class="sg-mode-btn ${goodizer.mode === code ? 'active' : ''}" data-goodizer-mode="${code}" title="${code} · ${m.name} (${m.en})"><b>${code}</b><small>${m.name}</small></button>`;
        }).join('')}
      </div>
      <div class="pedal-knobs sg-dial-knobs sg-giant-dial">
        ${knob('激励强度', 'goodizer.amount', goodizer.amount ?? 0.45, 0, 1, 0.01, '', 0.45)}
      </div>
      <div class="sg-modes sg-modes-right" role="group" aria-label="Soundgoodizer 预设 C D">
        ${['C', 'D'].map((code) => {
          const m = GOODIZER_MODES[code];
          return `<button type="button" class="sg-mode-btn ${goodizer.mode === code ? 'active' : ''}" data-goodizer-mode="${code}" title="${code} · ${m.name} (${m.en})"><b>${code}</b><small>${m.name}</small></button>`;
        }).join('')}
      </div>
    </div>
    <div class="sg-readout">
      <span class="sg-mode-pill">${activeMode.id} · ${activeMode.name}</span>
      <em class="sg-pct">${goodizer.on ? `${pct}% 激励中` : '转动金旋钮或点 A/B/C/D 启用'}</em>
    </div>
  </section>`;
}

function adsrSvgPath(adsr) {
  const a = Math.max(0.001, Math.min(2, Number(adsr.attack) || 0.01));
  const d = Math.max(0.01, Math.min(3, Number(adsr.decay) || 0.3));
  const s = Math.max(0, Math.min(1, Number(adsr.sustain) ?? 0.7));
  const r = Math.max(0.01, Math.min(5, Number(adsr.release) || 0.4));
  const ax = 6 + Math.min(34, (Math.log1p(a * 4) / Math.log1p(8)) * 34);
  const dx = ax + 8 + Math.min(34, (Math.log1p(d * 3) / Math.log1p(10)) * 34);
  const sy = 40 - s * 32;
  const sx = Math.min(118, dx + 26);
  const rx = Math.min(154, sx + 8 + Math.min(32, (Math.log1p(r * 2) / Math.log1p(11)) * 32));
  return `M6 40 L${ax.toFixed(1)} 8 L${dx.toFixed(1)} ${sy.toFixed(1)} L${sx.toFixed(1)} ${sy.toFixed(1)} L${rx.toFixed(1)} 40`;
}

function postFxDockMarkup(track, icon) {
  const pf = normalizePostFx(track.postFx);
  const dn = pf.denoise;
  const sc = pf.scene;
  const anyPost = dn.on || sc.on;
  const auPlugins = Array.isArray(track.auPlugins) ? track.auPlugins : [];
  return `<section class="postfx-dock ${anyPost ? 'on' : ''}" aria-label="声音后期实验室：智能降噪与场景声学模拟">
    <div class="pf-head">
      <div class="pf-title">
        <i class="pf-dot"></i>
        <b>POST FX · 声音后期实验室</b>
        <span class="pf-status" id="pf-summary-badge">${postFxSummary(pf)}</span>
      </div>
      <div class="pf-head-actions">
        ${track.kind === 'audio' ? `<button type="button" class="small-btn pf-spectral-btn" id="pf-spectral-denoise" title="对当前选中音频片段执行离线 FFT 频谱减法降噪并保存为干净新 Take">${icon('spark')}频谱降噪新建 Take</button>` : ''}
        <button type="button" class="small-btn pf-au-btn" id="pf-open-au-hub" title="管理并加载电脑中的第三方 AU / VST3 效果插件（如 FabFilter Pro-Q 4 / Pro-R 2 / Serum 2 FX）">${icon('workshop')}第三方 AU 插件${auPlugins.length ? ` (${auPlugins.length})` : ''}</button>
      </div>
    </div>
    <div class="pf-grid">
      <div class="pf-panel pf-denoise-panel ${dn.on ? 'on' : ''}">
        <div class="pf-panel-head">
          <div class="pf-panel-title">
            <b>智能降噪引擎</b>
            <small>去底噪 · 去喷麦 · 50/60Hz 电流声 · 去齿音</small>
          </div>
          <button type="button" class="pf-power ${dn.on ? 'on' : ''}" id="pf-denoise-toggle" aria-pressed="${dn.on}"><i></i><span>${dn.on ? '已开启' : '关闭'}</span></button>
        </div>
        <div class="pf-knobs-row">
          ${knob('降噪强度', 'post.denoise.amount', dn.amount, 0, 1, 0.01, '', 0.55)}
          ${knob('去喷麦低切', 'post.denoise.rumbleHz', dn.rumbleHz, 20, 260, 5, 'Hz', 85)}
          ${knob('去齿音', 'post.denoise.deEss', dn.deEss, 0, 1, 0.01, '', 0.25)}
          ${knob('去嘶声', 'post.denoise.hissCut', dn.hissCut, 0, 1, 0.01, '', 0.30)}
        </div>
        <div class="pf-hum-row">
          <span>电流声陷波</span>
          <div class="pf-seg" role="group" aria-label="交流电电流声陷波">
            ${[['off', '关'], ['50hz', '50Hz 国标'], ['60hz', '60Hz 美日']].map(([v, lbl]) => `<button type="button" class="pf-seg-btn ${dn.humMode === v ? 'active' : ''}" data-pf-hum="${v}">${lbl}</button>`).join('')}
          </div>
        </div>
      </div>

      <div class="pf-panel pf-scene-panel ${sc.on ? 'on' : ''}">
        <div class="pf-panel-head">
          <div class="pf-panel-title">
            <b>场景声学模拟</b>
            <small>电话亭 · 老式收音机 · 对讲机 · 扩音器 · 车站广播 · 水下…</small>
          </div>
          <button type="button" class="pf-power ${sc.on ? 'on' : ''}" id="pf-scene-toggle" aria-pressed="${sc.on}"><i></i><span>${sc.on ? '已开启' : '关闭'}</span></button>
        </div>
        <div class="pf-scene-chips" role="group" aria-label="场景音效预设">
          ${POST_FX_SCENES.map((s) => `<button type="button" class="pf-scene-chip ${sc.preset === s.id && (s.id === 'off' ? !sc.on : sc.on) ? 'active' : ''}" data-pf-scene="${s.id}" style="--sc-col:${s.accent}" title="${s.name} (${s.en}) · ${s.hint}"><b>${s.name}</b><small>${s.badge}</small></button>`).join('')}
        </div>
        <div class="pf-knobs-row pf-scene-knobs">
          ${knob('低切下限', 'post.scene.hpFreq', sc.hpFreq, 20, 2500, 10, 'Hz', 320)}
          ${knob('高切上限', 'post.scene.lpFreq', sc.lpFreq, 400, 20000, 50, 'Hz', 3300)}
          ${knob('话筒共振', 'post.scene.midGain', sc.midGain, -12, 12, 0.5, 'dB', 6.5)}
          ${knob('饱和颗粒', 'post.scene.drive', sc.drive, 0, 1, 0.01, '', 0.35)}
          ${knob('空间反射', 'post.scene.space', sc.space, 0, 1, 0.01, '', 0.36)}
          ${knob('干湿混合', 'post.scene.mix', sc.mix, 0, 1, 0.01, '', 1)}
        </div>
      </div>
    </div>
  </section>`;
}

function trackSourceLabel(track) {
  if (track.synth) return '合成器';
  if (track.kind === 'vocal') return '歌声轨';
  if (track.kind === 'sampler') return '采样轨';
  if (track.kind === 'audio') return '音频轨';
  return '采样乐器 (SF2)';
}

export function pedalboardMarkup(track, icon, projectReverb = {}) {
  const pedals = normalizePedals(track.pedals);
  const adsr = readAdsr(track);
  const mix = track.mix || {};
  const presetId = track.pedalPreset || '';
  const hasSynth = Boolean(track.synth);
  const eqBands = Array.isArray(mix.eq) ? mix.eq.filter((b) => b && b.enabled !== false) : [];
  const eqActive = !mix.bypassEq && (pedals.eq3.on || eqBands.length > 0);
  const compActive = (mix.compRatio ?? 1) > 1;
  const revSend = mix.send ?? 0;
  const revActive = pedals.reverb.on || revSend > 0.001;
  const currentRevModel = projectReverb.model || 'plate';
  const currentRevSize = projectReverb.size || 'medium';

  const flowNodes = [
    { id: 'gate', label: 'HN-2', on: pedals.gate.on },
    { id: 'comp', label: 'HC-3', on: compActive },
    { id: 'amp', label: 'HD-1', on: pedals.amp.on },
    { id: 'chorus', label: 'HCE-2', on: pedals.chorus.on },
    { id: 'phaser', label: 'HPH-3', on: pedals.phaser.on },
    { id: 'tremolo', label: 'HTR-2', on: pedals.tremolo.on },
    { id: 'delay', label: 'HDM-2', on: pedals.delay.on },
    { id: 'eq', label: 'PRO-Q', on: eqActive },
    { id: 'goodizer', label: 'GOODIZER', on: pedals.goodizer.on },
    { id: 'reverb', label: 'HRV-6', on: revActive }
  ];

  const flowHtml = `<div class="pedal-flow" aria-label="音频信号流向">
    <span class="flow-end flow-in">IN</span>
    ${flowNodes.map((n) => `<span class="flow-wire ${n.on ? 'on' : ''}"></span><span class="flow-node ${n.on ? 'on' : ''}" style="--node-led:${(PEDAL_THEMES[n.id] || PEDAL_THEMES.eq).led}">${n.label}</span>`).join('')}
    <span class="flow-wire ${flowNodes.some((n) => n.on) ? 'on' : ''}"></span>
    <span class="flow-end flow-out">OUT</span>
  </div>`;

  const DEFAULT_STOMP_ORDER = ['gate', 'comp', 'amp', 'chorus', 'phaser', 'tremolo', 'delay', 'eq', 'reverb'];
  const savedOrder = Array.isArray(track.pedals?.order) ? track.pedals.order : [];
  const stompOrder = [
    ...savedOrder.filter((id) => DEFAULT_STOMP_ORDER.includes(id)),
    ...DEFAULT_STOMP_ORDER.filter((id) => !savedOrder.includes(id))
  ];

  const stompMap = {
    gate: {
      id: 'gate',
      flowLabel: 'HN-2',
      on: pedals.gate.on,
      html: stompBox({
        id: 'gate',
        on: pedals.gate.on,
        knobCount: 2,
        knobsHtml: `${knob('阈值', 'gate.threshold', pedals.gate.threshold, -80, -10, 1, 'dB')}${knob('释放', 'gate.release', pedals.gate.release, 0.01, 1, 0.01, 's')}`
      })
    },
    comp: {
      id: 'comp',
      flowLabel: 'HC-3',
      on: compActive,
      html: stompBox({
        id: 'comp',
        on: compActive,
        knobCount: 4,
        knobsHtml: `${knob('阈值', 'comp.threshold', mix.compThreshold ?? -18, -60, 0, 1, 'dB')}${knob('比例', 'comp.ratio', mix.compRatio ?? 2.5, 1, 20, 0.1)}${knob('补偿', 'comp.makeup', mix.compMakeup ?? 0, -12, 24, 0.5, 'dB')}${knob('干湿', 'comp.mix', mix.compMix ?? 1, 0, 1, 0.01)}`,
        actionHtml: `<button type="button" class="pedal-more" data-pedal-detail="comp" title="详细压缩器" aria-label="详细压缩器">${icon('settings')}</button>`
      })
    },
    amp: {
      id: 'amp',
      flowLabel: 'HD-1',
      on: pedals.amp.on,
      html: stompBox({
        id: 'amp',
        on: pedals.amp.on,
        knobCount: 5,
        knobsHtml: `${knob('过载', 'amp.drive', pedals.amp.drive, 0, 1, 0.01)}${knob('低频', 'amp.bass', pedals.amp.bass, -12, 12, 0.5, 'dB')}${knob('中频', 'amp.mid', pedals.amp.mid, -12, 12, 0.5, 'dB')}${knob('高频', 'amp.treble', pedals.amp.treble, -12, 12, 0.5, 'dB')}${knob('电平', 'amp.level', pedals.amp.level, 0, 1.5, 0.01)}`,
        extraHtml: `<div class="stomp-cab-row"><select class="pedal-cab" data-pedal-cab="amp.cab" aria-label="箱体">${[['open', '开阔箱体'], ['closed', '密闭箱体'], ['direct', '直通']].map(([value, name]) => `<option value="${value}" ${pedals.amp.cab === value ? 'selected' : ''}>${name}</option>`).join('')}</select></div>`
      })
    },
    chorus: {
      id: 'chorus',
      flowLabel: 'HCE-2',
      on: pedals.chorus.on,
      html: stompBox({
        id: 'chorus',
        on: pedals.chorus.on,
        knobCount: 3,
        knobsHtml: `${knob('速率', 'chorus.rate', pedals.chorus.rate, 0.1, 8, 0.05, 'Hz')}${knob('深度', 'chorus.depth', pedals.chorus.depth, 0, 1, 0.01)}${knob('干湿', 'chorus.mix', pedals.chorus.mix, 0, 1, 0.01)}`
      })
    },
    phaser: {
      id: 'phaser',
      flowLabel: 'HPH-3',
      on: pedals.phaser.on,
      html: stompBox({
        id: 'phaser',
        on: pedals.phaser.on,
        knobCount: 3,
        knobsHtml: `${knob('速率', 'phaser.rate', pedals.phaser.rate, 0.05, 5, 0.05, 'Hz')}${knob('深度', 'phaser.depth', pedals.phaser.depth, 0, 1, 0.01)}${knob('干湿', 'phaser.mix', pedals.phaser.mix, 0, 1, 0.01)}`
      })
    },
    tremolo: {
      id: 'tremolo',
      flowLabel: 'HTR-2',
      on: pedals.tremolo.on,
      html: stompBox({
        id: 'tremolo',
        on: pedals.tremolo.on,
        knobCount: 2,
        knobsHtml: `${knob('速率', 'tremolo.rate', pedals.tremolo.rate, 0.3, 14, 0.1, 'Hz')}${knob('深度', 'tremolo.depth', pedals.tremolo.depth, 0, 1, 0.01)}`
      })
    },
    delay: {
      id: 'delay',
      flowLabel: 'HDM-2',
      on: pedals.delay.on,
      html: stompBox({
        id: 'delay',
        on: pedals.delay.on,
        knobCount: 3,
        knobsHtml: `${knob('时间', 'delay.time', pedals.delay.time, 0.02, 1.2, 0.01, 's')}${knob('反馈', 'delay.feedback', pedals.delay.feedback, 0, 0.92, 0.01)}${knob('干湿', 'delay.mix', pedals.delay.mix, 0, 1, 0.01)}`
      })
    },
    eq: {
      id: 'eq',
      flowLabel: 'PRO-Q',
      on: eqActive,
      html: stompBox({
        id: 'eq',
        switchId: 'eq3',
        on: eqActive,
        knobCount: 3,
        knobsHtml: `${knob('低频', 'eq3.low', pedals.eq3.low, -18, 18, 0.5, 'dB')}${knob('中频', 'eq3.mid', pedals.eq3.mid, -18, 18, 0.5, 'dB')}${knob('高频', 'eq3.high', pedals.eq3.high, -18, 18, 0.5, 'dB')}`,
        statusText: `${eqBands.length} 段 PRO-Q`,
        actionHtml: `<button type="button" class="small-btn pedal-eq-open" data-pedal-detail="eq" title="打开交互式参数均衡曲线" aria-label="打开参数均衡器">${icon('eq')}曲线</button>`
      })
    },
    reverb: {
      id: 'reverb',
      flowLabel: 'HRV-6',
      on: revActive,
      html: stompBox({
        id: 'reverb',
        on: revActive,
        knobCount: 1,
        knobsHtml: `${knob('发送', 'reverb.send', revSend, 0, 1, 0.01)}`,
        extraHtml: `<div class="pedal-rev-models" role="group" aria-label="混响类型">${REVERB_MODELS.map((m) => `<button type="button" class="rev-mini ${m.id === currentRevModel ? 'active' : ''}" data-pedal-rev-model="${m.id}" title="${m.name} (${m.en}) · ${m.best}">${m.name}</button>`).join('')}</div><div class="pedal-rev-sizes" role="group" aria-label="空间尺寸">${REVERB_SIZES.map((s) => `<button type="button" class="rev-size-mini ${s.id === currentRevSize ? 'active' : ''}" data-pedal-rev-size="${s.id}">${s.name}</button>`).join('')}</div>`,
        statusText: '共享总线',
        actionHtml: `<button type="button" class="pedal-more" data-pedal-detail="reverb" title="详细混响参数" aria-label="详细混响">${icon('reverb')}</button>`
      })
    }
  };

  const orderedItems = stompOrder.map((id) => stompMap[id]).filter(Boolean);
  const row1 = orderedItems.slice(0, 5);
  const row2 = orderedItems.slice(5);
  const pf = normalizePostFx(track.postFx);
  const postActive = pf.denoise.on || pf.scene.on;
  const orderedFlowNodes = [
    ...orderedItems.map((it) => ({ id: it.id, label: it.flowLabel, on: it.on })),
    { id: 'goodizer', label: 'GOODIZER', on: pedals.goodizer.on },
    { id: 'postfx', label: pf.scene.on && pf.scene.preset !== 'off' ? 'POST·场景' : 'POST·降噪', on: postActive }
  ];
  const anyActive = orderedFlowNodes.some((n) => n.on);
  const dynamicFlowHtml = `<div class="pedal-flow" aria-label="音频信号流向（拖拽单块可调换顺序）">
    <span class="flow-end flow-in">IN</span>
    ${orderedFlowNodes.map((n) => `<span class="flow-wire ${n.on ? 'on' : ''}"></span><span class="flow-node ${n.on ? 'on' : ''}" data-flow-node="${n.id}" style="--node-led:${(PEDAL_THEMES[n.id] || PEDAL_THEMES.eq).led}">${n.label}</span>`).join('')}
    <span class="flow-wire ${anyActive ? 'on' : ''}"></span>
    <span class="flow-end flow-out">OUT</span>
  </div>`;

  const renderRow = (items, { showIn = false, showOut = false } = {}) => {
    const parts = [];
    if (showIn) {
      parts.push(`<div class="pedal-jack-terminal in" title="音频输入 IN">${pixelJackTerminalSvg('in')}<span>IN</span></div>`);
      parts.push(`<div class="pedal-cable-link">${pixelPatchCableSvg(items[0]?.on)}</div>`);
    }
    items.forEach((item, idx) => {
      parts.push(item.html);
      if (idx < items.length - 1) {
        parts.push(`<div class="pedal-cable-link">${pixelPatchCableSvg(item.on || items[idx + 1].on)}</div>`);
      }
    });
    if (showOut) {
      parts.push(`<div class="pedal-cable-link">${pixelPatchCableSvg(items[items.length - 1]?.on)}</div>`);
      parts.push(`<div class="pedal-jack-terminal out" title="音频输出 OUT">${pixelJackTerminalSvg('out')}<span>OUT</span></div>`);
    }
    return parts.join('');
  };

  return `<div class="pedalboard">
    <div class="pedal-top-bar">
      <div class="pedal-top-row">
        <div class="pedal-presets" role="group" aria-label="音色预设">${PEDAL_PRESETS.map((preset) => `<button type="button" class="pedal-preset ${preset.id === presetId ? 'active' : ''}" data-pedal-preset="${preset.id}" title="${preset.name} · ${preset.en}">${preset.name}</button>`).join('')}</div>
        <button type="button" class="pedal-ab-btn ${anyActive ? 'wet' : 'dry'}" id="pedal-bypass-all" title="一键 A/B 干湿直通对比（快速对比加效果器前后的听感差异）"><i></i><span>${anyActive ? 'A/B · 效果开启' : 'A/B · 全链直通'}</span></button>
      </div>
      ${dynamicFlowHtml}
    </div>

    <div class="pedal-studio-rack">
      ${fabFilterDockMarkup(track, icon, eqActive, eqBands.length)}
      ${soundgoodizerDockMarkup(pedals.goodizer)}
    </div>

    ${postFxDockMarkup(track, icon)}

    <div class="pedal-board-deck">
      <div class="pedal-chain pedal-chain-row">${renderRow(row1, { showIn: true })}</div>
      <div class="pedal-row-bridge" aria-hidden="true"><span class="bridge-line"></span><span class="bridge-tag">SERIES PATCH CABLE · 串联跳线</span><span class="bridge-line"></span></div>
      <div class="pedal-chain pedal-chain-row pedal-chain-row-2">${renderRow(row2, { showOut: true })}</div>
    </div>

    <section class="pedal-adsr-dock ${hasSynth ? 'supported' : 'unsupported'}" data-pedal="adsr" aria-label="ADSR 包络控制">
      <div class="adsr-dock-head">
        <div class="adsr-dock-title">
          <b>ADSR 包络</b>
          <span class="adsr-scope-badge ${hasSynth ? 'ok' : ''}">${hasSynth ? '已同步至合成器 ENV1 · 实时生效' : `当前为${trackSourceLabel(track)} · 仅合成器轨道支持 ADSR`}</span>
        </div>
        <div class="adsr-dock-actions">
          <button type="button" class="small-btn" id="pedal-workshop" title="打开合成器工坊">${icon('workshop')} ${hasSynth ? '合成器工坊' : '切换/编辑合成器'}</button>
        </div>
      </div>
      <div class="adsr-dock-body">
        <svg class="adsr-preview" viewBox="0 0 160 46" aria-hidden="true">
          <line x1="6" y1="40" x2="154" y2="40" stroke="var(--border-subtle)" stroke-width="1"/>
          <path class="adsr-fill" d="${adsrSvgPath(adsr)} L6 40 Z"/>
          <path class="adsr-line" d="${adsrSvgPath(adsr)}"/>
        </svg>
        <div class="adsr-knobs">
          ${knob('Attack 起音', 'adsr.attack', adsr.attack, 0.001, 2, 0.001, 's')}
          ${knob('Decay 衰减', 'adsr.decay', adsr.decay, 0.01, 3, 0.01, 's')}
          ${knob('Sustain 持续', 'adsr.sustain', adsr.sustain, 0, 1, 0.01)}
          ${knob('Release 释放', 'adsr.release', adsr.release, 0.01, 5, 0.01, 's')}
        </div>
      </div>
    </section>
  </div>`;
}
