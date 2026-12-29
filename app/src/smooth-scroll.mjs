// HARMONIA Smooth Scroll & Custom Overlay Scrollbar Engine
// Inspired by FL Studio Smooth Scrolling: damped exponential wheel tracking,
// immediate cancellation on direct manipulation (drag/keys/programmatic),
// trackpad & deltaMode normalization, and prefers-reduced-motion respect.

const STORAGE_KEY = 'harmonia.smoothScroll';
const DEFAULT_LAMBDA = 14.5; // ~320-480ms settle time, silky yet responsive
const SETTLE_EPS = 0.35;     // px threshold to snap & stop rAF
const WHEEL_GAIN = 1.0;

/**
 * Pure frame-rate-independent exponential damping step.
 * Exported for deterministic unit testing.
 */
export function stepDamped(current, target, dtMs, lambda = DEFAULT_LAMBDA) {
  const diff = target - current;
  if (Math.abs(diff) <= SETTLE_EPS) return { value: target, done: true };
  const dt = Math.max(0.001, Math.min(0.08, dtMs / 1000));
  const factor = 1 - Math.exp(-lambda * dt);
  const next = current + diff * factor;
  if (Math.abs(target - next) <= SETTLE_EPS) return { value: target, done: true };
  return { value: next, done: false };
}

/**
 * Normalize WheelEvent delta across pixel / line / page modes and Shift+wheel horizontal swap.
 */
export function normalizeWheelDelta(event, container) {
  const lineH = 22;
  const pageH = container?.clientHeight || 600;
  const pageW = container?.clientWidth || 800;
  const scaleY = event.deltaMode === 1 ? lineH : event.deltaMode === 2 ? pageH * 0.85 : 1;
  const scaleX = event.deltaMode === 1 ? lineH : event.deltaMode === 2 ? pageW * 0.85 : 1;
  let dx = (event.deltaX || 0) * scaleX * WHEEL_GAIN;
  let dy = (event.deltaY || 0) * scaleY * WHEEL_GAIN;
  if (event.shiftKey && Math.abs(dx) < 0.5 && Math.abs(dy) > 0) {
    dx = dy;
    dy = 0;
  }
  return { dx, dy };
}

export function prefersReducedMotion() {
  if (typeof window === 'undefined' || !window.matchMedia) return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function loadSmoothScrollSetting() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw === null) return true;
    return raw !== '0' && raw !== 'false';
  } catch {
    return true;
  }
}

export function saveSmoothScrollSetting(enabled) {
  try {
    localStorage.setItem(STORAGE_KEY, enabled ? '1' : '0');
  } catch {}
}

function canScrollAxis(el, axis, delta) {
  if (!el || el === document.documentElement || el === document.body) return false;
  const style = getComputedStyle(el);
  const overflow = axis === 'x' ? style.overflowX : style.overflowY;
  if (overflow !== 'auto' && overflow !== 'scroll' && overflow !== 'overlay') return false;
  const max = axis === 'x' ? el.scrollWidth - el.clientWidth : el.scrollHeight - el.clientHeight;
  if (max <= 1) return false;
  if (delta === 0) return true;
  const pos = axis === 'x' ? el.scrollLeft : el.scrollTop;
  if (delta < 0) return pos > 0.5;
  return pos < max - 0.5;
}

function findScrollableAncestor(target, dx, dy) {
  let node = target instanceof Element ? target : target?.parentElement;
  const wantX = Math.abs(dx) >= Math.abs(dy) && Math.abs(dx) > 0;
  while (node && node !== document.body && node !== document.documentElement) {
    // Do not hijack native <select> dropdowns
    if (node.tagName === 'SELECT') return null;
    if (wantX && canScrollAxis(node, 'x', dx)) return node;
    if (!wantX && canScrollAxis(node, 'y', dy)) return node;
    // Fallback: horizontal-only container when scrolling vertically (e.g. mixer-body)
    if (!wantX && canScrollAxis(node, 'x', dy) && !canScrollAxis(node, 'y', 0) && node.classList.contains('mixer-body')) {
      return node;
    }
    if (Math.abs(dx) > 0 && canScrollAxis(node, 'x', dx)) return node;
    if (Math.abs(dy) > 0 && canScrollAxis(node, 'y', dy)) return node;
    node = node.parentElement;
  }
  return null;
}

