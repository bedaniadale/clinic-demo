/**
 * The demo clock. A clinic calendar only makes sense mid-morning, so each fresh
 * demo opens at 10:40 AM today and then runs forward in real time, whatever hour
 * the visitor arrives.
 */
const CLOCK_KEY = 'demo-clinic-clock'

let offset = Number(safeGet(CLOCK_KEY)) || 0

// A reset in another tab sets the clock back here too.
if (typeof window !== 'undefined')
  window.addEventListener?.('storage', (event) => {
    if (event.key === CLOCK_KEY && event.newValue) offset = Number(event.newValue) || 0
  })

function safeGet(key: string) {
  try {
    return window.localStorage.getItem(key)
  } catch {
    return null
  }
}

export function now(): Date {
  return new Date(Date.now() + offset)
}

export function startClinicDay() {
  const open = new Date()
  open.setHours(10, 40, 0, 0)
  offset = open.getTime() - Date.now()
  try {
    window.localStorage.setItem(CLOCK_KEY, String(offset))
  } catch {
    // Private mode: the clock still runs for this visit.
  }
}
