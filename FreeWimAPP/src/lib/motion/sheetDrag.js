import { createSpring, rubberband, project, createVelocityTracker, prefersReducedMotion } from './spring.js';

/**
 * Svelte action: iOS-style draggable bottom sheet on top of the ORIGINAL modal markup.
 * Does NOT touch page state: dismissal clicks the original close button inside the sheet.
 * - Grabber handle + modal header drag (1:1 zero-lag)
 * - Pull down from scroll body top with rubber-banded overscroll
 * - Finger release velocity handoff + momentum projection to choose dismiss vs spring back
 * - Interruptible: touch during close/rebound freezes spring at current presentation value and grabs back
 * - Upward rubberband beyond rest position
 */
export function sheetDrag(node, params = {}) {
  let opts = typeof params === 'object' ? params : {};

  const handle = document.createElement('div');
  handle.className = 'a-sheet-handle';
  handle.setAttribute('aria-hidden', 'true');
  handle.innerHTML = '<span></span>';
  if (node.firstChild) node.insertBefore(handle, node.firstChild);
  else node.appendChild(handle);
  handle.style.touchAction = 'none';

  const headerEl = node.querySelector('.modal-header');
  const prevHeaderTouchAction = headerEl ? headerEl.style.touchAction : '';
  if (headerEl) headerEl.style.touchAction = 'none';
  const bodyEl = node.querySelector('.modal-body');
  const overlay = node.parentElement && node.parentElement.classList.contains('modal-overlay') ? node.parentElement : null;
  const prevOverlayTransition = overlay ? overlay.style.transition : '';
  const prevOverlayOpacity = overlay ? overlay.style.opacity : '';

  let tracking = false;
  let dragging = false;
  let startY = 0, startX = 0, baseY = 0;
  let activeTouchId = null;
  let mouseDown = false;
  let pendingClose = false;
  let closed = false;
  let closeTimer = null;
  let fromBody = false;
  const tracker = createVelocityTracker(100);

  function renderY(y) {
    node.style.transform = 'translate3d(0,' + y.toFixed(2) + 'px, 0)';
    if (overlay) {
      const h = Math.max(260, node.offsetHeight);
      const p = Math.max(0, Math.min(1, 1 - y / (h * 0.8)));
      overlay.style.opacity = p.toFixed(3);
    }
  }

  const ySpring = createSpring({
    value: 0,
    response: 0.34,
    damping: 1,
    onUpdate: (y) => {
      if (pendingClose && !closed) {
        const h = Math.max(260, node.offsetHeight);
        if (y >= h * 0.58) {
          triggerCloseClick();
          return;
        }
      }
      renderY(y);
    }
  });

  function triggerCloseClick() {
    if (closed) return;
    closed = true;
    pendingClose = false;
    ySpring.stop();
    if (overlay) overlay.style.opacity = '';
    const btn = node.querySelector('.modal-close, .modal-close-btn');
    if (btn) btn.click();
  }

  function beginTrack(clientX, clientY, timeStamp, onHeader) {
    tracking = true;
    dragging = onHeader;
    fromBody = !onHeader;
    startY = clientY;
    startX = clientX;
    baseY = ySpring.value;
    // Freeze presentation value immediately on press-down (interruptible gesture)
    ySpring.stop();
    pendingClose = false;
    tracker.clear();
    tracker.add(clientY, timeStamp || performance.now());
    if (onHeader) renderY(baseY);
  }

  function moveTrack(clientY, clientX, timeStamp, preventDefaultFn) {
    if (!tracking) return;
    const dy = clientY - startY;
    const dx = clientX - startX;
    if (!dragging) {
      if (Math.hypot(dx, dy) < 7) return;
      if (Math.abs(dx) > Math.abs(dy) || (fromBody && dy < 0)) {
        tracking = false;
        return;
      }
      if (bodyEl && bodyEl.scrollTop > 0) { tracking = false; return; }
      dragging = true;
      baseY = ySpring.value;
      ySpring.stop();
    }
    let next = baseY + dy;
    if (next < 0) next = rubberband(next, 220, 0.55);
    ySpring.setImmediate(next, 0);
    renderY(next);
    tracker.add(clientY, timeStamp || performance.now());
    preventDefaultFn?.();
  }

  function endTrack() {
    if (!tracking) return;
    tracking = false;
    if (!dragging) return;
    dragging = false;
    const vel = tracker.velocity(performance.now());
    const h = Math.max(260, node.offsetHeight);
    const projectedEnd = ySpring.value + project(vel);
    if (projectedEnd > h * 0.28 || vel > 900 || ySpring.value > h * 0.34) {
      pendingClose = true;
      if (prefersReducedMotion()) {
        triggerCloseClick();
        return;
      }
      ySpring.animateTo(h + 140, {
        response: 0.3,
        damping: 1,
        velocity: vel
      });
      // Fallback if spring tail runs long without hitting trigger threshold
      clearTimeout(closeTimer);
      closeTimer = setTimeout(() => { if (pendingClose) triggerCloseClick(); }, 650);
    } else {
      pendingClose = false;
      ySpring.animateTo(0, {
        response: 0.36,
        damping: 1,
        velocity: vel,
        onRest: () => {
          if (!pendingClose && !closed) {
            node.style.transform = '';
            if (overlay) overlay.style.opacity = '';
          }
        }
      });
    }
  }

  function findTouch(e) {
    for (const t of e.changedTouches) {
      if (t.identifier === activeTouchId) return t;
    }
    return null;
  }

  function isInteractive(target) {
    return !!(target.closest && target.closest('button, input, select, textarea, a, label'));
  }

  function inHeaderZone(target) {
    if (handle.contains(target)) return true;
    if (headerEl && headerEl.contains(target) && !isInteractive(target)) return true;
    return false;
  }

  function onTouchStart(e) {
    if (closed || isInteractive(e.target)) return;
    if (activeTouchId !== null) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const onHeader = inHeaderZone(e.target);
    const onBody = !onHeader && bodyEl && bodyEl.contains(e.target) && bodyEl.scrollTop <= 0;
    if (!onHeader && !onBody) return;
    activeTouchId = t.identifier;
    beginTrack(t.clientX, t.clientY, e.timeStamp, onHeader);
  }

  function onTouchMove(e) {
    if (activeTouchId === null) return;
    const t = findTouch(e);
    if (!t) return;
    moveTrack(t.clientY, t.clientX, e.timeStamp, () => {
      if (e.cancelable) e.preventDefault();
    });
  }

  function onTouchEnd(e) {
    if (activeTouchId === null || !findTouch(e)) return;
    activeTouchId = null;
    endTrack();
  }

  function onMouseDown(e) {
    if (e.button !== 0 || closed || isInteractive(e.target)) return;
    const onHeader = inHeaderZone(e.target);
    const onBody = !onHeader && bodyEl && bodyEl.contains(e.target) && bodyEl.scrollTop <= 0;
    if (!onHeader && !onBody) return;
    mouseDown = true;
    beginTrack(e.clientX, e.clientY, performance.now(), onHeader);
    e.preventDefault();
  }

  function onMouseMove(e) {
    if (!mouseDown) return;
    moveTrack(e.clientY, e.clientX, performance.now(), () => e.preventDefault());
  }

  function onMouseUp() {
    if (!mouseDown) return;
    mouseDown = false;
    endTrack();
  }

  node.addEventListener('touchstart', onTouchStart, { passive: true });
  node.addEventListener('touchmove', onTouchMove, { passive: false });
  node.addEventListener('touchend', onTouchEnd, { passive: true });
  node.addEventListener('touchcancel', onTouchEnd, { passive: true });
  node.addEventListener('mousedown', onMouseDown);
  window.addEventListener('mousemove', onMouseMove, { passive: false });
  window.addEventListener('mouseup', onMouseUp, { passive: true });

  return {
    update(next) { opts = typeof next === 'object' ? next : {}; },
    destroy() {
      clearTimeout(closeTimer);
      ySpring.stop();
      node.removeEventListener('touchstart', onTouchStart);
      node.removeEventListener('touchmove', onTouchMove);
      node.removeEventListener('touchend', onTouchEnd);
      node.removeEventListener('touchcancel', onTouchEnd);
      node.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      if (headerEl) headerEl.style.touchAction = prevHeaderTouchAction;
      if (overlay) { overlay.style.opacity = prevOverlayOpacity; overlay.style.transition = prevOverlayTransition; }
      handle.remove();
    }
  };
}