export class SmoothScrollManager {
  constructor() {
    this.settingEnabled = loadSmoothScrollSetting();
    this.states = new Map(); // HTMLElement -> { targetX, targetY, curX, curY, lastTime, raf, active }
    this.overlays = new Map(); // HTMLElement -> OverlayScrollbar
    this.scrollTimers = new WeakMap();
    this._onWheel = this._onWheel.bind(this);
    this._onKeyDown = this._onKeyDown.bind(this);
    this._onPointerDown = this._onPointerDown.bind(this);
    this._onNativeScroll = this._onNativeScroll.bind(this);
    this._installed = false;
  }

  isEnabled() {
    return this.settingEnabled && !prefersReducedMotion();
  }

  getSetting() {
    return this.settingEnabled;
  }

  setSetting(enabled) {
    this.settingEnabled = Boolean(enabled);
    saveSmoothScrollSetting(this.settingEnabled);
    document.documentElement.dataset.smoothScroll = this.settingEnabled ? 'on' : 'off';
    if (!this.isEnabled()) this.cancelAll();
  }

  install() {
    if (this._installed || typeof window === 'undefined') return;
    this._installed = true;
    document.documentElement.dataset.smoothScroll = this.settingEnabled ? 'on' : 'off';
    window.addEventListener('wheel', this._onWheel, { passive: false });
    window.addEventListener('keydown', this._onKeyDown, { passive: true, capture: true });
    window.addEventListener('pointerdown', this._onPointerDown, { passive: true, capture: true });
    document.addEventListener('scroll', this._onNativeScroll, { passive: true, capture: true });
  }

  cancel(el) {
    const st = this.states.get(el);
    if (!st) return;
    if (st.raf) cancelAnimationFrame(st.raf);
    st.raf = 0;
    st.active = false;
    st.curX = el.scrollLeft;
    st.curY = el.scrollTop;
    st.targetX = el.scrollLeft;
    st.targetY = el.scrollTop;
    this.states.delete(el);
  }

  cancelAll() {
    for (const el of [...this.states.keys()]) this.cancel(el);
  }

  isAnimating(el) {
    return Boolean(this.states.get(el)?.active);
  }

  getState(el) {
    const st = this.states.get(el);
    return st ? { ...st } : null;
  }

  _markScrolling(el) {
    if (!el || !el.classList) return;
    el.classList.add('is-scrolling');
    const prev = this.scrollTimers.get(el);
    if (prev) clearTimeout(prev);
    this.scrollTimers.set(el, setTimeout(() => {
      el.classList.remove('is-scrolling');
    }, 850));
    const overlay = this.overlays.get(el);
    if (overlay) overlay.sync(true);
  }

  _onNativeScroll(event) {
    const el = event.target;
    if (!(el instanceof HTMLElement)) return;
    this._markScrolling(el);
  }

  _onPointerDown(event) {
    // Clicking or dragging inside/on a scrollbar cancels smooth scroll immediately
    let node = event.target instanceof Element ? event.target : null;
    while (node) {
      if (this.states.has(node)) this.cancel(node);
      node = node.parentElement;
    }
  }

