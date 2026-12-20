// HARMONIA 1.2.0 Studio Icon Set — unified 24×24 geometric grid, 1.6px stroke, optical balance.
const S = 'stroke="currentColor" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" fill="none"';
const F = 'fill="currentColor"';
const A = 'fill="currentColor" opacity=".16"';
const wrap = (inner) => `<svg class="icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${inner}</svg>`;

export const HARMONIA_LOGO_SVG = `<svg class="brand-mark" viewBox="0 0 32 32" width="26" height="26" aria-hidden="true" focusable="false">
  <rect x="1" y="1" width="30" height="30" rx="7" fill="var(--bg-3, #24282f)" stroke="var(--border-default, rgba(255,255,255,0.12))" stroke-width="1.2"/>
  <path d="M10.5 7.5C8.5 10.5 8.5 16.5 11.5 21.5h9c3-5 3-11 1-14" stroke="var(--accent, #e5a952)" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" fill="none"/>
  <path d="M10 10.5h12" stroke="var(--accent, #e5a952)" stroke-width="1.5" stroke-linecap="round"/>
  <path d="M13.5 10.5v11M16 10.5v11M18.5 10.5v11" stroke="var(--text-primary, #eceff4)" stroke-width="1.2" stroke-linecap="round" opacity=".82"/>
  <path d="M12.5 24.5h7" stroke="var(--accent, #e5a952)" stroke-width="1.75" stroke-linecap="round"/>
</svg>`;

// Readable modern-Gothic (chiseled Blackletter-inspired) display wordmark for HARMONIA
export const HARMONIA_WORDMARK_SVG = `<svg class="brand-wordmark" viewBox="0 0 218 28" aria-label="HARMONIA" role="img">
  <g fill="currentColor">
    <!-- H -->
    <path d="M3 4l4-2.5 3 2.5v9h10V4l4-2.5 3 2.5v20l-4 2.5-3-2.5v-8.5H10V24l-4 2.5-3-2.5V4zm2-1.2v22.4M25 2.8v22.4"/>
    <!-- A -->
    <path d="M44 2l3.8 1.8L57 24.5l-3.6 2-2.6-6.2H39.4l-2.6 6.2-3.4-2L44 2zm1.1 6.4L41 17.5h8.2L45.1 8.4z"/>
    <!-- R -->
    <path d="M63 4l4-2.5h10.5c4.5 0 7.5 2.6 7.5 6.8 0 3.3-1.8 5.6-4.8 6.4l5.4 9.8-4 2-5.1-10.8H69.5V24l-3.5 2.5L63 24V4zm6.5 1.2v8.2h6.8c2.4 0 3.8-1.4 3.8-4.1s-1.4-4.1-3.8-4.1h-6.8z"/>
    <!-- M -->
    <path d="M92 4l3.5-2.5 3 2.5 7.5 11.2L113.5 4l3-2.5 3.5 2.5v20l-3.5 2.5-3-2.5V10.6L106 21.8l-7.5-11.2V24l-3 2.5L92 24V4z"/>
    <!-- O -->
    <path d="M138.5 1.8c7.2 0 12 4.9 12 12.2s-4.8 12.2-12 12.2-12-4.9-12-12.2 4.8-12.2 12-12.2zm0 3.4c-3.9 0-6.2 3.3-6.2 8.8s2.3 8.8 6.2 8.8 6.2-3.3 6.2-8.8-2.3-8.8-6.2-8.8z"/>
    <!-- N -->
    <path d="M157 4l3.5-2.5 3 2.5 10.8 13.6V4l3.2-2.5 3.3 2.5v20l-3.3 2.5-3.2-2.5-10.8-13.6V24l-3 2.5L157 24V4z"/>
    <!-- I -->
    <path d="M188 4l3.5-2.5 3.5 2.5v20l-3.5 2.5-3.5-2.5V4z"/>
    <!-- A -->
    <path d="M206.5 2l3.8 1.8 7.7 20.7-3.6 2-2.3-6.2h-10.8l-2.3 6.2-3.4-2L206.5 2zm.9 6.4-3.7 9.1h7.6l-3.9-9.1z"/>
  </g>
</svg>`;

