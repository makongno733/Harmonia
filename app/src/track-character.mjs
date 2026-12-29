// HARMONIA MIDI 乐器角色化视觉（左侧音轨槽内置像素乐器插画 + RPG 动态能量槽）与鼓组卷帘窗 GM 部件映射
import { getInstrument } from './instruments.mjs';
import { pieceForPitch, drumPieceInfo } from './drums.mjs';
import { trackInstrumentArtId, trackSlotInstrumentSvg } from './pixel-art.mjs';

/** 将任意轨道归类为清晰的角色家族。 */
export function trackFamily(track) {
  if (!track) return 'piano';
  if (track.kind === 'vocal') return 'vocal';
  if (track.kind === 'sampler') return 'sampler';
  if (track.kind === 'audio') return 'audio';
  if (track.synth) return 'synth';
  if (track.instrument === 'drums') return 'drums';
  const inst = track.voice?.instrumentId ? getInstrument(track.voice.instrumentId) : null;
  const cat = inst?.category || track.instrument || 'keys';
  if (cat === 'drums') return 'drums';
  if (cat === 'bass') return 'bass';
  if (cat === 'guitar') return 'guitar';
  if (cat === 'synth' || cat === 'pad') return 'synth';
  if (cat === 'strings') return 'strings';
  if (cat === 'brass' || cat === 'wind' || cat === 'winds') return 'wind';
  return 'piano';
}

export const FAMILY_META = Object.freeze({
  piano:   { label: '键盘角色', range: [36, 96],  hint: 'C2 – C7' },
  bass:    { label: '贝斯角色', range: [28, 55],  hint: 'E1 – G3 低频区' },
  guitar:  { label: '吉他角色', range: [40, 84],  hint: 'E2 – C6 指板音域' },
  synth:   { label: '合成主音', range: [36, 96],  hint: '合成器音域' },
  drums:   { label: '鼓组部件', range: [35, 59],  hint: 'GM 标准打击乐' },
  strings: { label: '弦乐角色', range: [36, 96],  hint: 'C2 – C7 弦乐区' },
  wind:    { label: '管乐角色', range: [48, 88],  hint: 'C3 – E6 管乐区' },
  vocal:   { label: '歌声角色', range: [48, 84],  hint: 'C3 – C6 人声区' },
  sampler: { label: '采样鼓垫', range: [36, 68],  hint: '切片 / 鼓垫区' },
  audio:   { label: '音频轨道', range: [36, 84],  hint: '波形音频' }
});

export function familyRollMeta(family) {
  return FAMILY_META[family] || FAMILY_META.piano;
}

/**
 * 轻量像素风特征纹样（crispEdges），用于工具栏角色徽章与检查器标题装饰。
 */
