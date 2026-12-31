// FreeWim Fluid Motion Engine
// Implements Apple WWDC "Designing Fluid Interfaces" principles for the web:
// - Interruptible springs starting from presentation value (never target)
// - Velocity continuity (handoff finger velocity into spring on release)
// - Apple's exact momentum projection & rubber-banding functions
// - Compositor-only updates (transform / opacity), Pointer Events with capture

const reduceMotionQuery = typeof window !== 'undefined'
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : { matches: false };

export function prefersReducedMotion() {
  return !!reduceMotionQuery.matches;
}

/**
 * Apple's exact momentum projection from WWDC 2018 sample code.
 * @param {number} initialVelocity px/s (signed)
 * @param {number} decelerationRate 0.998 normal scroll, 0.99 snappier
 */
export function project(initialVelocity, decelerationRate = 0.998) {
  return (initialVelocity / 1000) * decelerationRate / (1 - decelerationRate);
}

/**
 * Progressive resistance past boundaries. Never hard-stops.
 * @param {number} overshoot distance beyond the boundary (signed)
 * @param {number} dimension reference dimension (e.g. container width/height)
 */
export function rubberband(overshoot, dimension = 400, constant = 0.55) {
  const sign = Math.sign(overshoot);
  const abs = Math.abs(overshoot);
  return sign * (abs * dimension * constant) / (dimension + constant * abs);
}

/** Damp an arbitrary value toward [min, max] softly beyond bounds. */
export function rubberClamp(value, min, max, dimension = 400) {
  if (value < min) return min - rubberband(min - value, dimension);
  if (value > max) return max + rubberband(value - max, dimension);
  return value;
}

/** Causal haptic feedback (Android Chrome / supported devices; no-op elsewhere). */
export function haptic(pattern = 8) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // ignore unsupported
  }
}

/**
 * Analytical damped harmonic oscillator spring.
 * Solves x(t) exactly for arbitrary elapsed time, so frame drops never cause
 * instability or overshoot drift, and retargeting is seamless (velocity preserved).
 *
 * @param {object} opts
 * @param {number} [opts.value=0] initial value
 * @param {number} [opts.response=0.4] response time in seconds (Apple parameter)
 * @param {number} [opts.damping=1] damping ratio: 1.0 critically damped (default), ~0.8 slight bounce on flick
 * @param {(value:number)=>void} [opts.onUpdate]
 * @param {()=>void} [opts.onRest]
 */
export function createSpring(opts = {}) {
  let x = opts.value ?? 0;
  let v = 0;
  let target = x;
  let response = opts.response ?? 0.4;
  let damping = opts.damping ?? 1;
  let rafId = null;
  let lastTime = 0;
  let animating = false;
  let onRest = opts.onRest;

  function stateAt(dt) {
    const omega = (2 * Math.PI) / Math.max(0.05, response);
    const zeta = Math.max(0.05, damping);
    const x0 = x - target;
    const v0 = v;
    let x1, v1;
    if (Math.abs(zeta - 1) < 1e-3) {
      // Critically damped
      const e = Math.exp(-omega * dt);
      const c1 = v0 + omega * x0;
      x1 = target + (x0 + c1 * dt) * e;
      v1 = (v0 - omega * c1 * dt) * e;
    } else if (zeta < 1) {
      // Underdamped
      const wd = omega * Math.sqrt(1 - zeta * zeta);
      const e = Math.exp(-zeta * omega * dt);
      const c2 = (v0 + zeta * omega * x0) / wd;
      x1 = target + e * (x0 * Math.cos(wd * dt) + c2 * Math.sin(wd * dt));
      v1 = e * (v0 * Math.cos(wd * dt) - ((zeta * omega * v0 + (omega * omega) * x0) / wd) * Math.sin(wd * dt));
    } else {
      // Overdamped
      const s = Math.sqrt(zeta * zeta - 1);
      const r1 = -omega * (zeta - s);
      const r2 = -omega * (zeta + s);
      const c1 = (v0 - r2 * x0) / (r1 - r2);
      const c2 = x0 - c1;
      x1 = target + c1 * Math.exp(r1 * dt) + c2 * Math.exp(r2 * dt);
      v1 = c1 * r1 * Math.exp(r1 * dt) + c2 * r2 * Math.exp(r2 * dt);
    }
    return { x: x1, v: v1 };
  }

  function frame(now) {
    if (!animating) return;
    const dt = Math.min(0.064, Math.max(0.0005, (now - lastTime) / 1000));
    lastTime = now;
    const res = stateAt(dt);
    x = res.x;
    v = res.v;

    const posDone = Math.abs(target - x) < 0.08;
    const velDone = Math.abs(v) < 1.5;
    if (posDone && velDone) {
      x = target;
      v = 0;
      animating = false;
      rafId = null;
      opts.onUpdate?.(x);
      onRest?.(x);
      return;
    }
    opts.onUpdate?.(x);
    rafId = requestAnimationFrame(frame);
  }

  function ensureLoop() {
    if (animating) return;
    animating = true;
    lastTime = performance.now();
    rafId = requestAnimationFrame(frame);
  }

  return {
    get value() { return x; },
    get velocity() { return v; },
    get target() { return target; },
    get isAnimating() { return animating; },
    /**
     * Animate toward new target from CURRENT presentation value & velocity.
     * Pass velocity to hand off finger release velocity (px/s).
     */
    animateTo(nextTarget, options = {}) {
      target = nextTarget;
      if (options.response != null) response = options.response;
      if (options.damping != null) damping = options.damping;
      if (options.onRest) onRest = options.onRest;
      if (options.velocity != null) v = options.velocity;
      if (prefersReducedMotion()) {
        x = target;
        v = 0;
        animating = false;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = null;
        opts.onUpdate?.(x);
        onRest?.(x);
        return;
      }
      ensureLoop();
    },
    /** Track a finger directly (1:1). Stops any running animation. */
    setImmediate(nextValue, velocity = 0) {
      animating = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
      x = nextValue;
      v = velocity;
      target = x;
      opts.onUpdate?.(x);
    },
    stop() {
      animating = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
    },
    jumpTo(nextValue) {
      animating = false;
      if (rafId) cancelAnimationFrame(rafId);
      rafId = null;
      x = nextValue;
      target = nextValue;
      v = 0;
      opts.onUpdate?.(x);
    }
  };
}

