/**
 * Toast + Result Dialog system
 *
 * Two ways to show feedback, one API:
 *   toast({ title, description, variant })                      -> compact toast (minor feedback)
 *   toast({ display: 'dialog', title, description, variant })   -> centered box over a blurred
 *                                                                   background (important outcomes,
 *                                                                   e.g. "Cancellation successful")
 *
 * Toast: top-center on mobile (below the header), top-right on desktop.
 * Dialog: centered, blurred backdrop, animated icon, "Done" button.
 *         Closes with the button, Escape, or a tap on the backdrop.
 */

import * as React from 'react'
import { X } from 'lucide-react'
import { cn } from '@/utils'

type Variant = 'default' | 'success' | 'error' | 'warning'
type Display = 'toast' | 'dialog'

export interface ToastOptions {
  title?: string
  description?: string
  variant?: Variant
  /** 'toast' (default) = small banner, 'dialog' = centered box with blurred background */
  display?: Display
  /** Auto-dismiss in ms. 0 = stay until dismissed. Dialogs default to 0. */
  duration?: number
  /** Dialog button label. Default: "Done" */
  actionLabel?: string
  /** Called when the toast/dialog is dismissed */
  onClose?: () => void
}

interface ToastItem extends ToastOptions {
  id: string
  variant: Variant
  display: Display
  duration: number
}

/* -------------------------------------------------------------------------- */
/*  Animations (injected once, client-side only)                              */
/* -------------------------------------------------------------------------- */

if (typeof document !== 'undefined' && !document.querySelector('#sl-toast-styles')) {
  const style = document.createElement('style')
  style.id = 'sl-toast-styles'
  style.textContent = `
    @keyframes sl-fade-in { from { opacity: 0 } to { opacity: 1 } }
    @keyframes sl-pop-in {
      0% { opacity: 0; transform: scale(0.92) translateY(8px) }
      100% { opacity: 1; transform: none }
    }
    @keyframes sl-icon-pop {
      0% { transform: scale(0.5); opacity: 0 }
      60% { transform: scale(1.08); opacity: 1 }
      100% { transform: scale(1); opacity: 1 }
    }
    @keyframes sl-draw { to { stroke-dashoffset: 0 } }
    @keyframes sl-toast-in {
      from { opacity: 0; transform: translateY(-8px) }
      to { opacity: 1; transform: none }
    }
    @keyframes sl-shrink { from { transform: scaleX(1) } to { transform: scaleX(0) } }

    .sl-fade-in { animation: sl-fade-in 200ms ease-out both }
    .sl-pop-in { animation: sl-pop-in 240ms cubic-bezier(0.2, 0.9, 0.3, 1.1) both }
    .sl-icon-pop { animation: sl-icon-pop 420ms cubic-bezier(0.2, 0.9, 0.3, 1.2) 80ms both }
    .sl-toast-in { animation: sl-toast-in 200ms ease-out both }
    .sl-draw {
      stroke-dasharray: 1;
      stroke-dashoffset: 1;
      animation: sl-draw 420ms ease-out 180ms forwards;
    }
    .sl-draw-late { animation-duration: 340ms; animation-delay: 480ms }
    .sl-dot { opacity: 0; animation: sl-fade-in 160ms ease-out 600ms forwards }
    .sl-shrink { transform-origin: left; animation: sl-shrink linear forwards }

    @media (prefers-reduced-motion: reduce) {
      .sl-fade-in, .sl-pop-in, .sl-icon-pop, .sl-toast-in { animation: none }
      .sl-draw { animation: none; stroke-dashoffset: 0 }
      .sl-dot { animation: none; opacity: 1 }
      .sl-shrink { display: none }
    }
  `
  document.head.appendChild(style)
}

/* -------------------------------------------------------------------------- */
/*  Variant styling                                                           */
/* -------------------------------------------------------------------------- */

const VARIANT_STYLES: Record<
  Variant,
  { text: string; tint: string; button: string; bar: string; border: string }
> = {
  success: {
    text: 'text-sl-success',
    tint: 'bg-sl-success/10',
    button: 'bg-sl-success hover:bg-sl-success/90 focus-visible:ring-sl-success',
    bar: 'bg-sl-success',
    border: 'border-l-sl-success',
  },
  error: {
    text: 'text-sl-error',
    tint: 'bg-sl-error/10',
    button: 'bg-sl-error hover:bg-sl-error/90 focus-visible:ring-sl-error',
    bar: 'bg-sl-error',
    border: 'border-l-sl-error',
  },
  warning: {
    text: 'text-sl-warning',
    tint: 'bg-sl-warning/10',
    button: 'bg-sl-warning hover:bg-sl-warning/90 focus-visible:ring-sl-warning',
    bar: 'bg-sl-warning',
    border: 'border-l-sl-warning',
  },
  default: {
    text: 'text-sl-accent-primary',
    tint: 'bg-sl-accent-primary/10',
    button: 'bg-sl-accent-primary hover:bg-sl-accent-primary/90 focus-visible:ring-sl-accent-primary',
    bar: 'bg-sl-accent-primary',
    border: 'border-l-sl-accent-primary',
  },
}