const PIXEL_MOTIFS = {
  piano: `<rect x="2" y="2" width="3" height="10"/><rect x="6" y="2" width="3" height="10"/><rect x="10" y="2" width="3" height="10"/><rect x="14" y="2" width="3" height="10"/><rect x="18" y="2" width="3" height="10"/><rect x="4" y="2" width="2" height="6" fill="#000" opacity=".65"/><rect x="8" y="2" width="2" height="6" fill="#000" opacity=".65"/><rect x="16" y="2" width="2" height="6" fill="#000" opacity=".65"/>`,
  bass: `<rect x="2" y="9" width="4" height="3"/><rect x="6" y="6" width="4" height="6"/><rect x="10" y="4" width="4" height="8"/><rect x="14" y="7" width="4" height="5"/><rect x="18" y="9" width="4" height="3"/><rect x="2" y="2" width="20" height="1" opacity=".5"/>`,
  guitar: `<rect x="4" y="3" width="14" height="1"/><rect x="4" y="6" width="14" height="1"/><rect x="4" y="9" width="14" height="1"/><rect x="8" y="2" width="2" height="9" opacity=".65"/><rect x="14" y="2" width="2" height="9" opacity=".65"/><rect x="19" y="5" width="3" height="3"/>`,
  synth: `<rect x="2" y="9" width="2" height="2"/><rect x="4" y="7" width="2" height="2"/><rect x="6" y="5" width="2" height="2"/><rect x="8" y="3" width="2" height="8"/><rect x="10" y="9" width="2" height="2"/><rect x="12" y="7" width="2" height="2"/><rect x="14" y="5" width="2" height="2"/><rect x="16" y="3" width="2" height="8"/><rect x="18" y="9" width="4" height="2"/>`,
  drums: `<rect x="3" y="3" width="6" height="1"/><rect x="5" y="4" width="2" height="8"/><rect x="11" y="5" width="6" height="6"/><rect x="13" y="7" width="2" height="2" fill="#000" opacity=".6"/><rect x="19" y="2" width="4" height="1"/><rect x="20" y="3" width="2" height="9"/>`,
  strings: `<rect x="2" y="10" width="3" height="2"/><rect x="5" y="8" width="3" height="2"/><rect x="8" y="6" width="4" height="2"/><rect x="12" y="4" width="4" height="2"/><rect x="16" y="6" width="3" height="2"/><rect x="19" y="8" width="3" height="2"/>`,
  wind: `<rect x="3" y="6" width="8" height="2"/><rect x="11" y="5" width="3" height="4"/><rect x="14" y="4" width="3" height="6"/><rect x="19" y="4" width="2" height="2" opacity=".7"/><rect x="21" y="7" width="2" height="2" opacity=".5"/>`,
  vocal: `<rect x="6" y="3" width="4" height="6"/><rect x="5" y="9" width="6" height="1"/><rect x="7" y="10" width="2" height="2"/><rect x="15" y="4" width="2" height="2"/><rect x="17" y="2" width="2" height="6"/><rect x="19" y="4" width="2" height="2"/>`,
  sampler: `<rect x="3" y="3" width="3" height="3"/><rect x="8" y="3" width="3" height="3"/><rect x="13" y="3" width="3" height="3"/><rect x="18" y="3" width="3" height="3"/><rect x="3" y="8" width="3" height="3"/><rect x="8" y="8" width="3" height="3" opacity=".45"/><rect x="13" y="8" width="3" height="3"/><rect x="18" y="8" width="3" height="3" opacity=".45"/>`,
  audio: `<rect x="3" y="6" width="2" height="2"/><rect x="6" y="4" width="2" height="6"/><rect x="9" y="2" width="2" height="10"/><rect x="12" y="5" width="2" height="4"/><rect x="15" y="3" width="2" height="8"/><rect x="18" y="5" width="2" height="4"/>`
};

export function characterPixelMotif(family) {
  const body = PIXEL_MOTIFS[family] || PIXEL_MOTIFS.piano;
  return `<svg class="track-motif" viewBox="0 0 24 14" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
}

/**
 * 左侧音轨槽内部的像素乐器插画区（直接位于音轨名称下方，作为音轨槽本体的视觉组成部分）。
 */
export function trackSlotArtMarkup(track, label = '') {
  const family = trackFamily(track);
  const artId = trackInstrumentArtId(track, family);
  const meta = familyRollMeta(family);
  const pct = track?.mute ? 0 : Math.round(Math.max(0, Math.min(1, Number(track?.gain ?? 0.72))) * 100);
  return `<div class="track-slot-stage" data-family="${family}" data-art="${artId}" aria-hidden="true">
    <div class="track-slot-art">${trackSlotInstrumentSvg(track, family)}</div>
    <div class="track-slot-meta">
      <span class="track-slot-inst">${label || meta.label}</span>
      <em class="track-slot-lv">LV.${String(pct).padStart(2, '0')}</em>
    </div>
  </div>`;
}

const escAttr = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

/**
 * RPG 角色能量槽（支持直接左右拖拽调节轨道音量、双击复位 100%，播放时同步叠加实时 VU 动态发光）。
 */
export function characterEnergyMarkup(track) {
  const pct = track.mute ? 0 : Math.round(Math.max(0, Math.min(1, Number(track.gain ?? 0.72))) * 100);
  const volPct = track.mute ? 0 : Math.round(Math.max(0, Math.min(1.5, Number(track.gain ?? 0.72))) * 100);
  const safeId = escAttr(track.id || '');
  const safeName = escAttr(track.name || '轨道');
  return `<div class="char-energy" data-energy-gain="${safeId}" role="slider" aria-label="${safeName} 音量能量槽" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${volPct}" title="左右拖动直接调节轨道音量（${volPct}% · 双击复位 100%${track.mute ? ' · 已静音' : ''}）"><i style="width:${pct}%"></i><em class="energy-live" data-track-meter="${safeId}" style="width:0%"></em></div>`;
}

/**
 * GM 打击乐标准 MIDI 音高映射表（与 app/src/drums.mjs 的 DRUM_PIECES 严格一致）。
 */
