import { createContext, type ReactNode, useCallback, useContext, useRef, useState } from 'react'

type ToastOptions = { undo?: () => void | Promise<void> }
type ShowToast = (msg: string, opts?: ToastOptions) => void

const ToastContext = createContext<ShowToast>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ msg: string; undo?: ToastOptions['undo'] } | null>(null)
  const timer = useRef<number | undefined>(undefined)

  const show = useCallback<ShowToast>((msg, opts) => {
    window.clearTimeout(timer.current)
    setToast({ msg, undo: opts?.undo })
    timer.current = window.setTimeout(() => setToast(null), opts?.undo ? 4500 : 2400)
  }, [])

  return (
    <ToastContext.Provider value={show}>
      {children}
      {toast && (
        <div className={`toast${toast.undo ? ' toast--action' : ''}`} role="status">
          <span>{toast.msg}</span>
          {toast.undo && (
            <button
              className="toast__undo"
              onClick={async () => {
                const u = toast.undo
                setToast(null)
                await u?.()
              }}
            >
              Rückgängig
            </button>
          )}
        </div>
      )}
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
