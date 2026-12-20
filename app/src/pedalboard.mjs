// HARMONIA 像素实体单块效果器工作台（Harmonia 原创 BOSS 启发单块外壳 + 像素跳线信号链 + 统一均衡入口 + 真实多型号混响 + 底部 ADSR 包络坞）
import { PEDAL_PRESETS, normalizePedals, readAdsr } from './pedals.mjs';
import { REVERB_MODELS, REVERB_SIZES } from './reverb.mjs';
import {
  PEDAL_THEMES,
  pedalBadgeSvg,
  pixelPatchCableSvg,
  stompFootswitchSvg,
  pixelJackTerminalSvg
} from './pixel-art.mjs';

const knob = (label, path, value, min, max, step, unit = '') => {
  const digits = step >= 1 ? 0 : step >= 0.1 ? 1 : step >= 0.01 ? 2 : 3;
  return `<label class="pedal-knob"><span>${label}</span><input type="number" data-pedal-path="${path}" value="${Number(value).toFixed(digits)}" min="${min}" max="${max}" step="${step}" aria-label="${label}" data-unit="${unit}"></label>`;
};

function stompBox({ id, switchId = id, on, knobsHtml, extraHtml = '', statusText, actionHtml = '' }) {
  const theme = PEDAL_THEMES[id] || PEDAL_THEMES.eq;
  const style = [
    `--stomp-body:${theme.body}`,
    `--stomp-light:${theme.bodyLight}`,
    `--stomp-dark:${theme.bodyDark}`,
    `--stomp-deck:${theme.deck}`,
    `--stomp-accent:${theme.accent}`,
    `--stomp-led:${theme.led}`
  ].join(';');

  return `<section class="pedal stomp-box pedal-${id} ${on ? 'on' : ''}" data-pedal="${id}" style="${style}">
    <div class="stomp-deck">
      <div class="stomp-deck-top">
        <span class="stomp-code">${theme.code}</span>
        <span class="stomp-led-wrap" title="${on ? '已启用' : '旁通'}"><i class="pedal-led"></i></span>
        <span class="stomp-cn">${theme.cn}</span>
      </div>
      <div class="pedal-knobs">${knobsHtml}</div>
      ${extraHtml}
    </div>
    <div class="stomp-plate">
      <div class="stomp-plate-left">
        ${pedalBadgeSvg(id)}
        <div class="stomp-titles">
          <b>${theme.name}</b>
          <code>${statusText || (on ? 'ACTIVE' : 'BYPASS')}</code>
        </div>
      </div>
      ${actionHtml ? `<div class="stomp-plate-action">${actionHtml}</div>` : ''}
    </div>
    <button type="button" class="pedal-switch stomp-footswitch ${on ? 'on' : ''}" data-pedal-switch="${switchId}" aria-pressed="${on}" title="踩下切换 ${theme.cn}（${on ? '当前开启' : '当前旁通'}）" aria-label="${theme.cn} 脚踏开关">
      ${stompFootswitchSvg(id, on)}
      <span class="stomp-foot-label">${on ? 'ON' : 'BYPASS'}</span>
    </button>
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
    { id: 'gate', label: 'GATE', on: pedals.gate.on },
    { id: 'comp', label: 'COMP', on: compActive },
    { id: 'amp', label: 'AMP', on: pedals.amp.on },
    { id: 'chorus', label: 'CHORUS', on: pedals.chorus.on },
    { id: 'phaser', label: 'PHASER', on: pedals.phaser.on },
    { id: 'tremolo', label: 'TREMOLO', on: pedals.tremolo.on },
    { id: 'delay', label: 'DELAY', on: pedals.delay.on },
    { id: 'eq', label: 'EQ', on: eqActive },
    { id: 'reverb', label: 'REVERB', on: revActive }
  ];

  const flowHtml = `<div class="pedal-flow" aria-label="音频信号流向">
    <span class="flow-end flow-in">IN</span>
    ${flowNodes.map((n) => `<span class="flow-wire ${n.on ? 'on' : ''}"></span><span class="flow-node ${n.on ? 'on' : ''}" style="--node-led:${(PEDAL_THEMES[n.id] || PEDAL_THEMES.eq).led}">${n.label}</span>`).join('')}
    <span class="flow-wire ${flowNodes.some((n) => n.on) ? 'on' : ''}"></span>
    <span class="flow-end flow-out">OUT</span>
  </div>`;

  const row1 = [
    {
      on: pedals.gate.on,
      html: stompBox({
        id: 'gate',
        on: pedals.gate.on,
        knobsHtml: `${knob('阈值', 'gate.threshold', pedals.gate.threshold, -80, -10, 1, 'dB')}${knob('释放', 'gate.release', pedals.gate.release, 0.01, 1, 0.01, 's')}`
      })
    },
    {
      on: compActive,
      html: stompBox({
        id: 'comp',
        on: compActive,
        knobsHtml: `${knob('阈值', 'comp.threshold', mix.compThreshold ?? -18, -60, 0, 1, 'dB')}${knob('比例', 'comp.ratio', mix.compRatio ?? 2.5, 1, 20, 0.1)}${knob('补偿', 'comp.makeup', mix.compMakeup ?? 0, -12, 24, 0.5, 'dB')}${knob('干湿', 'comp.mix', mix.compMix ?? 1, 0, 1, 0.01)}`,
        actionHtml: `<button type="button" class="pedal-more" data-pedal-detail="comp" title="详细压缩器" aria-label="详细压缩器">${icon('settings')}</button>`
      })
    },
    {
      on: pedals.amp.on,
      html: stompBox({
        id: 'amp',
        on: pedals.amp.on,
        knobsHtml: `${knob('过载', 'amp.drive', pedals.amp.drive, 0, 1, 0.01)}${knob('低频', 'amp.bass', pedals.amp.bass, -12, 12, 0.5, 'dB')}${knob('中频', 'amp.mid', pedals.amp.mid, -12, 12, 0.5, 'dB')}${knob('高频', 'amp.treble', pedals.amp.treble, -12, 12, 0.5, 'dB')}${knob('电平', 'amp.level', pedals.amp.level, 0, 1.5, 0.01)}`,
        extraHtml: `<div class="stomp-cab-row"><select class="pedal-cab" data-pedal-cab="amp.cab" aria-label="箱体">${[['open', '开阔箱体'], ['closed', '密闭箱体'], ['direct', '直通']].map(([value, name]) => `<option value="${value}" ${pedals.amp.cab === value ? 'selected' : ''}>${name}</option>`).join('')}</select></div>`
      })
    },
    {
      on: pedals.chorus.on,
      html: stompBox({
        id: 'chorus',
        on: pedals.chorus.on,
        knobsHtml: `${knob('速率', 'chorus.rate', pedals.chorus.rate, 0.1, 8, 0.05, 'Hz')}${knob('深度', 'chorus.depth', pedals.chorus.depth, 0, 1, 0.01)}${knob('干湿', 'chorus.mix', pedals.chorus.mix, 0, 1, 0.01)}`
      })
    },
    {
      on: pedals.phaser.on,
      html: stompBox({
        id: 'phaser',
        on: pedals.phaser.on,
        knobsHtml: `${knob('速率', 'phaser.rate', pedals.phaser.rate, 0.05, 5, 0.05, 'Hz')}${knob('深度', 'phaser.depth', pedals.phaser.depth, 0, 1, 0.01)}${knob('干湿', 'phaser.mix', pedals.phaser.mix, 0, 1, 0.01)}`
      })
    }
  ];

  const row2 = [
    {
      on: pedals.tremolo.on,
      html: stompBox({
        id: 'tremolo',
        on: pedals.tremolo.on,
        knobsHtml: `${knob('速率', 'tremolo.rate', pedals.tremolo.rate, 0.3, 14, 0.1, 'Hz')}${knob('深度', 'tremolo.depth', pedals.tremolo.depth, 0, 1, 0.01)}`
      })
    },
    {
      on: pedals.delay.on,
      html: stompBox({
        id: 'delay',
        on: pedals.delay.on,
        knobsHtml: `${knob('时间', 'delay.time', pedals.delay.time, 0.02, 1.2, 0.01, 's')}${knob('反馈', 'delay.feedback', pedals.delay.feedback, 0, 0.92, 0.01)}${knob('干湿', 'delay.mix', pedals.delay.mix, 0, 1, 0.01)}`
      })
    },
    {
      on: eqActive,
      html: stompBox({
        id: 'eq',
        switchId: 'eq3',
        on: eqActive,
        knobsHtml: `${knob('低频', 'eq3.low', pedals.eq3.low, -18, 18, 0.5, 'dB')}${knob('中频', 'eq3.mid', pedals.eq3.mid, -18, 18, 0.5, 'dB')}${knob('高频', 'eq3.high', pedals.eq3.high, -18, 18, 0.5, 'dB')}`,
        statusText: `${eqBands.length} 段 EQ`,
        actionHtml: `<button type="button" class="small-btn pedal-eq-open" data-pedal-detail="eq" title="打开交互式参数均衡曲线" aria-label="打开参数均衡器">${icon('eq')}曲线</button>`
      })
    },
    {
      on: revActive,
      html: stompBox({
        id: 'reverb',
        on: revActive,
        knobsHtml: `${knob('发送', 'reverb.send', revSend, 0, 1, 0.01)}`,
        extraHtml: `<div class="pedal-rev-models" role="group" aria-label="混响类型">${REVERB_MODELS.map((m) => `<button type="button" class="rev-mini ${m.id === currentRevModel ? 'active' : ''}" data-pedal-rev-model="${m.id}" title="${m.name} (${m.en}) · ${m.best}">${m.name}</button>`).join('')}</div><div class="pedal-rev-sizes" role="group" aria-label="空间尺寸">${REVERB_SIZES.map((s) => `<button type="button" class="rev-size-mini ${s.id === currentRevSize ? 'active' : ''}" data-pedal-rev-size="${s.id}">${s.name}</button>`).join('')}</div>`,
        statusText: '共享总线',
        actionHtml: `<button type="button" class="pedal-more" data-pedal-detail="reverb" title="详细混响参数" aria-label="详细混响">${icon('reverb')}</button>`
      })
    }
  ];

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
      <div class="pedal-presets" role="group" aria-label="音色预设">${PEDAL_PRESETS.map((preset) => `<button type="button" class="pedal-preset ${preset.id === presetId ? 'active' : ''}" data-pedal-preset="${preset.id}" title="${preset.name} · ${preset.en}">${preset.name}</button>`).join('')}</div>
      ${flowHtml}
    </div>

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