  _onKeyDown(event) {
    if (['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(event.key)) {
      this.cancelAll();
    }
  }

  _onWheel(event) {
    // Respect zoom (Ctrl/Cmd + wheel) and already-handled wheel events
    if (event.defaultPrevented || event.ctrlKey || event.metaKey) return;
    if (!this.isEnabled()) return;

    const { dx: rawDx, dy: rawDy } = normalizeWheelDelta(event, event.target);
    if (Math.abs(rawDx) < 0.01 && Math.abs(rawDy) < 0.01) return;

    const el = findScrollableAncestor(event.target, rawDx, rawDy);
    if (!el) return;

    // Re-normalize with exact container dimensions for page mode
    let { dx, dy } = normalizeWheelDelta(event, el);
    // Horizontal-only mixer-body: map vertical wheel to horizontal scroll
    if (el.classList.contains('mixer-body') && Math.abs(dx) < 0.5 && Math.abs(dy) > 0) {
      dx = dy;
      dy = 0;
    }

    const maxX = Math.max(0, el.scrollWidth - el.clientWidth);
    const maxY = Math.max(0, el.scrollHeight - el.clientHeight);
    let st = this.states.get(el);
    const curX = st ? (Math.abs(el.scrollLeft - st.curX) > 2 ? el.scrollLeft : st.curX) : el.scrollLeft;
    const curY = st ? (Math.abs(el.scrollTop - st.curY) > 2 ? el.scrollTop : st.curY) : el.scrollTop;
    const baseTargetX = st ? (Math.abs(el.scrollLeft - st.curX) > 2 ? el.scrollLeft : st.targetX) : el.scrollLeft;
    const baseTargetY = st ? (Math.abs(el.scrollTop - st.curY) > 2 ? el.scrollTop : st.targetY) : el.scrollTop;

    const nextTargetX = Math.max(0, Math.min(maxX, baseTargetX + dx));
    const nextTargetY = Math.max(0, Math.min(maxY, baseTargetY + dy));

    if (Math.abs(nextTargetX - curX) < 0.2 && Math.abs(nextTargetY - curY) < 0.2) {
      // 不在无实际位移时写入 states，并顺手清理已脱离 DOM 的旧引用
      if (this.states.size > 24) {
        for (const key of this.states.keys()) {
          if (!key.isConnected) this.cancel(key);
        }
      }
      return;
    }

    if (!st) {
      st = {
        curX,
        curY,
        targetX: nextTargetX,
        targetY: nextTargetY,
        lastTime: performance.now(),
        raf: 0,
        active: false
      };
      this.states.set(el, st);
    } else {
      st.curX = curX;
      st.curY = curY;
    }

    event.preventDefault();
    st.targetX = nextTargetX;
    st.targetY = nextTargetY;
    this._markScrolling(el);

    if (!st.active) {
      st.active = true;
      st.lastTime = performance.now();
      const tick = (now) => {
        if (!el.isConnected || !this.isEnabled()) {
          this.cancel(el);
          return;
        }
        const dt = now - st.lastTime;
        st.lastTime = now;
        const stepX = stepDamped(st.curX, st.targetX, dt, DEFAULT_LAMBDA);
        const stepY = stepDamped(st.curY, st.targetY, dt, DEFAULT_LAMBDA);
        st.curX = stepX.value;
        st.curY = stepY.value;
        el.scrollLeft = st.curX;
        el.scrollTop = st.curY;
        const overlay = this.overlays.get(el);
        if (overlay) overlay.sync(true);

        if (stepX.done && stepY.done) {
          st.active = false;
          st.raf = 0;
          this.states.delete(el);
        } else {
          st.raf = requestAnimationFrame(tick);
        }
      };
      st.raf = requestAnimationFrame(tick);
    }
  }

  /**
   * Attach sleek custom overlay scrollbars to primary workspace scroll containers.
   * Re-called safely after render().
   */
  attachOverlays(root = document) {
    // Cleanup disconnected overlays
    for (const [el, ov] of this.overlays.entries()) {
      if (!el.isConnected) {
        ov.destroy();
        this.overlays.delete(el);
      }
    }
    const targets = root.querySelectorAll('.arrange-scroll, .piano-scroll, .mixer-body');
    targets.forEach((el) => {
      if (this.overlays.has(el)) {
        this.overlays.get(el).sync(false);
        return;
      }
      const host = el.parentElement;
      if (!host) return;
      const ov = new OverlayScrollbar(el, host, this);
      this.overlays.set(el, ov);
    });
  }
}

class OverlayScrollbar {
  constructor(el, host, manager) {
    this.el = el;
    this.host = host;
    this.manager = manager;
    this.idleTimer = 0;
    this.dragging = null;

    this.vTrack = this._makeTrack('y');
    this.hTrack = this._makeTrack('x');
    this.host.append(this.vTrack.track, this.hTrack.track);
    this.el.classList.add('has-overlay-scroll');

    this._ro = new ResizeObserver(() => this.sync(false));
    this._ro.observe(this.el);
    if (this.el.firstElementChild) this._ro.observe(this.el.firstElementChild);

    this.sync(false);
  }

