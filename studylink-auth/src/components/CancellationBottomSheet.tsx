'use client'

import { useState, useEffect } from 'react'
import { X, Loader2, AlertCircle, CheckCircle, XCircle } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { api, ApiError } from '@/services/api'
import { Session } from '@/services/sessionService'
import { TutorRequest } from '@/services/requestService'
import { cn } from '@/utils'

const MAX_CUSTOM_REASON_LENGTH = 255

type RequestType = 'pending' | 'accepted'
type RequestData = Session | TutorRequest

interface CancellationBottomSheetProps {
  request: RequestData | null
  requestType: RequestType
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
}

const CANCEL_REASONS_PENDING = [
  'I found another tutor',
  'I no longer need tutoring',
  'My schedule has changed',
  'I selected the wrong tutor',
  'Other',
] as const

const CANCEL_REASONS_ACCEPTED = [
  'I can no longer attend',
  'My schedule has changed',
  'I found another tutor',
  'I no longer need tutoring',
  'Personal reasons',
  'Other',
] as const

const cancelSchema = z.object({
  reason: z.string().min(1, 'Please select a cancellation reason'),
  customReason: z.string().max(MAX_CUSTOM_REASON_LENGTH, `Reason must be ${MAX_CUSTOM_REASON_LENGTH} characters or less`).optional(),
}).refine((data) => {
  if (data.reason === 'Other' && !data.customReason?.trim()) {
    return false
  }
  return true
}, {
  message: 'Please provide a reason when selecting "Other"',
  path: ['customReason'],
})

type CancelFormData = z.infer<typeof cancelSchema>

const getCancelReasons = (type: RequestType) => type === 'pending' ? CANCEL_REASONS_PENDING : CANCEL_REASONS_ACCEPTED

// Both Session and TutorRequest have the same subject/tutor structure
const getSubjectName = (request: RequestData) => request.subject
const getTutorName = (request: RequestData) => request.tutor.fullName
const getRequestId = (request: RequestData) => request.id

