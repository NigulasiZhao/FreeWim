import { createSpring, rubberband, haptic, prefersReducedMotion } from './spring.js';

/**
 * Svelte action: rubber-banded pull-to-refresh for a scrollable page element.
 * Uses non-passive touch listeners so it can take over only at scrollTop === 0
 * with downward intent, leaving normal vertical scrolling untouched.
 */
export function pullToRefresh(node, params) {
  let opts = params || {};
  let startY = 0;
  let startX = 0;
  let tracking = false;
  let pulling = false;
  let refreshing = false;
  let activeTouchId = null;
  let indicator = null;
  let iconWrap = null;

  const H = 56; // resting indicator travel
  const posSpring = createSpring({
    value: 0,
    response: 0.32,
    damping: 1,
    onUpdate: (v) => render(v)
  });

  function ensureIndicator() {
    if (indicator) return;
    indicator = document.createElement('div');
    indicator.className = 'ptr-indicator material-regular';
    indicator.innerHTML =
      '<div class="ptr-icon"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4.3h-4.3"/></svg></div>';
    Object.assign(indicator.style, {
      position: 'fixed',
      left: '50%',
      top: 'calc(var(--safe-top, 0px) + 12px)',
      width: '34px',
      height: '34px',
      marginLeft: '-17px',
      borderRadius: '50%',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      boxShadow: 'var(--shadow-float)',
      color: 'var(--accent)',
      pointerEvents: 'none',
      zIndex: '80',
      opacity: '0',
      transform: 'translate3d(0, -40px, 0)'
    });
    document.body.appendChild(indicator);
    iconWrap = indicator.querySelector('.ptr-icon');
  }

  function render(v) {
    if (!indicator) return;
    // v is 0..~H*1.6 distance
    const p = Math.min(1, v / H);
    indicator.style.opacity = String(Math.max(0, Math.min(1, p * 1.2)));
    indicator.style.transform = 'translate3d(0,' + (v * 0.75 - 34).toFixed(1) + 'px, 0) scale(' + (0.7 + 0.3 * p).toFixed(3) + ')';
    if (iconWrap && !refreshing) {
      iconWrap.style.transform = 'rotate(' + (p * 270).toFixed(1) + 'deg)';
    } else if (iconWrap && refreshing) {
      iconWrap.style.transform = '';
    }
  }

  function onTouchStart(e) {
    if (refreshing || opts.disabled) return;
    if (node.scrollTop > 2) return;
    const t = e.changedTouches[0];
    if (!t) return;
    startY = t.clientY;
    startX = t.clientX;
    tracking = true;
    pulling = false;
    activeTouchId = t.identifier;
  }

  function onTouchMove(e) {
    if (!tracking || activeTouchId === null) return;
    for (const t of e.changedTouches) {
      if (t.identifier !== activeTouchId) continue;
      const dy = t.clientY - startY;
      const dx = t.clientX - startX;
      if (!pulling) {
        if (node.scrollTop > 2 || Math.abs(dx) > Math.abs(dy) || dy < 14) {
          if (dy < -8 || node.scrollTop > 2) tracking = false;
          return;
        }
        pulling = true;
        ensureIndicator();
        posSpring.stop();
      }
      if (pulling) {
        const damped = rubberband(Math.max(0, dy - 10), 240, 0.55);
        posSpring.setImmediate(damped);
        render(damped);
        if (e.cancelable) e.preventDefault();
      }
      break;
    }
  }

  async function onTouchEnd(e) {
    if (!tracking) return;
    tracking = false;
    if (!pulling) return;
    pulling = false;
    activeTouchId = null;

    const current = posSpring.value;
    if (current >= H * 0.72 && !opts.disabled) {
      refreshing = true;
      haptic(10);
      indicator?.classList.add('ptr-spinning');
      if (iconWrap) iconWrap.style.animation = 'spin360 0.85s linear infinite';
      posSpring.animateTo(H * 0.9, { response: 0.3, damping: 1 });
      try {
        await opts.onRefresh?.();
      } finally {
        refreshing = false;
        if (iconWrap) iconWrap.style.animation = '';
        posSpring.animateTo(0, {
          response: 0.32,
          damping: 1,
          onRest: () => { if (!pulling && !refreshing && indicator) indicator.style.opacity = '0'; }
        });
      }
    } else {
      posSpring.animateTo(0, {
        response: 0.3,
        damping: 1,
        onRest: () => { if (!pulling && !refreshing && indicator) indicator.style.opacity = '0'; }
      });
    }
  }

  node.addEventListener('touchstart', onTouchStart, { passive: true });
  node.addEventListener('touchmove', onTouchMove, { passive: false });
  node.addEventListener('touchend', onTouchEnd, { passive: true });
  node.addEventListener('touchcancel', onTouchEnd, { passive: true });

  return {
    update(next) { opts = next || {}; },
    destroy() {
      node.removeEventListener('touchstart', onTouchStart);
      node.removeEventListener('touchmove', onTouchMove);
      node.removeEventListener('touchend', onTouchEnd);
      node.removeEventListener('touchcancel', onTouchEnd);
      posSpring.stop();
      indicator?.remove();
    }
  };
}
