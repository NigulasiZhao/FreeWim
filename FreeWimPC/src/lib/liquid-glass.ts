/**
 * Liquid Glass interactive lens sheen for PC (delegated pointer tracking).
 * Updates --mx / --my / --lg-active on the hovered .lg-glass surface.
 */
export function enableLiquidGlassSheen() {
  if (typeof document === 'undefined') return () => {}
  let current: HTMLElement | null = null

  function reset(el: HTMLElement | null) {
    if (!el) return
    el.style.setProperty('--lg-active', '0')
  }

  function onMove(e: PointerEvent) {
    if (window.matchMedia('(prefers-reduced-transparency: reduce)').matches) return
    const target = e.target instanceof Element ? e.target.closest<HTMLElement>('.lg-glass') : null
    if (current && current !== target) reset(current)
    current = target
    if (!target) return
    const r = target.getBoundingClientRect()
    if (r.width <= 0 || r.height <= 0) return
    target.style.setProperty('--mx', (e.clientX - r.left).toFixed(1) + 'px')
    target.style.setProperty('--my', (e.clientY - r.top).toFixed(1) + 'px')
    target.style.setProperty('--lg-active', '1')
  }

  function onLeave(e: PointerEvent) {
    const related = e.relatedTarget instanceof Element ? e.relatedTarget.closest('.lg-glass') : null
    if (current && related !== current) {
      reset(current)
      current = null
    }
  }

  document.addEventListener('pointermove', onMove, { passive: true })
  document.addEventListener('pointerdown', onMove, { passive: true })
  document.addEventListener('pointerout', onLeave, { passive: true })

  return () => {
    document.removeEventListener('pointermove', onMove)
    document.removeEventListener('pointerdown', onMove)
    document.removeEventListener('pointerout', onLeave)
    if (current) reset(current)
  }
}
