// Enhances native inputs without duplicating parameter storage or existing change handlers.
export function parameterRatio(value, min, max, logarithmic = false) {
  if (max <= min) return 0;
  const v = Math.max(min, Math.min(max, value));
  return logarithmic && min > 0 ? Math.log(v / min) / Math.log(max / min) : (v - min) / (max - min);
}
export function parameterValue(ratio, min, max, logarithmic = false) {
  const t = Math.max(0, Math.min(1, ratio));
  return logarithmic && min > 0 ? min * (max / min) ** t : min + t * (max - min);
}
let _knobUid = 0;
export function enhanceParameters(root) {
  root.querySelectorAll('.comp-fields input[type="number"],.pedal-knobs input[type="number"],.adsr-knobs input[type="number"],.synth-params input[type="number"]').forEach(input => {
    if (input.dataset.rotary) return;
    const min = Number(input.min), max = Number(input.max); if (!(max > min)) return;
    input.dataset.rotary = 'true';
    const resetValues = { 'comp-threshold': -18, 'comp-ratio': 2.5, 'comp-attack': .008, 'comp-release': .18, 'comp-knee': 6, 'comp-makeup': 0, 'comp-mix': 1, 'reverb-seconds': 2.2, 'reverb-decay': 2.4, 'reverb-damping': .3, 'reverb-predelay': .012, 'reverb-width': 1, 'reverb-level': .8 };
    const original = input.dataset.reset !== undefined ? Number(input.dataset.reset) : input.dataset.mix === 'send' ? 0 : resetValues[input.id] ?? Number(input.value), logarithmic = min > 0 && max / min >= 100;
    const unit = input.dataset.unit || '';
    const label = input.getAttribute('aria-label') || input.parentElement.firstChild?.textContent?.trim() || input.id;
    const knob = document.createElement('div'); knob.className = 'knob parameter-knob'; knob.tabIndex = 0; knob.role = 'slider';
    knob.setAttribute('aria-label', label); knob.setAttribute('aria-valuemin', min); knob.setAttribute('aria-valuemax', max);
    const kid = `hk${++_knobUid}`;
    const inStomp = Boolean(input.closest('.stomp-box'));
    const isGoodizer = Boolean(input.closest('.soundgoodizer-dock'));
    if (isGoodizer) {
      knob.classList.add('goodizer-knob');
      knob.innerHTML = `<svg viewBox="0 0 80 80" aria-hidden="true">
        <defs>
          <radialGradient id="${kid}-glow" cx="50%" cy="50%" r="52%">
            <stop offset="55%" stop-color="rgba(255,198,64,0.42)"/>
            <stop offset="100%" stop-color="rgba(255,168,32,0)"/>
          </radialGradient>
          <radialGradient id="${kid}-cap" cx="35%" cy="28%" r="72%">
            <stop offset="0%" stop-color="#ffe799"/>
            <stop offset="32%" stop-color="#e5a632"/>
            <stop offset="76%" stop-color="#8f5a12"/>
            <stop offset="100%" stop-color="#3d2406"/>
          </radialGradient>
          <radialGradient id="${kid}-center" cx="38%" cy="32%" r="70%">
            <stop offset="0%" stop-color="#3a332b"/>
            <stop offset="65%" stop-color="#1d1914"/>
            <stop offset="100%" stop-color="#0d0b09"/>
          </radialGradient>
        </defs>
        <circle class="sg-halo" cx="40" cy="40" r="38" fill="url(#${kid}-glow)"/>
        <path class="knob-arc" d="M16.5 63.5 A33 33 0 1 1 63.5 63.5" fill="none" stroke="rgba(255,215,130,0.16)" stroke-width="4" stroke-linecap="round"/>
        <path class="knob-arc-fill" d="M16.5 63.5 A33 33 0 1 1 63.5 63.5" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100" fill="none" stroke="#ffcb52" stroke-width="4.4" stroke-linecap="round"/>
        <circle cx="40" cy="42" r="26.5" fill="rgba(0,0,0,0.68)"/>
        <circle cx="40" cy="40" r="26" fill="url(#${kid}-cap)" stroke="#ffe8a8" stroke-width="1"/>
        <circle cx="40" cy="40" r="20.5" fill="url(#${kid}-center)" stroke="rgba(255,214,120,0.45)" stroke-width="1.1"/>
        <g class="knob-rotor">
          <line class="knob-needle" x1="40" y1="36" x2="40" y2="21.5" stroke="#ffe494" stroke-width="3.2" stroke-linecap="round"/>
          <circle cx="40" cy="24" r="2.2" fill="#fff7d6"/>
        </g>
      </svg><output class="knob-value"></output>`;
    } else if (inStomp) {
      knob.classList.add('boss-knob');
      knob.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">
        <defs>
          <radialGradient id="${kid}-cap" cx="34%" cy="28%" r="72%">
            <stop offset="0%" stop-color="#eef2f8"/>
            <stop offset="36%" stop-color="#bfc7d4"/>
            <stop offset="78%" stop-color="#7c8594"/>
            <stop offset="100%" stop-color="#4e5563"/>
          </radialGradient>
          <radialGradient id="${kid}-skirt" cx="35%" cy="30%" r="72%">
            <stop offset="0%" stop-color="#3a404c"/>
            <stop offset="60%" stop-color="#191c22"/>
            <stop offset="100%" stop-color="#0b0d11"/>
          </radialGradient>
        </defs>
        <g class="knob-ticks" stroke="rgba(255,255,255,0.28)" stroke-width="1.2" stroke-linecap="round">
          <line x1="24" y1="2.8" x2="24" y2="5.6" transform="rotate(-135 24 24)"/>
          <line x1="24" y1="3.1" x2="24" y2="5.1" transform="rotate(-90 24 24)"/>
          <line x1="24" y1="3.1" x2="24" y2="5.1" transform="rotate(-45 24 24)"/>
          <line x1="24" y1="2.4" x2="24" y2="5.8" transform="rotate(0 24 24)" stroke="rgba(255,255,255,0.58)"/>
          <line x1="24" y1="3.1" x2="24" y2="5.1" transform="rotate(45 24 24)"/>
          <line x1="24" y1="3.1" x2="24" y2="5.1" transform="rotate(90 24 24)"/>
          <line x1="24" y1="2.8" x2="24" y2="5.6" transform="rotate(135 24 24)"/>
        </g>
        <path class="knob-arc" d="M10.5 37.5 A19 19 0 1 1 37.5 37.5"/>
        <path class="knob-arc-fill" d="M10.5 37.5 A19 19 0 1 1 37.5 37.5" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/>
        <circle class="knob-shadow" cx="24" cy="25.8" r="15.2" fill="rgba(0,0,0,0.72)"/>
        <circle class="knob-skirt" cx="24" cy="24" r="14.6" fill="url(#${kid}-skirt)" stroke="rgba(255,255,255,0.18)" stroke-width="0.8"/>
        <g class="knob-rotor">
          <g class="boss-flutes" stroke="#080a0d" stroke-width="2" stroke-linecap="round">
            <line x1="24" y1="10" x2="24" y2="12.5" transform="rotate(0 24 24)"/>
            <line x1="24" y1="10" x2="24" y2="12.5" transform="rotate(45 24 24)"/>
            <line x1="24" y1="10" x2="24" y2="12.5" transform="rotate(90 24 24)"/>
            <line x1="24" y1="10" x2="24" y2="12.5" transform="rotate(135 24 24)"/>
            <line x1="24" y1="10" x2="24" y2="12.5" transform="rotate(180 24 24)"/>
            <line x1="24" y1="10" x2="24" y2="12.5" transform="rotate(225 24 24)"/>
            <line x1="24" y1="10" x2="24" y2="12.5" transform="rotate(270 24 24)"/>
            <line x1="24" y1="10" x2="24" y2="12.5" transform="rotate(315 24 24)"/>
          </g>
          <circle class="boss-cap" cx="24" cy="24" r="10.4" fill="url(#${kid}-cap)" stroke="#171b22" stroke-width="0.9"/>
          <circle cx="24" cy="24" r="8.8" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="0.6"/>
          <line class="boss-pointer" x1="24" y1="22.5" x2="24" y2="11.2" stroke="#101318" stroke-width="2.5" stroke-linecap="round"/>
          <line class="boss-pointer-tip" x1="24" y1="14.2" x2="24" y2="9.8" stroke="#ffffff" stroke-width="1.6" stroke-linecap="round"/>
        </g>
      </svg><output class="knob-value"></output>`;
    } else {
      knob.innerHTML = `<svg viewBox="0 0 48 48" aria-hidden="true">
        <defs>
          <radialGradient id="${kid}-cap" cx="34%" cy="28%" r="74%">
            <stop offset="0%" stop-color="#646c7b"/>
            <stop offset="46%" stop-color="#282d36"/>
            <stop offset="100%" stop-color="#111318"/>
          </radialGradient>
          <linearGradient id="${kid}-ring" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="rgba(255,255,255,0.34)"/>
            <stop offset="100%" stop-color="rgba(0,0,0,0.7)"/>
          </linearGradient>
        </defs>
        <g class="knob-ticks" stroke="rgba(255,255,255,0.22)" stroke-width="1.15" stroke-linecap="round">
          <line x1="24" y1="3.4" x2="24" y2="5.8" transform="rotate(-135 24 24)"/>
          <line x1="24" y1="3.4" x2="24" y2="5.2" transform="rotate(-108 24 24)"/>
          <line x1="24" y1="3.4" x2="24" y2="5.2" transform="rotate(-81 24 24)"/>
          <line x1="24" y1="3.4" x2="24" y2="5.2" transform="rotate(-54 24 24)"/>
          <line x1="24" y1="3.4" x2="24" y2="5.2" transform="rotate(-27 24 24)"/>
          <line x1="24" y1="3.0" x2="24" y2="6.0" transform="rotate(0 24 24)" stroke="rgba(255,255,255,0.46)"/>
          <line x1="24" y1="3.4" x2="24" y2="5.2" transform="rotate(27 24 24)"/>
          <line x1="24" y1="3.4" x2="24" y2="5.2" transform="rotate(54 24 24)"/>
          <line x1="24" y1="3.4" x2="24" y2="5.2" transform="rotate(81 24 24)"/>
          <line x1="24" y1="3.4" x2="24" y2="5.2" transform="rotate(108 24 24)"/>
          <line x1="24" y1="3.4" x2="24" y2="5.8" transform="rotate(135 24 24)"/>
        </g>
        <path class="knob-arc" d="M10.5 37.5 A19 19 0 1 1 37.5 37.5"/>
        <path class="knob-arc-fill" d="M10.5 37.5 A19 19 0 1 1 37.5 37.5" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/>
        <circle class="knob-shadow" cx="24" cy="25.6" r="14.5" fill="rgba(0,0,0,0.62)"/>
        <circle class="knob-skirt" cx="24" cy="24" r="14" fill="#16191f" stroke="url(#${kid}-ring)" stroke-width="1"/>
        <circle class="knob-face" cx="24" cy="24" r="11.2" fill="url(#${kid}-cap)"/>
        <circle class="knob-top-ring" cx="24" cy="24" r="11.2" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="0.7"/>
        <line class="knob-needle" x1="24" y1="21.5" x2="24" y2="12.2"/>
      </svg><output class="knob-value"></output>`;
    }
    const holder = document.createElement('span'); holder.className = 'parameter-control'; input.before(holder); holder.append(knob, input);
    if (input.type === 'range') { input.type = 'number'; input.classList.add('rotary-value'); }
    const center = isGoodizer ? 40 : 24;
    const sync = () => {
      const value = Number(input.value);
      const ratio = parameterRatio(value, min, max, logarithmic);
      const text = isGoodizer ? `${Math.round(ratio * 100)}%` : Number(value.toPrecision(4)).toString() + unit;
      knob.dataset.value = value; knob.setAttribute('aria-valuenow', value); knob.setAttribute('aria-valuetext', text);
      const rotor = knob.querySelector('.knob-rotor') || knob.querySelector('.knob-needle');
      if (rotor) rotor.setAttribute('transform', `rotate(${-135 + ratio * 270} ${center} ${center})`);
      const fill = knob.querySelector('.knob-arc-fill');
      if (fill) fill.setAttribute('stroke-dashoffset', (100 - ratio * 100).toFixed(2));
      const halo = knob.querySelector('.sg-halo');
      if (halo) halo.setAttribute('opacity', (0.2 + ratio * 0.85).toFixed(2));
      knob.querySelector('output').textContent = text;
    };
    const apply = value => { const step = Number(input.step) || .01; input.value = Math.max(min, Math.min(max, Math.round(value / step) * step)).toFixed(6).replace(/\.?0+$/, ''); if (input.value === '') input.value = '0'; input.dispatchEvent(new Event('input', { bubbles: true })); sync(); };
    const begin = () => input.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    const commit = () => input.dispatchEvent(new Event('change', { bubbles: true }));
    knob.addEventListener('pointerdown', e => {
      if (e.button !== 0) return; e.preventDefault(); e.stopPropagation(); knob.focus(); begin(); knob.setPointerCapture(e.pointerId);
      knob.classList.add('is-dragging');
      let lastY = e.clientY, ratio = parameterRatio(Number(input.value), min, max, logarithmic);
      const move = event => { ratio = Math.max(0, Math.min(1, ratio + (lastY - event.clientY) / (event.shiftKey ? 1000 : 220))); lastY = event.clientY; apply(parameterValue(ratio, min, max, logarithmic)); };
      const end = () => { knob.classList.remove('is-dragging'); knob.removeEventListener('pointermove', move); knob.removeEventListener('pointerup', end); knob.removeEventListener('pointercancel', end); commit(); };
      knob.addEventListener('pointermove', move); knob.addEventListener('pointerup', end); knob.addEventListener('pointercancel', end);
    });
    knob.addEventListener('dblclick', () => { begin(); apply(original); commit(); });
    knob.addEventListener('wheel', e => {
      e.preventDefault(); e.stopPropagation(); begin();
      const step = Number(input.step) || .01;
      const mult = e.shiftKey ? 1 : 4;
      const delta = (e.deltaY < 0 ? 1 : -1) * step * mult;
      apply(Number(input.value) + delta); commit();
    }, { passive: false });
    knob.addEventListener('keydown', e => {
      if (!['Home', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation(); begin();
      const direction = ['ArrowUp', 'ArrowRight'].includes(e.key) ? 1 : -1;
      apply(e.key === 'Home' ? original : Number(input.value) + direction * (Number(input.step) || .01) * (e.shiftKey ? 1 : 5)); commit();
    });
    input.addEventListener('input', sync); input.addEventListener('change', sync); sync();
  });
}
