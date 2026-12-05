'use client'

import { useState, useEffect, useRef, useCallback } from 'react'
import { Loader2, AlertCircle, CheckCircle, XCircle, Check } from 'lucide-react'
import { useForm, Controller } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { api, ApiError } from '@/services/api'
import { Session } from '@/services/sessionService'
import { TutorRequest } from '@/services/requestService'
import { cn } from '@/utils'
import { useToast } from '@/components/ui/toaster'
import {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'

const MAX_CUSTOM_REASON_LENGTH = 300
const MIN_CUSTOM_REASON_LENGTH = 5

const PREDEFINED_REASONS_ACCEPTED = [
  'Emergency',
  'Schedule conflict',
  'Health reason',
  'Other',
] as const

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

const getSubjectName = (request: RequestData) => request.subject
const getTutorName = (request: RequestData) => request.tutor?.fullName ?? ''
const getRequestId = (request: RequestData) => request.id

const sanitizeHtml = (input: string): string => input.replace(/<[^>]*>/g, '')

interface CancellationDialogProps {
  request: RequestData | null
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
}

export function CancellationDialog({
  request,
  isOpen,
  onClose,
  onSuccess,
}: CancellationDialogProps) {
  const { toast } = useToast()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitSuccess, setSubmitSuccess] = useState(false)
  const customReasonRef = useRef<HTMLTextAreaElement | null>(null)
  const isMountedRef = useRef(true)

  const cancelReasons = PREDEFINED_REASONS_ACCEPTED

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
  }, [request, setValue])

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
          title: 'Session cancelled',
          description: 'The session has been cancelled. The other participant has been notified.',
          variant: 'success',
        })

        // Close dialog and trigger refresh after short delay
        setTimeout(() => {
          if (isMountedRef.current) {
            onSuccess()
            onClose()
          }
        }, 500)
      } catch (error) {
        console.error('[CancellationDialog] Cancel error:', error)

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
    [request, onSuccess, onClose, toast, isSubmitting]
  )

  if (!isOpen || !request) return null

  const subjectName = getSubjectName(request)
  const tutorName = getTutorName(request)

  // Check if session has already started (client-side check for Accepted)
  const isSessionStarted = request.scheduledAt
    ? new Date() >= new Date(request.scheduledAt)
    : false

  const isLocked = isSubmitting || submitSuccess
  const isConfirmDisabled =
    isLocked || !selectedReason || (showCustomReason && !customReason.trim()) || isSessionStarted

  return (
    <Dialog open={isOpen} onOpenChange={onClose}>
      <DialogPortal>
        <DialogOverlay />
        <DialogContent className="max-w-md max-h-[90vh] p-0 overflow-hidden">
          {/* Header */}
          <DialogHeader className="p-4 sm:p-6 pb-0">
            <DialogTitle className="text-lg font-semibold text-sl-text-primary">
              Cancel Session
            </DialogTitle>
            <DialogDescription className="mt-1">
              {subjectName}
              {tutorName && <span className="text-sl-text-secondary"> · With {tutorName}</span>}
            </DialogDescription>
          </DialogHeader>

          {/* Content - scrollable */}
          <div className="px-4 sm:px-6 pb-4 overflow-y-auto">
            {/* Warning Message */}
            <div className="flex items-start gap-3 p-3 bg-sl-warning/10 border border-sl-warning/20 rounded-lg mb-4">
              <AlertCircle className="w-5 h-5 text-sl-warning flex-shrink-0 mt-0.5" />
              <div className="text-sm text-sl-text-secondary">
                <p className="font-medium text-sl-text-primary mb-1">
                  This will cancel the confirmed session and notify the other participant.
                </p>
                <p>Please select a reason for cancellation. This will be shared with them.</p>
              </div>
            </div>

            {/* Session Already Started Error */}
            {isSessionStarted && (
              <div
                className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-500 text-sm mb-4"
                role="alert"
              >
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>This session has already started. Ask your tutor to mark it as done.</span>
              </div>
            )}

            {/* Reason Selection */}
            <div className="mb-4">
              <span
                id="cancel-reason-label"
                className="block text-sm font-medium text-sl-text-primary mb-3"
              >
                Cancellation Reason <span className="text-sl-error">*</span>
              </span>
              <div className="space-y-2" role="radiogroup" aria-labelledby="cancel-reason-label">
                {cancelReasons.map((reason) => (
                  <button
                    key={reason}
                    type="button"
                    role="radio"
                    aria-checked={selectedReason === reason}
                    disabled={isLocked || isSessionStarted}
                    onClick={() =>
                      setValue('reason', reason, { shouldValidate: true, shouldDirty: true })
                    }
                    className={cn(
                      'flex w-full min-h-[56px] items-center gap-3 px-4 py-3 text-left rounded-xl border transition-all duration-150 select-none',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card',
                      selectedReason === reason
                        ? 'border-sl-accent-primary bg-sl-accent-primary/5 text-sl-text-primary'
                        : 'border-sl-border bg-sl-bg-input text-sl-text-primary hover:border-sl-accent-primary/50 hover:bg-sl-accent-primary/5 active:bg-sl-accent-primary/10',
                      (isLocked || isSessionStarted) && 'opacity-50 cursor-not-allowed'
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cn(
                        'flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2 transition-colors',
                        selectedReason === reason ? 'border-sl-accent-primary bg-sl-accent-primary' : 'border-sl-border'
                      )}
                    >
                      {selectedReason === reason && (
                        <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />
                      )}
                    </span>
                    <span className="min-w-0 flex-1 text-sm leading-relaxed">{reason}</span>
                  </button>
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
              <div className="mb-4">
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
                className="flex items-center gap-2 p-3 bg-red-500/10 border border-red-500/20 rounded-lg text-red-500 text-sm mb-4"
                role="alert"
              >
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{submitError}</span>
              </div>
            )}

            {/* Success Message */}
            {submitSuccess && (
              <div
                className="flex items-center gap-2 p-3 bg-green-500/10 border border-green-500/20 rounded-lg text-green-500 text-sm mb-4"
                role="status"
              >
                <CheckCircle className="w-4 h-4 flex-shrink-0" />
                <span>Session cancelled successfully!</span>
              </div>
            )}
          </div>

          {/* Footer Actions */}
          <DialogFooter className="p-4 sm:p-6 pt-0 border-t border-sl-border">
            <div className="flex gap-3 w-full">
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
                Keep Session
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
                    Cancel Session
                  </span>
                )}
              </button>
            </div>
          </DialogFooter>
        </DialogContent>
      </DialogPortal>
    </Dialog>
  )
}