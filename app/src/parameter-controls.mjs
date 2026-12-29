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
  root.querySelectorAll('.comp-fields input[type="number"],.pedal-knobs input[type="number"],.adsr-knobs input[type="number"],.synth-params input[type="number"],.pf-knobs-row input[type="number"]').forEach(input => {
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
      knob.innerHTML = `<svg viewBox="0 0 96 96" aria-hidden="true">
        <defs>
          <radialGradient id="${kid}-glow" cx="50%" cy="50%" r="52%">
            <stop offset="48%" stop-color="rgba(255,200,66,0.48)"/>
            <stop offset="100%" stop-color="rgba(255,168,32,0)"/>
          </radialGradient>
          <radialGradient id="${kid}-cap" cx="32%" cy="26%" r="76%">
            <stop offset="0%" stop-color="#fff0b5"/>
            <stop offset="28%" stop-color="#eab03d"/>
            <stop offset="72%" stop-color="#9c6315"/>
            <stop offset="100%" stop-color="#422706"/>
          </radialGradient>
          <radialGradient id="${kid}-center" cx="36%" cy="30%" r="72%">
            <stop offset="0%" stop-color="#4a4136"/>
            <stop offset="56%" stop-color="#221d17"/>
            <stop offset="100%" stop-color="#0d0b09"/>
          </radialGradient>
          <linearGradient id="${kid}-bevel" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="rgba(255,244,200,0.85)"/>
            <stop offset="50%" stop-color="rgba(180,120,30,0.2)"/>
            <stop offset="100%" stop-color="rgba(0,0,0,0.85)"/>
          </linearGradient>
        </defs>
        <circle class="sg-halo" cx="48" cy="48" r="46" fill="url(#${kid}-glow)"/>
        <g class="knob-ticks" stroke="rgba(255,222,145,0.34)" stroke-width="1.4" stroke-linecap="round">
          <line x1="48" y1="4.5" x2="48" y2="8.5" transform="rotate(-135 48 48)"/>
          <line x1="48" y1="5" x2="48" y2="8" transform="rotate(-108 48 48)"/>
          <line x1="48" y1="5" x2="48" y2="8" transform="rotate(-81 48 48)"/>
          <line x1="48" y1="5" x2="48" y2="8" transform="rotate(-54 48 48)"/>
          <line x1="48" y1="5" x2="48" y2="8" transform="rotate(-27 48 48)"/>
          <line x1="48" y1="3.8" x2="48" y2="9" transform="rotate(0 48 48)" stroke="rgba(255,232,165,0.75)"/>
          <line x1="48" y1="5" x2="48" y2="8" transform="rotate(27 48 48)"/>
          <line x1="48" y1="5" x2="48" y2="8" transform="rotate(54 48 48)"/>
          <line x1="48" y1="5" x2="48" y2="8" transform="rotate(81 48 48)"/>
          <line x1="48" y1="5" x2="48" y2="8" transform="rotate(108 48 48)"/>
          <line x1="48" y1="4.5" x2="48" y2="8.5" transform="rotate(135 48 48)"/>
        </g>
        <path class="knob-arc" d="M21 75 A38 38 0 1 1 75 75" fill="none" stroke="rgba(255,215,130,0.16)" stroke-width="4.5" stroke-linecap="round"/>
        <path class="knob-arc-fill" d="M21 75 A38 38 0 1 1 75 75" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100" fill="none" stroke="#ffcf59" stroke-width="4.8" stroke-linecap="round"/>
        <circle cx="48" cy="51.5" r="31.5" fill="rgba(0,0,0,0.74)"/>
        <circle cx="48" cy="48" r="31" fill="url(#${kid}-cap)" stroke="url(#${kid}-bevel)" stroke-width="1.4"/>
        <circle cx="48" cy="48" r="24.5" fill="url(#${kid}-center)" stroke="rgba(255,222,135,0.52)" stroke-width="1.2"/>
        <circle cx="48" cy="48" r="20.5" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="0.9"/>
        <g class="knob-rotor">
          <line class="knob-needle" x1="48" y1="43" x2="48" y2="25.5" stroke="#ffdf85" stroke-width="3.8" stroke-linecap="round"/>
          <circle cx="48" cy="28" r="2.6" fill="#fff9e2"/>
        </g>
      </svg><output class="knob-value"></output>`;
    } else if (inStomp) {
      knob.classList.add('boss-knob');
      knob.innerHTML = `<svg viewBox="0 0 64 64" aria-hidden="true">
        <defs>
          <radialGradient id="${kid}-cap" cx="32%" cy="26%" r="76%">
            <stop offset="0%" stop-color="#f7fafe"/>
            <stop offset="28%" stop-color="#d5dde8"/>
            <stop offset="68%" stop-color="#8b95a6"/>
            <stop offset="100%" stop-color="#4e5665"/>
          </radialGradient>
          <radialGradient id="${kid}-skirt" cx="34%" cy="26%" r="74%">
            <stop offset="0%" stop-color="#48505f"/>
            <stop offset="48%" stop-color="#1e222b"/>
            <stop offset="86%" stop-color="#0f1217"/>
            <stop offset="100%" stop-color="#07090c"/>
          </radialGradient>
          <linearGradient id="${kid}-rim" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="rgba(255,255,255,0.44)"/>
            <stop offset="50%" stop-color="rgba(255,255,255,0.08)"/>
            <stop offset="100%" stop-color="rgba(0,0,0,0.85)"/>
          </linearGradient>
        </defs>
        <g class="knob-ticks" stroke="rgba(230,238,250,0.34)" stroke-width="1.35" stroke-linecap="round">
          <line x1="32" y1="2.8" x2="32" y2="6.6" transform="rotate(-135 32 32)"/>
          <line x1="32" y1="3.4" x2="32" y2="6.0" transform="rotate(-108 32 32)"/>
          <line x1="32" y1="3.4" x2="32" y2="6.0" transform="rotate(-81 32 32)"/>
          <line x1="32" y1="3.4" x2="32" y2="6.0" transform="rotate(-54 32 32)"/>
          <line x1="32" y1="3.4" x2="32" y2="6.0" transform="rotate(-27 32 32)"/>
          <line x1="32" y1="2.2" x2="32" y2="7.0" transform="rotate(0 32 32)" stroke="rgba(255,255,255,0.72)" stroke-width="1.6"/>
          <line x1="32" y1="3.4" x2="32" y2="6.0" transform="rotate(27 32 32)"/>
          <line x1="32" y1="3.4" x2="32" y2="6.0" transform="rotate(54 32 32)"/>
          <line x1="32" y1="3.4" x2="32" y2="6.0" transform="rotate(81 32 32)"/>
          <line x1="32" y1="3.4" x2="32" y2="6.0" transform="rotate(108 32 32)"/>
          <line x1="32" y1="2.8" x2="32" y2="6.6" transform="rotate(135 32 32)"/>
        </g>
        <path class="knob-arc" d="M14.3 49.7 A25 25 0 1 1 49.7 49.7"/>
        <path class="knob-arc-fill" d="M14.3 49.7 A25 25 0 1 1 49.7 49.7" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/>
        <ellipse class="knob-shadow" cx="32" cy="36.2" rx="22.2" ry="21.4" fill="rgba(0,0,0,0.8)"/>
        <circle class="knob-skirt" cx="32" cy="32" r="21.2" fill="url(#${kid}-skirt)" stroke="url(#${kid}-rim)" stroke-width="1.15"/>
        <g class="knob-rotor">
          <g class="boss-flutes" stroke="#07090d" stroke-width="2.6" stroke-linecap="round">
            <line x1="32" y1="12.2" x2="32" y2="16.2" transform="rotate(0 32 32)"/>
            <line x1="32" y1="12.2" x2="32" y2="16.2" transform="rotate(30 32 32)"/>
            <line x1="32" y1="12.2" x2="32" y2="16.2" transform="rotate(60 32 32)"/>
            <line x1="32" y1="12.2" x2="32" y2="16.2" transform="rotate(90 32 32)"/>
            <line x1="32" y1="12.2" x2="32" y2="16.2" transform="rotate(120 32 32)"/>
            <line x1="32" y1="12.2" x2="32" y2="16.2" transform="rotate(150 32 32)"/>
            <line x1="32" y1="12.2" x2="32" y2="16.2" transform="rotate(180 32 32)"/>
            <line x1="32" y1="12.2" x2="32" y2="16.2" transform="rotate(210 32 32)"/>
            <line x1="32" y1="12.2" x2="32" y2="16.2" transform="rotate(240 32 32)"/>
            <line x1="32" y1="12.2" x2="32" y2="16.2" transform="rotate(270 32 32)"/>
            <line x1="32" y1="12.2" x2="32" y2="16.2" transform="rotate(300 32 32)"/>
            <line x1="32" y1="12.2" x2="32" y2="16.2" transform="rotate(330 32 32)"/>
          </g>
          <circle class="boss-cap" cx="32" cy="32" r="14.8" fill="url(#${kid}-cap)" stroke="#13171f" stroke-width="1.2"/>
          <circle cx="32" cy="32" r="12.6" fill="none" stroke="rgba(255,255,255,0.52)" stroke-width="0.75"/>
          <circle cx="32" cy="32" r="8.8" fill="none" stroke="rgba(20,24,32,0.16)" stroke-width="0.6"/>
          <line class="boss-pointer" x1="32" y1="30" x2="32" y2="14.6" stroke="#11151d" stroke-width="3.6" stroke-linecap="round"/>
          <line class="boss-pointer-tip" x1="32" y1="19.2" x2="32" y2="11.6" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round"/>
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
    const center = isGoodizer ? 48 : inStomp ? 32 : 24;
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