export function CancellationBottomSheet({ request, requestType, isOpen, onClose, onSuccess }: CancellationBottomSheetProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitSuccess, setSubmitSuccess] = useState(false)

  const cancelReasons = getCancelReasons(requestType)

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<CancelFormData>({
    resolver: zodResolver(cancelSchema),
    defaultValues: { reason: '', customReason: '' },
  })

  const selectedReason = watch('reason')
  const customReason = watch('customReason') ?? ''
  const showCustomReason = selectedReason === 'Other'
  const customReasonLength = customReason.length

  // Reset form when request changes
  useEffect(() => {
    if (request) {
      setValue('reason', '')
      setValue('customReason', '')
      setSubmitError(null)
      setSubmitSuccess(false)
    }
  }, [request, requestType, setValue])

  const onSubmit = async (data: CancelFormData) => {
    if (!request) return

    setIsSubmitting(true)
    setSubmitError(null)

    try {
      const requestId = getRequestId(request)
      const finalReason = data.reason === 'Other' ? (data.customReason ?? '').trim() : data.reason

      // Use the sessions API for cancellation (works for both pending and accepted)
      // The backend PATCH /api/sessions/:id handles status changes
      await api.patch<{ session: Session; message: string }>(`/sessions/${requestId}`, {
        status: 'Cancelled',
        rejectionReason: finalReason,
      })

      setSubmitSuccess(true)
      setTimeout(() => {
        onSuccess()
        onClose()
      }, 1500)
    } catch (error) {
      if (error instanceof ApiError) {
        if (error.errors) {
          const messages = Object.values(error.errors).flat()
          setSubmitError(messages.join(', '))
        } else {
          setSubmitError(error.message)
        }
      } else {
        setSubmitError('Failed to cancel request. Please try again.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen || !request) return null

  const subjectName = getSubjectName(request)
  const tutorName = getTutorName(request)

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="cancel-sheet-title">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Bottom Sheet */}
      <div className="fixed bottom-0 left-0 right-0 bg-sl-bg-card rounded-t-2xl shadow-xl transform transition-transform duration-300 ease-out animate-slide-up max-h-[90vh] flex flex-col">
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
            onClick={onClose}
            disabled={isSubmitting || submitSuccess}
            className="p-2 text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary rounded-lg transition-colors disabled:opacity-50"
            aria-label="Close cancellation sheet"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Session Info */}
          <div className="bg-sl-bg-secondary rounded-xl p-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-sl-error/10 flex items-center justify-center">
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
                  ? 'This will cancel your pending request and notify the tutor.'
                  : 'This will cancel the confirmed session and notify the tutor.'}
              </p>
              <p>Please select a reason for cancellation. This will be shared with the tutor.</p>
            </div>
          </div>

          {/* Reason Selection */}
          <div>
            <label className="block text-sm font-medium text-sl-text-primary mb-3">
              Cancellation Reason <span className="text-sl-error">*</span>
            </label>
            <div className="space-y-2" role="radiogroup" aria-label="Cancellation reason">
              {cancelReasons.map((reason) => (
                <button
                  key={reason}
                  type="button"
                  onClick={() => {
                    setValue('reason', reason)
                    if (reason !== 'Other') {
                      setValue('customReason', '')
                    }
                  }}
                  className={cn(
                    'w-full px-4 py-3 text-left rounded-xl border transition-all duration-150',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary',
                    selectedReason === reason
                      ? 'border-sl-accent-primary bg-sl-accent-primary/5 text-sl-text-primary'
                      : 'border-sl-border bg-sl-bg-input text-sl-text-primary hover:border-sl-accent-primary/50 hover:bg-sl-accent-primary/5'
                  )}
                  role="radio"
                  aria-checked={selectedReason === reason}
                >
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      'w-5 h-5 rounded border-2 flex items-center justify-center flex-shrink-0 transition-colors',
                      selectedReason === reason
                        ? 'border-sl-accent-primary bg-sl-accent-primary'
                        : 'border-sl-border'
                    )}>
                      {selectedReason === reason && <CheckCircle className="w-3 h-3 text-white" />}
                    </div>
                    <span className="text-sm">{reason}</span>
                  </div>
                </button>
              ))}
            </div>
            {errors.reason && (
              <p className="mt-2 text-sm text-red-500" role="alert">{errors.reason.message}</p>
            )}
          </div>

          {/* Custom Reason Field */}
          {showCustomReason && (
            <div>
              <label htmlFor="custom-cancel-reason" className="block text-sm font-medium text-sl-text-primary mb-2">
                Please specify your reason
              </label>
              <textarea
                id="custom-cancel-reason"
                {...register('customReason')}
                rows={3}
                className={cn(
                  'w-full px-4 py-3 text-sm text-sl-text-primary bg-sl-bg-input border rounded-xl',
                  'placeholder:text-sl-text-muted',
                  'focus:outline-none focus:ring-2 focus:ring-sl-accent-primary focus:border-transparent',
                  'disabled:opacity-50 disabled:cursor-not-allowed',
                  'resize-y min-h-[80px] max-h-[120px]'
                )}
                placeholder="Enter your specific reason..."
                maxLength={MAX_CUSTOM_REASON_LENGTH}
                disabled={isSubmitting || submitSuccess}
                aria-describedby="custom-reason-counter"
              />
              <div className="flex justify-between items-center mt-2">
                {errors.customReason && (
                  <p className="text-sm text-red-500" role="alert">{errors.customReason.message}</p>
                )}
                <p id="custom-reason-counter" className={cn(
                  'text-xs font-medium transition-colors',
                  customReasonLength > MAX_CUSTOM_REASON_LENGTH * 0.9 ? 'text-sl-accent-primary' : 'text-sl-text-muted'
                )}>
                  {customReasonLength}/{MAX_CUSTOM_REASON_LENGTH}
                </p>
              </div>
            </div>
          )}

          {/* Error Message */}
          {submitError && (
            <div className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-500 text-sm" role="alert">
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Success Message */}
          {submitSuccess && (
            <div className="flex items-center gap-2 p-3 bg-green-500/10 border border-green-500/20 rounded-lg text-green-500 text-sm" role="status">
              <CheckCircle className="w-4 h-4 flex-shrink-0" />
              <span>{requestType === 'pending' ? 'Request cancelled successfully!' : 'Session cancelled successfully!'}</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 pb-4 sm:pb-6 pt-2 border-t border-sl-border">
          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting || submitSuccess}
              className={cn(
                'flex-1 py-3.5 px-6 rounded-xl font-semibold text-sm sm:text-base transition-all duration-200',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card',
                'active:scale-[0.98]',
                isSubmitting || submitSuccess
                  ? 'bg-sl-border text-sl-text-muted cursor-not-allowed'
                  : 'bg-sl-bg-secondary text-sl-text-primary border border-sl-border hover:bg-sl-bg-input hover:border-sl-accent-primary/50'
              )}
            >
              Keep {requestType === 'pending' ? 'Request' : 'Session'}
            </button>
            <button
              type="button"
              onClick={handleSubmit(onSubmit)}
              disabled={isSubmitting || submitSuccess || !selectedReason || (showCustomReason && !customReason.trim())}
              className={cn(
                'flex-1 py-3.5 px-6 rounded-xl font-semibold text-sm sm:text-base transition-all duration-200',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-error focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card',
                'active:scale-[0.98]',
                isSubmitting || submitSuccess || !selectedReason || (showCustomReason && !customReason.trim())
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

// Add slide-up animation
const style = document.createElement('style')
style.textContent = `
  @keyframes slide-up {
    from {
      transform: translateY(100%);
      opacity: 0;
    }
    to {
      transform: translateY(0);
      opacity: 1;
    }
  }
  .animate-slide-up {
    animation: slide-up 0.3s ease-out forwards;
  }
`
if (typeof document !== 'undefined' && !document.querySelector('#cancellation-sheet-styles')) {
  style.id = 'cancellation-sheet-styles'
  document.head.appendChild(style)
}