  _makeTrack(axis) {
    const track = document.createElement('div');
    track.className = `h-scrollbar h-scrollbar-${axis}`;
    track.setAttribute('aria-hidden', 'true');
    const thumb = document.createElement('div');
    thumb.className = 'h-scrollbar-thumb';
    track.appendChild(thumb);

    // Direct track click -> immediate jump
    track.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 || e.target === thumb) return;
      e.preventDefault();
      e.stopPropagation();
      this.manager.cancel(this.el);
      const rect = track.getBoundingClientRect();
      if (axis === 'y') {
        const ratio = Math.max(0, Math.min(1, (e.clientY - rect.top) / Math.max(1, rect.height)));
        this.el.scrollTop = ratio * (this.el.scrollHeight - this.el.clientHeight);
      } else {
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / Math.max(1, rect.width)));
        this.el.scrollLeft = ratio * (this.el.scrollWidth - this.el.clientWidth);
      }
      this.sync(true);
    });

    // Direct thumb drag -> 1:1 immediate tracking
    thumb.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      this.manager.cancel(this.el);
      thumb.setPointerCapture(e.pointerId);
      track.classList.add('dragging');
      this.dragging = axis;
      const startPos = axis === 'y' ? e.clientY : e.clientX;
      const startScroll = axis === 'y' ? this.el.scrollTop : this.el.scrollLeft;
      const trackLen = axis === 'y' ? track.clientHeight : track.clientWidth;
      const thumbLen = axis === 'y' ? thumb.clientHeight : thumb.clientWidth;
      const maxScroll = axis === 'y' ? this.el.scrollHeight - this.el.clientHeight : this.el.scrollWidth - this.el.clientWidth;
      const travel = Math.max(1, trackLen - thumbLen);

      const move = (ev) => {
        const delta = (axis === 'y' ? ev.clientY : ev.clientX) - startPos;
        const next = Math.max(0, Math.min(maxScroll, startScroll + (delta / travel) * maxScroll));
        if (axis === 'y') this.el.scrollTop = next;
        else this.el.scrollLeft = next;
        this.sync(true);
      };
      const end = () => {
        track.classList.remove('dragging');
        this.dragging = null;
        thumb.removeEventListener('pointermove', move);
        thumb.removeEventListener('pointerup', end);
        thumb.removeEventListener('pointercancel', end);
        this._scheduleFade();
      };
      thumb.addEventListener('pointermove', move);
      thumb.addEventListener('pointerup', end);
      thumb.addEventListener('pointercancel', end);
    });

    return { track, thumb };
  }

  _scheduleFade() {
    clearTimeout(this.idleTimer);
    this.idleTimer = setTimeout(() => {
      if (!this.dragging) {
        this.vTrack.track.classList.remove('active');
        this.hTrack.track.classList.remove('active');
      }
    }, 950);
  }

  sync(activate = false) {
    if (!this.el.isConnected || !this.host.isConnected) return;
    const hostRect = this.host.getBoundingClientRect();
    const elRect = this.el.getBoundingClientRect();
    if (elRect.width < 10 || elRect.height < 10) return;

    const top = elRect.top - hostRect.top;
    const left = elRect.left - hostRect.left;
    const w = elRect.width;
    const h = elRect.height;

    const maxY = this.el.scrollHeight - this.el.clientHeight;
    const maxX = this.el.scrollWidth - this.el.clientWidth;
    const showV = maxY > 2;
    const showH = maxX > 2;
    const corner = showV && showH ? 10 : 4;

    if (showV) {
      const tLen = Math.max(24, h - 6 - corner);
      const thumbH = Math.max(28, Math.round((this.el.clientHeight / Math.max(1, this.el.scrollHeight)) * tLen));
      const ratio = maxY > 0 ? this.el.scrollTop / maxY : 0;
      const offset = Math.round(ratio * (tLen - thumbH));
      Object.assign(this.vTrack.track.style, {
        display: 'block',
        top: `${Math.round(top + 3)}px`,
        left: `${Math.round(left + w - 10)}px`,
        height: `${Math.round(tLen)}px`
      });
      this.vTrack.thumb.style.height = `${thumbH}px`;
      this.vTrack.thumb.style.transform = `translate3d(0, ${offset}px, 0)`;
    } else {
      this.vTrack.track.style.display = 'none';
    }

    if (showH) {
      const tLen = Math.max(24, w - 6 - corner);
      const thumbW = Math.max(28, Math.round((this.el.clientWidth / Math.max(1, this.el.scrollWidth)) * tLen));
      const ratio = maxX > 0 ? this.el.scrollLeft / maxX : 0;
      const offset = Math.round(ratio * (tLen - thumbW));
      Object.assign(this.hTrack.track.style, {
        display: 'block',
        top: `${Math.round(top + h - 10)}px`,
        left: `${Math.round(left + 3)}px`,
        width: `${Math.round(tLen)}px`
      });
      this.hTrack.thumb.style.width = `${thumbW}px`;
      this.hTrack.thumb.style.transform = `translate3d(${offset}px, 0, 0)`;
    } else {
      this.hTrack.track.style.display = 'none';
    }

    if (activate) {
      if (showV) this.vTrack.track.classList.add('active');
      if (showH) this.hTrack.track.classList.add('active');
      this._scheduleFade();
    }
  }

  destroy() {
    clearTimeout(this.idleTimer);
    this._ro.disconnect();
    this.vTrack.track.remove();
    this.hTrack.track.remove();
  }
}

export const smoothScroll = new SmoothScrollManager();