/**
 * Short history of pointer samples to compute robust release velocity (px/s).
 */
export function createVelocityTracker(windowMs = 110) {
  const samples = [];
  return {
    add(y, t = performance.now()) {
      samples.push({ y, t });
      while (samples.length > 2 && t - samples[0].t > windowMs) samples.shift();
    },
    clear() { samples.length = 0; },
    velocity(now = performance.now()) {
      if (samples.length < 2) return 0;
      const last = samples[samples.length - 1];
      // Stale touch guard: if finger paused >90ms before release, release velocity is ZERO
      // (prevents phantom momentum when pausing mid-drag before letting go).
      if (now - last.t > 90) return 0;
      const cutoff = Math.max(windowMs, 60);
      const recent = samples.filter((s) => now - s.t <= cutoff);
      if (recent.length < 2) return 0;
      const first = recent[0];
      const dt = (last.t - first.t) / 1000;
      if (dt <= 0.004) return 0;
      return (last.y - first.y) / dt;
    }
  };
}

/**
 * Svelte action: instant pointer-down press feedback with hysteresis.
 * Supports cancel-by-dragging-away and back (skill §10).
 */
export function pressable(node, params = {}) {
  let opts = typeof params === 'object' ? params : { scale: params };
  let pressed = false;
  let startX = 0;
  let startY = 0;
  let pointerId = null;

  function apply(on) {
    if (pressed === on) return;
    pressed = on;
    node.classList.toggle('is-pressing', on);
  }

  function onDown(e) {
    if (e.button != null && e.button !== 0) return;
    if (node.disabled || node.getAttribute('aria-disabled') === 'true') return;
    startX = e.clientX;
    startY = e.clientY;
    pointerId = e.pointerId;
    apply(true);
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp, { passive: true });
    window.addEventListener('pointercancel', onUp, { passive: true });
    window.addEventListener('blur', onUp, { once: true });
  }

  function onMove(e) {
    if (e.pointerId !== pointerId) return;
    const dx = e.clientX - startX;
    const dy = e.clientY - startY;
    // Allow ~12px hysteresis around the touch point, then check rect bounds + 12px padding
    if (Math.hypot(dx, dy) < 12) return;
    const r = node.getBoundingClientRect();
    const pad = 12;
    const inside = e.clientX >= r.left - pad && e.clientX <= r.right + pad &&
                   e.clientY >= r.top - pad && e.clientY <= r.bottom + pad;
    apply(inside);
  }

  function onUp(e) {
    if (e && e.pointerId != null && e.pointerId !== pointerId) return;
    apply(false);
    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
  }

  node.addEventListener('pointerdown', onDown, { passive: true });
  return {
    update(next) { opts = typeof next === 'object' ? next : { scale: next }; },
    destroy() {
      onUp();
      node.removeEventListener('pointerdown', onDown);
    }
  };
}

/**
 * Svelte action: portal element to document.body so fixed positioning is never
 * trapped inside a transformed ancestor (e.g. scaled app shell).
 */
export function portal(node, target) {
  const getTarget = () => (typeof target === 'string' ? document.querySelector(target) : target) || document.body;
  let currentTarget = getTarget();
  currentTarget.appendChild(node);
  return {
    update(next) {
      const resolved = (typeof next === 'string' ? document.querySelector(next) : next) || document.body;
      if (resolved !== currentTarget) {
        currentTarget = resolved;
        currentTarget.appendChild(node);
      }
    },
    destroy() {
      if (node.parentNode) node.parentNode.removeChild(node);
    }
  };
}
