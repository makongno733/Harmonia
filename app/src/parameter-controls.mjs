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
    knob.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><path class="knob-arc" d="M12 36 A17 17 0 1 1 36 36"/><path class="knob-arc-fill" d="M12 36 A17 17 0 1 1 36 36" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/><circle class="knob-face" cx="24" cy="24" r="13.5"/><line class="knob-needle" x1="24" y1="24" x2="24" y2="12.5"/></svg><output class="knob-value"></output>';
    const holder = document.createElement('span'); holder.className = 'parameter-control'; input.before(holder); holder.append(knob, input);
    if (input.type === 'range') { input.type = 'number'; input.classList.add('rotary-value'); }
    const sync = () => {
      const value = Number(input.value), text = Number(value.toPrecision(4)).toString();
      const ratio = parameterRatio(value, min, max, logarithmic);
      knob.dataset.value = value; knob.setAttribute('aria-valuenow', value); knob.setAttribute('aria-valuetext', text);
      knob.querySelector('line').setAttribute('transform', `rotate(${-135 + ratio * 270} 24 24)`);
      const fill = knob.querySelector('.knob-arc-fill');
      if (fill) fill.setAttribute('stroke-dashoffset', (100 - ratio * 100).toFixed(2));
      knob.querySelector('output').textContent = text + unit;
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
    knob.addEventListener('keydown', e => {
      if (!['Home', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
      e.preventDefault(); e.stopPropagation(); begin();
      const direction = ['ArrowUp', 'ArrowRight'].includes(e.key) ? 1 : -1;
      apply(e.key === 'Home' ? original : Number(input.value) + direction * (Number(input.step) || .01) * (e.shiftKey ? 1 : 5)); commit();
    });
    input.addEventListener('input', sync); input.addEventListener('change', sync); sync();
  });
}
