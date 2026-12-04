'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { X, Loader2, AlertCircle, CheckCircle, XCircle, Check } from 'lucide-react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { api, ApiError } from '@/services/api'
import { Session } from '@/services/sessionService'
import { TutorRequest } from '@/services/requestService'
import { cn } from '@/utils'
import { useToast } from '@/components/ui/toaster'

// Radio card: a real <button role="radio"> so it is a proper block element.
// (The old <label> was display:inline, which broke width, min-height, border
// and background on mobile and caused the stretched "blob" shapes.)
function RadioCard({
  children,
  selected,
  disabled,
  onClick,
  className,
}: {
  children: React.ReactNode
  selected: boolean
  disabled?: boolean
  onClick?: () => void
  className?: string
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'flex w-full min-h-[56px] items-center gap-3 px-4 py-3 text-left rounded-xl border transition-all duration-150 select-none',
        'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card',
        selected
          ? 'border-sl-accent-primary bg-sl-accent-primary/5 text-sl-text-primary'
          : 'border-sl-border bg-sl-bg-input text-sl-text-primary hover:border-sl-accent-primary/50 hover:bg-sl-accent-primary/5 active:bg-sl-accent-primary/10',
        disabled && 'opacity-50 cursor-not-allowed',
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2 transition-colors',
          selected ? 'border-sl-accent-primary bg-sl-accent-primary' : 'border-sl-border'
        )}
      >
        {selected && <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />}
      </span>
      <span className="min-w-0 flex-1 text-sm leading-relaxed">{children}</span>
    </button>
  )
}

const MAX_CUSTOM_REASON_LENGTH = 300
const MIN_CUSTOM_REASON_LENGTH = 5

const PREDEFINED_REASONS_PENDING = [
  'I found another tutor',
  'I no longer need tutoring',
  'My schedule has changed',
  'I selected the wrong tutor',
  'Other',
] as const

const PREDEFINED_REASONS_ACCEPTED = [
  'I can no longer attend',
  'My schedule has changed',
  'I found another tutor',
  'I no longer need tutoring',
  'Personal reasons',
  'Other',
] as const

type RequestType = 'pending' | 'accepted'
type RequestData = Session | TutorRequest

const cancelSchema = z
  .object({
    reason: z.string().min(1, 'Please select a cancellation reason'),
    customReason: z
      .string()
      .max(MAX_CUSTOM_REASON_LENGTH, `Reason must be ${MAX_CUSTOM_REASON_LENGTH} characters or less`)
      .optional(),
  })
  .refine(
    (data) => {
      if (data.reason === 'Other' && !data.customReason?.trim()) {
        return false
      }
      const trimmed = data.customReason?.trim()
      if (data.reason === 'Other' && trimmed && trimmed.length < MIN_CUSTOM_REASON_LENGTH) {
        return false
      }
      return true
    },
    {
      message: `Please provide a reason (${MIN_CUSTOM_REASON_LENGTH}-${MAX_CUSTOM_REASON_LENGTH} characters) when selecting "Other"`,
      path: ['customReason'],
    }
  )

type CancelFormData = z.infer<typeof cancelSchema>

const getCancelReasons = (type: RequestType): readonly string[] =>
  type === 'pending' ? PREDEFINED_REASONS_PENDING : PREDEFINED_REASONS_ACCEPTED

const getSubjectName = (request: RequestData) => request.subject
const getTutorName = (request: RequestData) => request.tutor.fullName
const getRequestId = (request: RequestData) => request.id

const sanitizeHtml = (input: string): string => input.replace(/<[^>]*>/g, '')

interface CancellationBottomSheetProps {
  request: RequestData | null
  requestType: RequestType
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
}

