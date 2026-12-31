import React, { useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react'

export interface ToastItem {
  id: number
  title: string
  type: 'success' | 'error' | 'info'
}

type ToastListener = (t: Omit<ToastItem, 'id'>) => void
const toastListeners = new Set<ToastListener>()
let toastSeq = 1

export function showToast(title: string, type: ToastItem['type'] = 'info') {
  toastListeners.forEach((fn) => fn({ title, type }))
}

export const toast = {
  success: (msg: string) => showToast(msg, 'success'),
  error: (msg: string) => showToast(msg, 'error'),
  info: (msg: string) => showToast(msg, 'info')
}

export interface ConfirmOptions {
  title: string
  message?: string
  confirmText?: string
  cancelText?: string
  destructive?: boolean
}

interface ConfirmRequest extends ConfirmOptions {
  resolve: (ok: boolean) => void
}

let confirmListener: ((req: ConfirmRequest) => void) | null = null

export function confirmDialog(opts: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (confirmListener) {
      confirmListener({ ...opts, resolve })
    } else {
      resolve(window.confirm(opts.title + (opts.message ? '\n\n' + opts.message : '')))
    }
  })
}

export function FeedbackHost() {
  const [toasts, setToasts] = useState<ToastItem[]>([])
  const [confirmReq, setConfirmReq] = useState<ConfirmRequest | null>(null)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    const onToast = (t: Omit<ToastItem, 'id'>) => {
      const id = toastSeq++
      setToasts((prev) => [...prev.slice(-3), { ...t, id }])
      setTimeout(() => {
        setToasts((prev) => prev.filter((x) => x.id !== id))
      }, t.type === 'error' ? 4500 : 3400)
    }
    toastListeners.add(onToast)
    confirmListener = (req) => setConfirmReq(req)
    return () => {
      toastListeners.delete(onToast)
      confirmListener = null
    }
  }, [])

  useEffect(() => {
    if (!confirmReq) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { confirmReq.resolve(false); setConfirmReq(null) }
      if (e.key === 'Enter') { confirmReq.resolve(true); setConfirmReq(null) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [confirmReq])

  if (typeof document === 'undefined') return null

  const iconFor = (type: ToastItem['type']) => {
    if (type === 'success') return <CheckCircle2 className="w-5 h-5 text-[#34C759] flex-shrink-0" />
    if (type === 'error') return <AlertCircle className="w-5 h-5 text-[#FF3B30] flex-shrink-0" />
    return <Info className="w-5 h-5 text-[#007AFF] flex-shrink-0" />
  }

  return createPortal(
    <>
      {/* Toast stack */}
      <div className="fixed top-4 right-4 z-[9999] flex flex-col items-end gap-2.5 pointer-events-none">
        <AnimatePresence initial={false}>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -14, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -10, scale: 0.96 }}
              transition={{ type: 'spring', stiffness: 360, damping: 28 }}
              className="lg-bar pointer-events-auto rounded-2xl px-4 py-3 max-w-[360px] flex items-center gap-2.5 text-sm font-medium text-foreground"
            >
              {iconFor(t.type)}
              <span className="leading-snug break-words">{t.title}</span>
              <button
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="ml-1 p-0.5 rounded-full text-muted-foreground hover:text-foreground"
                aria-label="关闭提示"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Confirm dialog */}
      <AnimatePresence>
        {confirmReq && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={() => { confirmReq.resolve(false); setConfirmReq(null) }}
            className="fixed inset-0 z-[10000] bg-black/25 backdrop-blur-[6px] flex items-center justify-center p-4"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, scale: 0.95, y: 10 }}
              transition={{ type: 'spring', stiffness: 380, damping: 28 }}
              onClick={(e) => e.stopPropagation()}
              className="lg-bar w-full max-w-[360px] rounded-[24px] p-5 text-foreground"
            >
              <h3 className="text-base font-semibold tracking-tight mb-2">{confirmReq.title}</h3>
              {confirmReq.message && (
                <p className="text-sm text-muted-foreground whitespace-pre-line leading-relaxed mb-5">{confirmReq.message}</p>
              )}
              <div className={confirmReq.message ? 'flex justify-end gap-2.5' : 'flex justify-end gap-2.5 mt-5'}>
                <button
                  autoFocus
                  onClick={() => { confirmReq.resolve(false); setConfirmReq(null) }}
                  className="px-4 py-2 rounded-xl text-sm font-medium bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 transition-all active:scale-95"
                >
                  {confirmReq.cancelText || '取消'}
                </button>
                <button
                  onClick={() => { confirmReq.resolve(true); setConfirmReq(null) }}
                  className={
                    confirmReq.destructive
                      ? 'px-4 py-2 rounded-xl text-sm font-medium bg-[#FF3B30] text-white hover:opacity-90 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] transition-all active:scale-95'
                      : 'px-4 py-2 rounded-xl text-sm font-medium bg-primary text-primary-foreground hover:opacity-90 shadow-[inset_0_1px_0_rgba(255,255,255,0.3)] transition-all active:scale-95'
                  }
                >
                  {confirmReq.confirmText || '确定'}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>,
    document.body
  )
}