export const GM_DRUM_NOTES = Object.freeze({
  35: { name: '声学底鼓', short: '底鼓 B', piece: 'kick' },
  36: { name: '底鼓',     short: '底鼓',   piece: 'kick' },
  37: { name: '边击',     short: '边击',   piece: 'rim' },
  38: { name: '军鼓',     short: '军鼓',   piece: 'snare' },
  39: { name: '拍手',     short: '拍手',   piece: 'clap' },
  40: { name: '电军鼓',   short: '电军鼓', piece: 'snare' },
  41: { name: '低落地通', short: '低通 1', piece: 'tom' },
  42: { name: '闭镲',     short: '闭镲',   piece: 'hat' },
  43: { name: '落地通',   short: '落地通', piece: 'tom' },
  44: { name: '踏镲',     short: '踏镲',   piece: 'hat' },
  45: { name: '低通鼓',   short: '低通',   piece: 'tom' },
  46: { name: '开镲',     short: '开镲',   piece: 'openhat' },
  47: { name: '中低通',   short: '中低通', piece: 'tom' },
  48: { name: '中高通',   short: '中高通', piece: 'tom' },
  49: { name: '吊镲 1',   short: '吊镲 1', piece: 'crash' },
  50: { name: '高通鼓',   short: '高通',   piece: 'tom' },
  51: { name: '叮叮镲',   short: '叮镲',   piece: 'ride' },
  52: { name: '中国镲',   short: '中国镲', piece: 'crash' },
  53: { name: '镲帽',     short: '镲帽',   piece: 'ride' },
  54: { name: '铃鼓',     short: '铃鼓',   piece: 'perc' },
  55: { name: '水镲',     short: '水镲',   piece: 'crash' },
  56: { name: '牛铃',     short: '牛铃',   piece: 'perc' },
  57: { name: '吊镲 2',   short: '吊镲 2', piece: 'crash' },
  59: { name: '叮叮镲 2', short: '叮镲 2', piece: 'ride' }
});

const DRUM_ICONS = {
  kick:    `<circle cx="8" cy="8.5" r="5" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="8" cy="8.5" r="1.6" fill="currentColor"/><path d="M4 13.5h8" stroke="currentColor" stroke-width="1.3"/>`,
  snare:   `<ellipse cx="8" cy="5.5" rx="5.5" ry="2" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M2.5 5.5v4.5c0 1.1 2.5 2 5.5 2s5.5-.9 5.5-2V5.5" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M3 3l10 4" stroke="currentColor" stroke-width="1.2" opacity=".75"/>`,
  rim:     `<ellipse cx="8" cy="8" rx="5.5" ry="2.6" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M3 4l6 4" stroke="currentColor" stroke-width="1.5"/>`,
  clap:    `<path d="M4 10l3-5.5 2 3 2.5-4L13 10" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><path d="M3 12.5h10" stroke="currentColor" stroke-width="1.3"/>`,
  hat:     `<path d="M2 7h12M3 9h10M8 2.5v11.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>`,
  openhat: `<path d="M2 5.5h12M2 10h12M8 2v12" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>`,
  tom:     `<ellipse cx="8" cy="5.5" rx="4.5" ry="1.8" fill="none" stroke="currentColor" stroke-width="1.4"/><path d="M3.5 5.5v5.5c0 1 2 1.8 4.5 1.8s4.5-.8 4.5-1.8V5.5" fill="none" stroke="currentColor" stroke-width="1.4"/>`,
  crash:   `<path d="M2 6.5l12-2.5M8 5.2v9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M4 2.5l1.5 1.5M12 2l-1 1.5" stroke="currentColor" stroke-width="1.2" opacity=".7"/>`,
  ride:    `<path d="M2 6.5q6-2.5 12 0M8 5v9" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><circle cx="8" cy="5.2" r="1.4" fill="currentColor"/>`,
  perc:    `<polygon points="8,2.5 13.5,12.5 2.5,12.5" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>`
};

export function drumPieceIcon(pieceId) {
  const inner = DRUM_ICONS[pieceId] || DRUM_ICONS.perc;
  return `<svg class="drum-key-icon" viewBox="0 0 16 16" aria-hidden="true">${inner}</svg>`;
}

/** 返回某个 MIDI 音高在鼓轨卷帘窗中的显示信息（保留底层 MIDI 编号）。 */
export function drumRowInfo(pitch) {
  const exact = GM_DRUM_NOTES[pitch];
  if (exact) {
    return { pitch, name: exact.name, short: exact.short, piece: exact.piece, known: true };
  }
  const piece = pieceForPitch(pitch);
  const info = drumPieceInfo(piece);
  return { pitch, name: `${info.name} ${pitch}`, short: '', piece, known: false };
}
