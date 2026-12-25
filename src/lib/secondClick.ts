/**
 * The second half of a double click can land on something the first half uncovered: closing a
 * dialog over the calendar would then open a new booking. A quick second press in the same spot
 * is ignored when what was pressed first is gone, or when a dialog has opened or closed since.
 */
const QUICK_MS = 600
const NEAR_PX = 8
const layerOf = (el: Element) => el.closest('dialog, [data-layer]')

export function ignoreStrayDoubleClicks() {
  let last: { el: Element; layer: Element | null; x: number; y: number; at: number } | null = null
  let ignoring = false

  window.addEventListener(
    'pointerdown',
    (event) => {
      if (!(event.target instanceof Element)) return
      const near = last && event.timeStamp - last.at < QUICK_MS && Math.hypot(event.clientX - last.x, event.clientY - last.y) < NEAR_PX
      ignoring = Boolean(near && last && (!last.el.isConnected || last.layer !== layerOf(event.target)))
      if (ignoring && last) last.at = event.timeStamp
      else
        last = {
          el: event.target.closest('button, a, label, input, select, textarea') ?? event.target,
          layer: layerOf(event.target),
          x: event.clientX,
          y: event.clientY,
          at: event.timeStamp,
        }
      if (ignoring) event.stopImmediatePropagation()
    },
    true,
  )
  for (const type of ['mousedown', 'click'] as const)
    window.addEventListener(
      type,
      (event) => {
        // A click with no detail comes from the keyboard.
        if (!ignoring || (type === 'click' && event.detail === 0)) return
        event.stopImmediatePropagation()
        event.preventDefault()
      },
      true,
    )
}
