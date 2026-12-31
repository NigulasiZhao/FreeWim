/**
 * Liquid Glass interactive lens sheen:
 * Tracks pointer over any .lg-glass element and updates --mx / --my so a radial specular
 * highlight glides under the finger/cursor, like light refracting across curved glass.
 * Zero listeners per element (delegated on document), passive, and respects accessibility.
 */
export function enableLiquidGlassSheen() {
  if (typeof document === 'undefined') return () => {};
  let current = null;

  function reset(el) {
    if (!el) return;
    el.style.setProperty('--lg-active', '0');
  }

  function onMove(e) {
    if (window.matchMedia('(prefers-reduced-transparency: reduce)').matches) return;
    const target = e.target && e.target.closest ? e.target.closest('.lg-glass') : null;
    if (current && current !== target) reset(current);
    current = target;
    if (!target) return;
    const r = target.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return;
    target.style.setProperty('--mx', (e.clientX - r.left).toFixed(1) + 'px');
    target.style.setProperty('--my', (e.clientY - r.top).toFixed(1) + 'px');
    target.style.setProperty('--lg-active', '1');
  }

  function onLeave(e) {
    const related = e.relatedTarget && e.relatedTarget.closest ? e.relatedTarget.closest('.lg-glass') : null;
    if (current && related !== current) {
      reset(current);
      current = null;
    }
  }

  function onUp(e) {
    // On touch release keep a soft residual glow briefly via CSS transition
    if (e.pointerType === 'touch' && current) {
      const el = current;
      setTimeout(() => { if (current !== el) reset(el); }, 120);
    }
  }

  document.addEventListener('pointermove', onMove, { passive: true });
  document.addEventListener('pointerdown', onMove, { passive: true });
  document.addEventListener('pointerout', onLeave, { passive: true });
  document.addEventListener('pointerup', onUp, { passive: true });
  document.addEventListener('pointercancel', onUp, { passive: true });

  return () => {
    document.removeEventListener('pointermove', onMove);
    document.removeEventListener('pointerdown', onMove);
    document.removeEventListener('pointerout', onLeave);
    document.removeEventListener('pointerup', onUp);
    document.removeEventListener('pointercancel', onUp);
    if (current) reset(current);
  };
}
