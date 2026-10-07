import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react'

const ToastContext = createContext(null)
export const useToast = () => useContext(ToastContext)

const STYLES = {
  success: 'border-emerald-400/40 bg-emerald-950/90 text-emerald-50',
  error: 'border-red-400/40 bg-red-950/90 text-red-50',
  info: 'border-brand-400/40 bg-navy-900/95 text-white',
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const idRef = useRef(0)

  const dismiss = useCallback((id) => setToasts((t) => t.filter((x) => x.id !== id)), [])
  const push = useCallback((type, message, title) => {
    const id = ++idRef.current
    setToasts((t) => [...t.slice(-3), { id, type, message, title }])
    setTimeout(() => dismiss(id), type === 'error' ? 6000 : 4500)
  }, [dismiss])

  const api = useMemo(() => ({
    success: (m, t) => push('success', m, t),
    error: (m, t) => push('error', m, t),
    info: (m, t) => push('info', m, t),
  }), [push])

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-3 z-[100] flex flex-col items-center gap-2 px-3 sm:inset-x-auto sm:right-4 sm:items-end" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} role="status" className={`pointer-events-auto w-full max-w-sm rounded-xl border px-4 py-3 shadow-glass backdrop-blur-md ${STYLES[t.type]}`}>
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                {t.title && <p className="text-sm font-bold">{t.title}</p>}
                <p className="text-sm">{t.message}</p>
              </div>
              <button onClick={() => dismiss(t.id)} className="text-white/60 hover:text-white" aria-label="Dismiss">&times;</button>
            </div>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}
