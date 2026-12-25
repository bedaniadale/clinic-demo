import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from 'react'
import { CircleAlert, CircleCheck, X } from 'lucide-react'

export interface ToastInput {
  title: string
  description?: string
  variant?: 'success' | 'error'
  action?: { label: string; run: () => void }
}
interface Toast extends ToastInput {
  id: number
}

const ToastContext = createContext<{ push: (toast: ToastInput) => void } | null>(null)
const ToastList = createContext<{ toasts: Toast[]; close: (id: number) => void }>({ toasts: [], close: () => undefined })

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const next = useRef(1)
  const close = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), [])
  const push = useCallback(
    (toast: ToastInput) => {
      const id = next.current++
      setToasts([{ ...toast, id }])
      window.setTimeout(() => close(id), toast.action ? 9000 : 5500)
    },
    [close],
  )
  const value = useMemo(() => ({ push }), [push])
  const list = useMemo(() => ({ toasts, close }), [toasts, close])

  return (
    <ToastContext.Provider value={value}>
      <ToastList.Provider value={list}>{children}</ToastList.Provider>
    </ToastContext.Provider>
  )
}

/**
 * Notices carry patient names, so only the staff screens place this. The waiting room
 * screen and the online booking page never do.
 */
export function StaffNotices() {
  const { toasts, close } = useContext(ToastList)
  return (
      <div
        role="status"
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[148px] z-50 flex flex-col items-center gap-2 px-4 md:bottom-24"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            className="pop-in pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-ink py-2 pl-4 pr-2 text-white shadow-pop"
          >
            {toast.variant === 'error' ? (
              <CircleAlert className="h-5 w-5 shrink-0 text-[#ffb4ab]" aria-hidden />
            ) : (
              <CircleCheck className="h-5 w-5 shrink-0 text-[#9be0b0]" aria-hidden />
            )}
            <div className="min-w-0 flex-1 py-1">
              <p className="font-semibold">{toast.title}</p>
              {toast.description && <p className="text-sm text-white/85">{toast.description}</p>}
            </div>
            {toast.action && (
              <button
                type="button"
                onClick={() => {
                  toast.action?.run()
                  close(toast.id)
                }}
                className="min-h-[40px] rounded-full bg-white/15 px-4 font-semibold hover:bg-white/25"
              >
                {toast.action.label}
              </button>
            )}
            <button
              type="button"
              aria-label="Close message"
              onClick={() => close(toast.id)}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-full hover:bg-white/15"
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </div>
        ))}
      </div>
  )
}

export function useToast() {
  const value = useContext(ToastContext)
  if (!value) throw new Error('useToast must be used inside ToastProvider')
  return value
}