export const ICONS = {
  // Transport
  play: `<path ${F} d="M7.5 5.4a.9.9 0 0 1 1.35-.78l10.6 6.6a.9.9 0 0 1 0 1.56l-10.6 6.6A.9.9 0 0 1 7.5 18.6V5.4Z"/>`,
  pause: `<rect ${F} x="6.5" y="5" width="4" height="14" rx="1.2"/><rect ${F} x="13.5" y="5" width="4" height="14" rx="1.2"/>`,
  stop: `<rect ${F} x="6" y="6" width="12" height="12" rx="2"/>`,
  record: `<circle ${A} cx="12" cy="12" r="8"/><circle ${F} cx="12" cy="12" r="4.6"/>`,
  loop: `<path ${S} d="M17 4l3 3-3 3"/><path ${S} d="M4 11V9.5A2.5 2.5 0 0 1 6.5 7H20"/><path ${S} d="M7 20l-3-3 3-3"/><path ${S} d="M20 13v1.5a2.5 2.5 0 0 1-2.5 2.5H4"/>`,
  undo: `<path ${S} d="M9 6 4 11l5 5"/><path ${S} d="M4.5 11h9a5.5 5.5 0 0 1 5.5 5.5V18"/>`,
  redo: `<path ${S} d="m15 6 5 5-5 5"/><path ${S} d="M19.5 11h-9A5.5 5.5 0 0 0 5 16.5V18"/>`,

  // File / IO
  save: `<path ${S} d="M5 4h11l3 3v12a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Z"/><path ${S} d="M8 4v5h7V4"/><path ${S} d="M8 20v-6h8v6"/>`,
  export: `<path ${S} d="M12 3v11"/><path ${S} d="m8 7 4-4 4 4"/><path ${S} d="M4 14v4.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V14"/>`,
  import: `<path ${S} d="M12 14V3"/><path ${S} d="m8 10 4 4 4-4"/><path ${S} d="M4 14v4.5A1.5 1.5 0 0 0 5.5 20h13a1.5 1.5 0 0 0 1.5-1.5V14"/>`,
  folder: `<path ${S} d="M3.5 6.5A1.5 1.5 0 0 1 5 5h4.2l2 2H19a1.5 1.5 0 0 1 1.5 1.5v9A1.5 1.5 0 0 1 19 19H5a1.5 1.5 0 0 1-1.5-1.5v-11Z"/>`,
  trash: `<path ${S} d="M4.5 7h15"/><path ${S} d="M9.5 7V4.8c0-.4.4-.8.8-.8h3.4c.4 0 .8.4.8.8V7"/><path ${S} d="M6.5 7l1 12a1.5 1.5 0 0 0 1.5 1.4h6a1.5 1.5 0 0 0 1.5-1.4l1-12"/><path ${S} d="M10 11v5.5M14 11v5.5"/>`,
  copy: `<rect ${S} x="8.5" y="4" width="11" height="12" rx="1.5"/><path ${S} d="M15.5 16v2.5A1.5 1.5 0 0 1 14 20H6a1.5 1.5 0 0 1-1.5-1.5V10A1.5 1.5 0 0 1 6 8.5h2.5"/>`,

  // Edit / View
  pencil: `<path ${S} d="M15.5 4.5 19.5 8.5 8.5 19.5 4 20l.5-4.5L15.5 4.5Z"/><path ${S} d="m13.5 6.5 4 4"/>`,
  plus: `<path ${S} d="M12 5v14M5 12h14"/>`,
  expand: `<path ${S} d="M4.5 9.5V4.5h5M14.5 4.5h5v5M19.5 14.5v5h-5M9.5 19.5h-5v-5"/>`,
  collapse: `<path ${S} d="M9.5 4.5v5h-5M19.5 9.5h-5v-5M14.5 19.5v-5h5M4.5 14.5h5v5"/>`,
  close: `<path ${S} d="M6 6l12 12M18 6 6 18"/>`,
  settings: `<circle ${S} cx="12" cy="12" r="3"/><path ${S} d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 0 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 0 1-4 0v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 0 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 0 1 0-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 0 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 0 1 4 0v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 0 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 0 1 0 4h-.2a1.6 1.6 0 0 0-1.4 1Z"/>`,
  help: `<circle ${S} cx="12" cy="12" r="9"/><path ${S} d="M9.5 9.2a2.6 2.6 0 1 1 4.1 2.2c-.8.5-1.6 1-1.6 2.1"/><circle ${F} cx="12" cy="16.8" r="1"/>`,
  ghost: `<path ${S} d="M5.5 20V10.5a6.5 6.5 0 0 1 13 0V20l-2.2-1.7-2.1 1.7L12 18.3 9.8 20l-2.1-1.7L5.5 20Z"/><circle ${F} cx="9.8" cy="10.8" r="1"/><circle ${F} cx="14.2" cy="10.8" r="1"/>`,
  magnet: `<path ${S} d="M6 4v7a6 6 0 0 0 12 0V4"/><path ${S} d="M6 4h3.5v7a2.5 2.5 0 0 0 5 0V4H18"/><path ${S} d="M6 7.5h3.5M14.5 7.5H18"/>`,
  grid: `<rect ${S} x="4" y="4" width="16" height="16" rx="2"/><path ${S} d="M4 9.5h16M4 14.5h16M9.5 4v16M14.5 4v16"/>`,

  // Audio / Studio
  mixer: `<path ${S} d="M6 4v16M12 4v16M18 4v16"/><rect ${F} x="4" y="7" width="4" height="3.2" rx="1"/><rect ${F} x="10" y="13.5" width="4" height="3.2" rx="1"/><rect ${F} x="16" y="8.5" width="4" height="3.2" rx="1"/>`,
  eq: `<path ${S} d="M3 16c2.5 0 3.5-8 6-8s3.5 9 6 9 3.5-5 6-5"/><circle ${F} cx="9" cy="8" r="1.5"/><circle ${F} cx="15" cy="17" r="1.5"/>`,
  comp: `<path ${S} d="M4 19L12 11l8-4"/><path ${S} d="M4 19h16" opacity=".45"/><circle ${F} cx="12" cy="11" r="1.8"/>`,
  reverb: `<path ${S} d="M4 19V9.5L12 4.5l8 5V19"/><path ${S} d="M8.5 19v-5.5L12 11.2l3.5 2.3V19"/><path ${S} d="M2.5 19.5h19"/>`,
  send: `<path ${S} d="M4 12h11"/><path ${S} d="m12 7 6 5-6 5"/>`,
  pan: `<circle ${S} cx="12" cy="12" r="8"/><path ${S} d="M12 12 8.5 8.5"/><circle ${F} cx="12" cy="12" r="1.5"/>`,
  tap: `<circle ${S} cx="12" cy="12" r="3"/><path ${S} d="M12 5v2M12 17v2M5 12h2M17 12h2"/><path ${S} d="M7.2 7.2l1.4 1.4M15.4 15.4l1.4 1.4M16.8 7.2l-1.4 1.4M8.6 15.4l-1.4 1.4"/>`,
  mic: `<rect ${S} x="9" y="3.5" width="6" height="10.5" rx="3"/><path ${S} d="M5.5 11.5a6.5 6.5 0 0 0 13 0"/><path ${S} d="M12 18v3M8.5 21h7"/>`,
  ear: `<path ${S} d="M7.5 10a4.5 4.5 0 1 1 8.1 2.7c-1.2 1.5-2.1 2.2-2.1 3.8a2.5 2.5 0 0 1-5 0"/>`,
  keyboard: `<rect ${S} x="3" y="6" width="18" height="12" rx="1.8"/><path ${S} d="M7.5 6v7M12 6v7M16.5 6v7"/><rect ${F} x="6.5" y="6" width="2" height="5" rx=".5"/><rect ${F} x="11" y="6" width="2" height="5" rx=".5"/><rect ${F} x="15.5" y="6" width="2" height="5" rx=".5"/>`,
  music: `<path ${S} d="M9 17.5V6l10-2v11.5"/><circle ${S} cx="6.8" cy="17.5" r="2.2"/><circle ${S} cx="16.8" cy="15.5" r="2.2"/>`,
  drum: `<ellipse ${S} cx="12" cy="8.5" rx="7.5" ry="2.8"/><path ${S} d="M4.5 8.5v7c0 1.6 3.4 2.8 7.5 2.8s7.5-1.2 7.5-2.8v-7"/><path ${S} d="M7.5 18l-1.5 3M16.5 18l1.5 3"/>`,
  metronome: `<path ${S} d="M7.5 20h9L14.2 5h-4.4L7.5 20Z"/><path ${S} d="M12 17.5 16.5 7"/><circle ${F} cx="15.5" cy="9.2" r="1.5"/>`,
  scissors: `<circle ${S} cx="6.5" cy="7" r="2.3"/><circle ${S} cx="6.5" cy="17" r="2.3"/><path ${S} d="M8.5 8.5 19.5 17.5M8.5 15.5 19.5 6.5"/>`,
  slice: `<circle ${S} cx="7" cy="17" r="2.3"/><circle ${S} cx="17" cy="17" r="2.3"/><path ${S} d="M8.6 15.2 18 4.5M15.4 15.2 6 4.5"/>`,

  // Actions
  spark: `<path ${S} d="m12 3 2 6 6 2-6 2-2 6-2-6-6-2 6-2 2-6Z"/><path ${S} d="M18.5 3.5v3M17 5h3"/>`,
  workshop: `<rect ${S} x="3.5" y="4.5" width="7" height="6" rx="1.2"/><rect ${S} x="13.5" y="13.5" width="7" height="6" rx="1.2"/><path ${S} d="M10.5 7.5h3a2 2 0 0 1 2 2v4"/><circle ${F} cx="7" cy="7.5" r="1"/><circle ${F} cx="17" cy="16.5" r="1"/>`,
  lock: `<rect ${S} x="5" y="10.5" width="14" height="9.5" rx="1.8"/><path ${S} d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/><circle ${F} cx="12" cy="15" r="1.2"/>`,
  unlock: `<rect ${S} x="5" y="10.5" width="14" height="9.5" rx="1.8"/><path ${S} d="M8 10.5V7.5a4 4 0 0 1 7.3-2.2"/><circle ${F} cx="12" cy="15" r="1.2"/>`,
  mute: `<path ${S} d="M4.5 9.5h3.2L12 5.5v13l-4.3-4H4.5Z"/><path ${S} d="m16 9.5 4.5 5M20.5 9.5 16 14.5"/>`,
  solo: `<path ${S} d="M4.5 13a7.5 7.5 0 0 1 15 0v4a2.2 2.2 0 0 1-2.2 2.2H16v-6h3.5"/><path ${S} d="M4.5 13v4a2.2 2.2 0 0 0 2.2 2.2H8v-6H4.5"/>`,
  devices: `<rect ${S} x="3" y="5" width="12" height="8.5" rx="1.5"/><path ${S} d="M6.5 17h5M9 13.5V17"/><rect ${S} x="17" y="9" width="4" height="10" rx="1"/>`,
  layers: `<path ${S} d="m12 4 8.5 4.5L12 13 3.5 8.5 12 4Z"/><path ${S} d="m3.5 12.5 8.5 4.5 8.5-4.5"/><path ${S} d="m3.5 16.5 8.5 4.5 8.5-4.5"/>`,
  zen: `<circle ${S} cx="12" cy="12" r="8"/><circle ${S} cx="12" cy="12" r="3"/><path ${S} d="M12 4v2.5M12 17.5V20M4 12h2.5M17.5 12H20"/>`,
  longer: `<path ${S} d="M4 12h11"/><path ${S} d="m12 8 4 4-4 4"/><path ${S} d="M20 7v10"/>`,
  shorter: `<path ${S} d="M18 12H7"/><path ${S} d="m10 8-4 4 4 4"/><path ${S} d="M4 7v10"/>`,
  up: `<path ${S} d="M12 19V5"/><path ${S} d="m7 10 5-5 5 5"/>`,
  down: `<path ${S} d="M12 5v14"/><path ${S} d="m7 14 5 5 5-5"/>`,
  louder: `<path ${S} d="M4.5 9.5h3.2L12 5.5v13l-4.3-4H4.5Z"/><path ${S} d="M15.5 9.5a3.8 3.8 0 0 1 0 5M18 7a7.2 7.2 0 0 1 0 10"/>`,
  quieter: `<path ${S} d="M4.5 9.5h3.2L12 5.5v13l-4.3-4H4.5Z"/><path ${S} d="M15.5 9.5a3.8 3.8 0 0 1 0 5"/>`,
  pedal: `<rect ${S} x="5" y="3.5" width="14" height="17" rx="2"/><circle ${F} cx="9" cy="8.5" r="1.4"/><circle ${F} cx="15" cy="8.5" r="1.4"/><rect ${S} x="8" y="13.5" width="8" height="4" rx=".8"/>`,
  ruler: `<rect ${S} x="3" y="8.5" width="18" height="7" rx="1"/><path ${S} d="M7 8.5v3M10.5 8.5v4.2M14 8.5v3M17.5 8.5v4.2"/>`,
  check: `<path ${S} d="m5 12.5 4.5 4.5L19 7"/>`,
  keys: `<rect ${S} x="3" y="6" width="18" height="12" rx="1.8"/><path ${S} d="M7.5 6v7M12 6v7M16.5 6v7"/><rect ${F} x="6.5" y="6" width="2" height="5" rx=".5"/><rect ${F} x="11" y="6" width="2" height="5" rx=".5"/><rect ${F} x="15.5" y="6" width="2" height="5" rx=".5"/>`,
  pad: `<path ${S} d="M3 13c2.2-6 4.4 6 6.6 0s4.4 6 6.6 0 2.6-3.5 4.8 0"/><path ${S} d="M3 18.5h18" opacity=".45"/>`,
  bass: `<path ${S} d="M9 17.5V5.5l9-2v12"/><circle ${S} cx="6.8" cy="17.5" r="2.2"/><circle ${S} cx="15.8" cy="15.5" r="2.2"/>`,
  drums: `<ellipse ${S} cx="12" cy="8.5" rx="7.5" ry="2.8"/><path ${S} d="M4.5 8.5v7c0 1.6 3.4 2.8 7.5 2.8s7.5-1.2 7.5-2.8v-7"/><path ${S} d="M7.5 18l-1.5 3M16.5 18l1.5 3"/>`,
  vocal: `<rect ${S} x="9" y="3.5" width="6" height="10.5" rx="3"/><path ${S} d="M5.5 11.5a6.5 6.5 0 0 0 13 0"/><path ${S} d="M12 18v3"/>`,
  penHold: `<path ${S} d="M15.5 4.5 19.5 8.5 8.5 19.5 4 20l.5-4.5L15.5 4.5Z"/><circle ${F} cx="19" cy="18" r="1.5"/>`,
  headphone: `<path ${S} d="M4.5 13a7.5 7.5 0 0 1 15 0v4a2.2 2.2 0 0 1-2.2 2.2H16v-6h3.5"/><path ${S} d="M4.5 13v4a2.2 2.2 0 0 0 2.2 2.2H8v-6H4.5"/>`,
  tools: `<path ${S} d="m14.5 4.5 5 5-2.5 2.5-5-5 2.5-2.5Z"/><path ${S} d="m13 10-8.5 8.5-1.5-1.5L11.5 8.5"/>`,
  clock: `<circle ${S} cx="12" cy="12" r="8.5"/><path ${S} d="M12 7.5V12l3.2 2"/>`,
  arrow: `<path ${S} d="m9 6 6 6-6 6"/>`
};

export function makeIcon(fallback = {}) {
  const cache = new Map();
  return (name) => {
    if (ICONS[name]) return wrap(ICONS[name]);
    if (cache.has(name)) return cache.get(name);
    const path = fallback[name] || fallback.music || '';
    const svg = `<svg class="icon" viewBox="0 0 22 22" aria-hidden="true" focusable="false"><path d="${path}" ${S}/></svg>`;
    cache.set(name, svg);
    return svg;
  };
}
