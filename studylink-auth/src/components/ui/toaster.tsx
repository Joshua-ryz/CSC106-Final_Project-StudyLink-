/**
 * Toast/Toaster Components
 * Compact, calm toast notification system
 * Mobile-first: top center, below header, 48-56px tall
 * Desktop: top-right, same compact style
 */

import * as React from 'react'
import { X } from 'lucide-react'
import { cn } from '@/utils'

interface ToastProps {
  title?: string
  description?: string
  variant?: 'default' | 'success' | 'error' | 'warning'
  onClose: () => void
  duration?: number
  id: string
}

function Toast({ title, description, variant = 'default', onClose, id }: ToastProps) {
  const isError = variant === 'error'
  const isSuccess = variant === 'success'
  const isWarning = variant === 'warning'

  // Icon per variant
  const icon = isSuccess ? (
    <svg className="w-5 h-5 text-sl-success shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ) : isError ? (
    <svg className="w-5 h-5 text-sl-error shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  ) : isWarning ? (
    <svg className="w-5 h-5 text-sl-warning shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
    </svg>
  ) : (
    <svg className="w-5 h-5 text-sl-accent-primary shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
  )

  // Left border color per variant
  const leftBorderColor = isSuccess
    ? 'border-l-3 border-l-sl-success'
    : isError
    ? 'border-l-3 border-l-sl-error'
    : isWarning
    ? 'border-l-3 border-l-sl-warning'
    : 'border-l-3 border-l-sl-accent-primary'

  // Text color - high contrast in both light/dark
  const textColor = 'text-sl-text-primary'
  const mutedTextColor = 'text-sl-text-secondary'

  return (
    <div
      className={cn(
        'flex items-start gap-3 w-full max-w-[calc(100vw-24px)] px-3 py-2.5 rounded-xl border border-sl-border bg-sl-bg-card shadow-card',
        leftBorderColor,
        'animate-in slide-down duration-200 ease-out',
        '@media (prefers-reduced-motion: reduce) { animation: none !important; transition: none !important; }'
      )}
      role="alert"
      aria-live={isError ? 'assertive' : 'polite'}
      data-id={id}
    >
      <div className="flex-shrink-0 mt-0.5" aria-hidden="true">{icon}</div>
      <div className="flex-1 min-w-0 overflow-hidden">
        {title && (
          <p className={cn('font-semibold truncate', textColor)}>{title}</p>
        )}
        {description && (
          <p className={cn('mt-0.5 truncate', isError ? 'max-h-[2.5rem]' : 'max-h-[1.25rem]', mutedTextColor)}>
            {description}
          </p>
        )}
      </div>
      <button
        onClick={onClose}
        className="flex-shrink-0 p-1.5 rounded-lg text-sl-text-muted hover:text-sl-text-primary hover:bg-sl-bg-input transition-colors min-w-[40px] min-h-[40px] flex items-center justify-center -mr-1 -mt-0.5"
        aria-label="Dismiss"
        tabIndex={0}
      >
        <X className="w-4 h-4" aria-hidden="true" />
      </button>
    </div>
  )
}

interface ToasterProps {
  toasts: Array<ToastProps & { id: string }>
  onClose: (id: string) => void
}

export function Toaster({ toasts, onClose }: ToasterProps) {
  // Only show the most recent toast (one at a time)
  const currentToast = toasts[toasts.length - 1]

  // Detect mobile vs desktop
  const [isMobile, setIsMobile] = React.useState(false)

  React.useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 768)
    checkMobile()
    window.addEventListener('resize', checkMobile)
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  if (!currentToast) return null

  return (
    <div
      className={cn(
        'pointer-events-none fixed z-[60] flex flex-col gap-2 items-end',
        isMobile
          // Mobile: below Topbar (h-16 = 64px + safe-area-inset-top ~44px = ~108px)
          // Use top-24 (96px) as minimum, but calc with safe-area-inset-top for exact positioning
          ? 'top-[calc(4rem+env(safe-area-inset-top))] left-3 right-3'
          : 'top-4 right-4'
      )}
      aria-live="polite"
      aria-atomic="true"
      style={{ pointerEvents: 'none' }}
    >
      <div className="pointer-events-auto w-full lg:w-auto">
        <Toast {...currentToast} onClose={() => onClose(currentToast.id)} />
      </div>
    </div>
  )
}

// Toast context for global access
interface ToastContextType {
  toasts: Array<ToastProps & { id: string }>
  toast: (props: Omit<ToastProps, 'id' | 'onClose'> & { onClose?: () => void }) => string
  dismiss: (id: string) => void
}

const ToastContext = React.createContext<ToastContextType | undefined>(undefined)

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<Array<ToastProps & { id: string }>>([])

  const toast = React.useCallback((props: Omit<ToastProps, 'id' | 'onClose'>) => {
    const id = Math.random().toString(36).substring(2, 9)

    // Deduplicate: if same message exists, don't add another
    const isDuplicate = toasts.some(
      t => t.title === props.title && t.description === props.description && t.variant === props.variant
    )
    if (isDuplicate) return ''

    // Default durations per variant
    const defaultDurations = {
      success: 2500,
      error: 5000,
      warning: 4000,
      default: 4000,
    }
    const duration = props.duration ?? defaultDurations[props.variant ?? 'default']

    const newToast = { ...props, id, onClose: () => {} }

    setToasts(prev => [...prev.slice(-0), newToast]) // Keep only one toast (replace)

    // Auto-dismiss timer
    if (duration > 0) {
      setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id))
      }, duration)
    }

    return id
  }, [toasts])

  const dismiss = React.useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id))
  }, [])

  return (
    <ToastContext.Provider value={{ toasts, toast, dismiss }}>
      {children}
      <Toaster toasts={toasts} onClose={dismiss} />
    </ToastContext.Provider>
  )
}

export function useToast() {
  const context = React.useContext(ToastContext)
  if (!context) {
    throw new Error('useToast must be used within a ToastProvider')
  }
  return context
}