export function CancellationBottomSheet({
  request,
  requestType,
  isOpen,
  onClose,
  onSuccess,
}: CancellationBottomSheetProps) {
  const { toast } = useToast()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitSuccess, setSubmitSuccess] = useState(false)
  const customReasonRef = useRef<HTMLTextAreaElement | null>(null)
  const isMountedRef = useRef(true)
  const sheetRef = useRef<HTMLDivElement>(null)
  const keyboardOpenRef = useRef(false)

  const cancelReasons = getCancelReasons(requestType)

  // Handle virtual keyboard on mobile - adjust sheet max-height so footer stays accessible
  useEffect(() => {
    if (typeof window === 'undefined') return
    const vp = window.visualViewport
    if (!vp) return

    const handleViewportChange = () => {
      const viewport = window.visualViewport
      if (!viewport) return
      const keyboardHeight = window.innerHeight - viewport.height
      const isKeyboardOpen = keyboardHeight > 150 // threshold to detect keyboard

      if (isKeyboardOpen && !keyboardOpenRef.current) {
        keyboardOpenRef.current = true
        if (sheetRef.current) {
          sheetRef.current.style.maxHeight = `calc(100vh - ${keyboardHeight}px)`
        }
      } else if (!isKeyboardOpen && keyboardOpenRef.current) {
        keyboardOpenRef.current = false
        if (sheetRef.current) {
          sheetRef.current.style.maxHeight = '90vh'
        }
      }
    }

    vp.addEventListener('resize', handleViewportChange)
    vp.addEventListener('scroll', handleViewportChange)

    return () => {
      vp.removeEventListener('resize', handleViewportChange)
      vp.removeEventListener('scroll', handleViewportChange)
      if (sheetRef.current) {
        sheetRef.current.style.maxHeight = ''
      }
    }
  }, [])

  const {
    handleSubmit,
    setValue,
    watch,
    control,
    formState: { errors },
  } = useForm<CancelFormData>({
    resolver: zodResolver(cancelSchema),
    defaultValues: { reason: '', customReason: '' },
    mode: 'onChange',
  })

  const selectedReason = watch('reason')
  const customReason = watch('customReason') ?? ''
  const showCustomReason = selectedReason === 'Other'
  const customReasonLength = customReason.length

  // Auto-focus custom reason textarea when "Other" is selected
  useEffect(() => {
    if (!showCustomReason) return
    const timer = setTimeout(() => {
      customReasonRef.current?.focus({ preventScroll: true })
    }, 100)
    return () => clearTimeout(timer)
  }, [showCustomReason])

  // Reset form when request changes
  useEffect(() => {
    if (request) {
      setValue('reason', '')
      setValue('customReason', '')
      setSubmitError(null)
      setSubmitSuccess(false)
    }
  }, [request, requestType, setValue])

  // Cleanup on unmount
  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
    }
  }, [])

  const onSubmit = useCallback(
    async (data: CancelFormData) => {
      if (!request || isSubmitting) return

      setIsSubmitting(true)
      setSubmitError(null)

      try {
        const requestId = getRequestId(request)
        const finalReason =
          data.reason === 'Other' ? sanitizeHtml(data.customReason ?? '').trim() : data.reason

        await api.post<{ session: Session; message: string }>(`/sessions/${requestId}/cancel`, {
          reason: finalReason,
        })

        setSubmitSuccess(true)

        toast({
          title: requestType === 'pending' ? 'Request withdrawn' : 'Session cancelled',
          description:
            requestType === 'pending'
              ? 'Your request has been withdrawn. The tutor has been notified.'
              : 'The session has been cancelled. The tutor has been notified.',
          variant: 'success',
        })

        // Close sheet and trigger refresh after short delay
        setTimeout(() => {
          if (isMountedRef.current) {
            onSuccess()
            onClose()
          }
        }, 500)
      } catch (error) {
        console.error('[CancellationBottomSheet] Cancel error:', error)

        if (error instanceof ApiError) {
          if (error.errors) {
            const messages = Object.values(error.errors).flat()
            setSubmitError(messages.join(', '))
          } else {
            setSubmitError(error.message)
          }
        } else {
          setSubmitError('Failed to cancel. Please try again.')
        }
      } finally {
        if (isMountedRef.current) {
          setIsSubmitting(false)
        }
      }
    },
    [request, requestType, onSuccess, onClose, toast, isSubmitting]
  )

  if (!isOpen || !request) return null

  const subjectName = getSubjectName(request)
  const tutorName = getTutorName(request)

  // Check if session has already started (client-side check for Accepted)
  const isSessionStarted =
    requestType === 'accepted' && request.scheduledAt
      ? new Date() >= new Date(request.scheduledAt)
      : false

  const isLocked = isSubmitting || submitSuccess
  const isConfirmDisabled =
    isLocked || !selectedReason || (showCustomReason && !customReason.trim()) || isSessionStarted

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="cancel-sheet-title">
      {/* Backdrop - click to close only when not submitting */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
        onClick={() => !isLocked && onClose()}
        aria-hidden="true"
      />

      {/* Bottom Sheet */}
      <div
        ref={sheetRef}
        className="fixed bottom-0 left-0 right-0 bg-sl-bg-card rounded-t-2xl shadow-xl animate-slide-up max-h-[90vh] flex flex-col"
      >
        {/* Handle */}
        <div className="flex items-center justify-center pt-3 pb-1">
          <div className="w-10 h-1 bg-sl-border rounded-full" />
        </div>

        {/* Header */}
        <div className="px-4 sm:px-6 pb-3 border-b border-sl-border flex items-center justify-between">
          <h2 id="cancel-sheet-title" className="text-lg sm:text-xl font-semibold text-sl-text-primary">
            {requestType === 'pending' ? 'Cancel Request' : 'Cancel Session'}
          </h2>
          <button
            type="button"
            onClick={() => !isLocked && onClose()}
            disabled={isLocked}
            className="p-2 text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary rounded-lg transition-colors disabled:opacity-50"
            aria-label="Close cancellation sheet"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content - the ONLY scroll container */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6 pb-4">
          {/* Session Info */}
          <div className="bg-sl-bg-secondary rounded-xl p-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 shrink-0 rounded-xl bg-sl-error/10 flex items-center justify-center">
                <XCircle className="w-6 h-6 text-sl-error" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sl-text-primary truncate">{subjectName}</p>
                {tutorName && (
                  <p className="text-sm text-sl-text-secondary truncate">With {tutorName}</p>
                )}
              </div>
            </div>
          </div>

          {/* Warning Message */}
          <div className="flex items-start gap-3 p-3 bg-sl-warning/10 border border-sl-warning/20 rounded-lg">
            <AlertCircle className="w-5 h-5 text-sl-warning flex-shrink-0 mt-0.5" />
            <div className="text-sm text-sl-text-secondary">
              <p className="font-medium text-sl-text-primary mb-1">
                {requestType === 'pending'
                  ? 'This will withdraw your request. The tutor will be notified.'
                  : 'This will cancel the confirmed session and notify the tutor.'}
              </p>
              <p>Please select a reason for cancellation. This will be shared with the tutor.</p>
            </div>
          </div>

          {/* Session Already Started Error (for Accepted) */}
          {isSessionStarted && (
            <div
              className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-500 text-sm"
              role="alert"
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>This session has already started. Ask your tutor to mark it as done.</span>
            </div>
          )}

          {/* Reason Selection */}
          <div>
            <span
              id="cancel-reason-label"
              className="block text-sm font-medium text-sl-text-primary mb-3"
            >
              Cancellation Reason <span className="text-sl-error">*</span>
            </span>
            <div className="space-y-2" role="radiogroup" aria-labelledby="cancel-reason-label">
              {cancelReasons.map((reason) => (
                <RadioCard
                  key={reason}
                  selected={selectedReason === reason}
                  disabled={isLocked || isSessionStarted}
                  onClick={() =>
                    setValue('reason', reason, { shouldValidate: true, shouldDirty: true })
                  }
                >
                  {reason}
                </RadioCard>
              ))}
            </div>
            {errors.reason && (
              <p className="mt-2 text-sm text-red-500" role="alert">
                {errors.reason.message}
              </p>
            )}
          </div>

          {/* Custom Reason Field */}
          {showCustomReason && (
            <div>
              <label
                htmlFor="custom-cancel-reason"
                className="block text-sm font-medium text-sl-text-primary mb-2"
              >
                Please specify your reason
              </label>
              <Controller
                name="customReason"
                control={control}
                render={({ field }) => {
                  const { ref: fieldRef, ...rest } = field
                  return (
                    <textarea
                      id="custom-cancel-reason"
                      ref={(el) => {
                        customReasonRef.current = el
                        fieldRef(el)
                      }}
                      {...rest}
                      onChange={(e) => field.onChange(sanitizeHtml(e.target.value))}
                      rows={3}
                      className={cn(
                        'w-full px-4 py-3 text-sm text-sl-text-primary bg-sl-bg-input border rounded-xl',
                        'placeholder:text-sl-text-muted',
                        'focus:outline-none focus:ring-2 focus:ring-sl-accent-primary focus:border-transparent',
                        'disabled:opacity-50 disabled:cursor-not-allowed',
                        'resize-y min-h-[80px] max-h-[120px]',
                        errors.customReason ? 'border-red-500' : 'border-sl-border'
                      )}
                      placeholder="Enter your specific reason..."
                      maxLength={MAX_CUSTOM_REASON_LENGTH}
                      disabled={isLocked || isSessionStarted}
                      aria-describedby="custom-reason-counter"
                    />
                  )
                }}
              />
              <div className="flex justify-between items-center mt-2">
                {errors.customReason ? (
                  <p className="text-sm text-red-500" role="alert">
                    {errors.customReason.message}
                  </p>
                ) : (
                  <span />
                )}
                <p
                  id="custom-reason-counter"
                  className={cn(
                    'text-xs font-medium transition-colors',
                    customReasonLength > MAX_CUSTOM_REASON_LENGTH * 0.9
                      ? 'text-sl-accent-primary'
                      : 'text-sl-text-muted'
                  )}
                >
                  {customReasonLength}/{MAX_CUSTOM_REASON_LENGTH}
                </p>
              </div>
            </div>
          )}

          {/* Error Message */}
          {submitError && (
            <div
              className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-500 text-sm"
              role="alert"
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Success Message */}
          {submitSuccess && (
            <div
              className="flex items-center gap-2 p-3 bg-green-500/10 border border-green-500/20 rounded-lg text-green-500 text-sm"
              role="status"
            >
              <CheckCircle className="w-4 h-4 flex-shrink-0" />
              <span>
                {requestType === 'pending'
                  ? 'Request cancelled successfully!'
                  : 'Session cancelled successfully!'}
              </span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 pb-4 sm:pb-6 pt-3 border-t border-sl-border bg-sl-bg-card rounded-b-2xl">
          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => !isLocked && onClose()}
              disabled={isLocked}
              className={cn(
                'flex-1 py-3.5 px-6 rounded-xl font-semibold text-sm sm:text-base transition-all duration-200',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card',
                'active:scale-[0.98]',
                isLocked
                  ? 'bg-sl-border text-sl-text-muted cursor-not-allowed'
                  : 'bg-sl-bg-secondary text-sl-text-primary border border-sl-border hover:bg-sl-bg-input hover:border-sl-accent-primary/50'
              )}
            >
              Keep {requestType === 'pending' ? 'Request' : 'Session'}
            </button>
            <button
              type="button"
              onClick={handleSubmit(onSubmit)}
              disabled={isConfirmDisabled}
              className={cn(
                'flex-1 py-3.5 px-6 rounded-xl font-semibold text-sm sm:text-base transition-all duration-200',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-error focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card',
                'active:scale-[0.98]',
                isConfirmDisabled
                  ? 'bg-sl-border text-sl-text-muted cursor-not-allowed'
                  : 'bg-sl-error text-white hover:bg-sl-error/90 hover:shadow-[0_0_12px_rgba(239,68,68,0.4)] hover:-translate-y-0.5'
              )}
            >
              {isSubmitting ? (
                <span className="flex items-center justify-center gap-2">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Cancelling...
                </span>
              ) : submitSuccess ? (
                <span className="flex items-center justify-center gap-2">
                  <CheckCircle className="w-4 h-4" />
                  Cancelled!
                </span>
              ) : (
                <span className="flex items-center justify-center gap-2">
                  <XCircle className="w-4 h-4" />
                  {requestType === 'pending' ? 'Cancel Request' : 'Cancel Session'}
                </span>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

// Slide-up animation (injected once, client-side only)
if (typeof document !== 'undefined' && !document.querySelector('#cancellation-sheet-styles')) {
  const style = document.createElement('style')
  style.id = 'cancellation-sheet-styles'
  style.textContent = `
    @keyframes slide-up {
      from { transform: translateY(100%); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }
    .animate-slide-up { animation: slide-up 0.3s ease-out forwards; }
    @media (prefers-reduced-motion: reduce) {
      .animate-slide-up { animation: none; }
    }
  `
  document.head.appendChild(style)
}