/* -------------------------------------------------------------------------- */
/*  Icons                                                                     */
/* -------------------------------------------------------------------------- */

/** Static icon used inside compact toasts */
function ToastIcon({ variant }: { variant: Variant }) {
  return (
    <svg
      className={cn('h-5 w-5 shrink-0', VARIANT_STYLES[variant].text)}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="10" />
      {variant === 'success' && <path d="M7.5 12.5l3 3 6-6.5" />}
      {variant === 'error' && <path d="M9 9l6 6M15 9l-6 6" />}
      {variant === 'warning' && (
        <>
          <path d="M12 7.5v5.5" />
          <circle cx="12" cy="16.5" r="0.6" fill="currentColor" />
        </>
      )}
      {variant === 'default' && (
        <>
          <path d="M12 11v5" />
          <circle cx="12" cy="7.8" r="0.6" fill="currentColor" />
        </>
      )}
    </svg>
  )
}

/** Self-drawing icon used inside the result dialog */
function AnimatedIcon({ variant }: { variant: Variant }) {
  return (
    <svg
      className="sl-icon-pop h-10 w-10"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <circle className="sl-draw" cx="12" cy="12" r="10" pathLength={1} />
      {variant === 'success' && (
        <path className="sl-draw sl-draw-late" d="M7.5 12.5l3 3 6-6.5" pathLength={1} />
      )}
      {variant === 'error' && (
        <path className="sl-draw sl-draw-late" d="M9 9l6 6M15 9l-6 6" pathLength={1} />
      )}
      {variant === 'warning' && (
        <>
          <path className="sl-draw sl-draw-late" d="M12 7.5v5.5" pathLength={1} />
          <circle className="sl-dot" cx="12" cy="16.5" r="0.9" fill="currentColor" stroke="none" />
        </>
      )}
      {variant === 'default' && (
        <>
          <path className="sl-draw sl-draw-late" d="M12 11v5" pathLength={1} />
          <circle className="sl-dot" cx="12" cy="7.8" r="0.9" fill="currentColor" stroke="none" />
        </>
      )}
    </svg>
  )
}

/* -------------------------------------------------------------------------- */
/*  Compact toast                                                             */
/* -------------------------------------------------------------------------- */

function Toast({ item, onClose }: { item: ToastItem; onClose: () => void }) {
  const { title, description, variant, id } = item
  const isError = variant === 'error'

  return (
    <div
      className={cn(
        'sl-toast-in flex w-full items-start gap-3 rounded-xl border border-l-4 border-sl-border bg-sl-bg-card px-3 py-2.5 shadow-card',
        VARIANT_STYLES[variant].border
      )}
      role={isError ? 'alert' : 'status'}
      aria-live={isError ? 'assertive' : 'polite'}
      data-id={id}
    >
      <div className="mt-0.5 shrink-0">
        <ToastIcon variant={variant} />
      </div>
      <div className="min-w-0 flex-1">
        {title && <p className="truncate font-semibold text-sl-text-primary">{title}</p>}
        {description && (
          <p className="mt-0.5 line-clamp-2 text-sm text-sl-text-secondary">{description}</p>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        className="-mr-1 -mt-0.5 flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg p-1.5 text-sl-text-muted transition-colors hover:bg-sl-bg-input hover:text-sl-text-primary"
        aria-label="Dismiss"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Result dialog (centered box + blurred background)                         */
/* -------------------------------------------------------------------------- */

function ResultDialog({ item, onClose }: { item: ToastItem; onClose: () => void }) {
  const { id, title, description, variant, duration, actionLabel = 'Done' } = item
  const buttonRef = React.useRef<HTMLButtonElement>(null)
  const onCloseRef = React.useRef(onClose)
  onCloseRef.current = onClose

  const titleId = `sl-dialog-title-${id}`
  const descId = `sl-dialog-desc-${id}`
  const styles = VARIANT_STYLES[variant]

  // Focus the button, lock page scroll, close on Escape, restore focus afterwards
  React.useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    buttonRef.current?.focus()

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseRef.current()
      } else if (event.key === 'Tab') {
        // Single focusable element: keep focus inside the dialog
        event.preventDefault()
        buttonRef.current?.focus()
      }
    }
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('keydown', handleKeyDown)
      document.body.style.overflow = previousOverflow
      previouslyFocused?.focus?.()
    }
  }, [])

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
      {/* Blurred backdrop */}
      <div
        className="sl-fade-in absolute inset-0 bg-black/50 backdrop-blur-md"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Box */}
      <div
        role={variant === 'error' ? 'alertdialog' : 'dialog'}
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        aria-describedby={description ? descId : undefined}
        className="sl-pop-in relative w-full max-w-sm overflow-hidden rounded-2xl border border-sl-border bg-sl-bg-card px-6 pb-6 pt-8 text-center shadow-2xl"
      >
        <div
          className={cn(
            'mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full',
            styles.tint,
            styles.text
          )}
        >
          <AnimatedIcon variant={variant} />
        </div>

        {title && (
          <h2 id={titleId} className="text-xl font-semibold text-sl-text-primary">
            {title}
          </h2>
        )}
        {description && (
          <p id={descId} className="mt-2 text-sm leading-relaxed text-sl-text-secondary">
            {description}
          </p>
        )}

        <button
          ref={buttonRef}
          type="button"
          onClick={onClose}
          className={cn(
            'mt-6 w-full rounded-xl px-6 py-3.5 text-sm font-semibold text-white transition-all duration-150 sm:text-base',
            'active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card',
            styles.button
          )}
        >
          {actionLabel}
        </button>

        {/* Auto-close progress (only when a duration is set) */}
        {duration > 0 && (
          <div className="absolute inset-x-0 bottom-0 h-1 bg-sl-border/40" aria-hidden="true">
            <div
              className={cn('sl-shrink h-full', styles.bar)}
              style={{ animationDuration: `${duration}ms` }}
            />
          </div>
        )}
      </div>
    </div>
  )
}

/* -------------------------------------------------------------------------- */
/*  Toaster (renders the latest toast and the latest dialog)                  */
/* -------------------------------------------------------------------------- */

interface ToasterProps {
  toasts: ToastItem[]
  onClose: (id: string) => void
}

export function Toaster({ toasts, onClose }: ToasterProps) {
  const currentToast = [...toasts].reverse().find((t) => t.display === 'toast')
  const currentDialog = [...toasts].reverse().find((t) => t.display === 'dialog')

  return (
    <>
      {currentToast && (
        <div
          className={cn(
            'pointer-events-none fixed z-[80]',
            // Mobile: top-center below header with safe-area inset. Desktop (md+): top-right.
            'left-3 right-3 top-[calc(4rem+env(safe-area-inset-top))]',
            'md:left-auto md:right-4 md:top-4 md:w-96'
          )}
        >
          <div className="pointer-events-auto">
            <Toast key={currentToast.id} item={currentToast} onClose={() => onClose(currentToast.id)} />
          </div>
        </div>
      )}

      {currentDialog && (
        <ResultDialog
          key={currentDialog.id}
          item={currentDialog}
          onClose={() => onClose(currentDialog.id)}
        />
      )}
    </>
  )
}

/* -------------------------------------------------------------------------- */
/*  Context / provider / hook                                                 */
/* -------------------------------------------------------------------------- */

interface ToastContextType {
  toasts: ToastItem[]
  toast: (options: ToastOptions) => string
  dismiss: (id: string) => void
}

const ToastContext = React.createContext<ToastContextType | undefined>(undefined)

const DEFAULT_TOAST_DURATIONS: Record<Variant, number> = {
  success: 2500,
  error: 5000,
  warning: 4000,
  default: 4000,
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = React.useState<ToastItem[]>([])
  // Source of truth for reads inside callbacks (avoids stale closures)
  const toastsRef = React.useRef<ToastItem[]>([])
  const timersRef = React.useRef(new Map<string, ReturnType<typeof setTimeout>>())

  const commit = React.useCallback((next: ToastItem[]) => {
    toastsRef.current = next
    setToasts(next)
  }, [])

  const clearTimer = React.useCallback((id: string) => {
    const timer = timersRef.current.get(id)
    if (timer) {
      clearTimeout(timer)
      timersRef.current.delete(id)
    }
  }, [])

  const dismiss = React.useCallback(
    (id: string) => {
      clearTimer(id)
      const item = toastsRef.current.find((t) => t.id === id)
      if (!item) return
      commit(toastsRef.current.filter((t) => t.id !== id))
      item.onClose?.()
    },
    [clearTimer, commit]
  )

  const toast = React.useCallback(
    (options: ToastOptions) => {
      const display: Display = options.display ?? 'toast'
      const variant: Variant = options.variant ?? 'default'

      // Same message already on screen: don't stack a duplicate
      const duplicate = toastsRef.current.find(
        (t) =>
          t.display === display &&
          t.title === options.title &&
          t.description === options.description &&
          t.variant === variant
      )
      if (duplicate) return duplicate.id

      const id = Math.random().toString(36).substring(2, 9)
      const duration =
        options.duration ?? (display === 'dialog' ? 0 : DEFAULT_TOAST_DURATIONS[variant])

      const item: ToastItem = { ...options, id, display, variant, duration }

      // Keep one toast and one dialog at a time (new replaces old of the same kind)
      toastsRef.current.filter((t) => t.display === display).forEach((t) => clearTimer(t.id))
      commit([...toastsRef.current.filter((t) => t.display !== display), item])

      if (duration > 0) {
        timersRef.current.set(
          id,
          setTimeout(() => dismiss(id), duration)
        )
      }

      return id
    },
    [clearTimer, commit, dismiss]
  )

  // Clear pending timers on unmount
  React.useEffect(() => {
    const timers = timersRef.current
    return () => {
      timers.forEach((timer) => clearTimeout(timer))
      timers.clear()
    }
  }, [])

  const value = React.useMemo(() => ({ toasts, toast, dismiss }), [toasts, toast, dismiss])

  return (
    <ToastContext.Provider value={value}>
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