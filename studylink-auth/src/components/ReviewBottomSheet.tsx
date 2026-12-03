'use client'

import { useState, useEffect } from 'react'
import { X, Star, Send, Loader2, AlertCircle, CheckCircle } from 'lucide-react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { api, ApiError } from '@/services/api'
import { Session } from '@/services/sessionService'
import { cn } from '@/utils'

const MAX_COMMENT_LENGTH = 500

const reviewSchema = z.object({
  rating: z.number().min(1, 'Please select a rating').max(5),
  comment: z.string().max(MAX_COMMENT_LENGTH, `Comment must be ${MAX_COMMENT_LENGTH} characters or less`).optional(),
})

type ReviewFormData = z.infer<typeof reviewSchema>

interface ReviewBottomSheetProps {
  session: Session | null
  isOpen: boolean
  onClose: () => void
  onSuccess: () => void
}

export function ReviewBottomSheet({ session, isOpen, onClose, onSuccess }: ReviewBottomSheetProps) {
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [submitSuccess, setSubmitSuccess] = useState(false)

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<ReviewFormData>({
    resolver: zodResolver(reviewSchema),
    defaultValues: { rating: 0, comment: '' },
  })

  const comment = watch('comment')
  const commentLength = comment?.length || 0

  // Reset form when session changes
  useEffect(() => {
    if (session) {
      setValue('rating', 0)
      setValue('comment', '')
      setSubmitError(null)
      setSubmitSuccess(false)
    }
  }, [session, setValue])

  const handleStarClick = (rating: number) => {
    setValue('rating', rating)
  }

  const onSubmit = async (data: ReviewFormData) => {
    if (!session) return

    setIsSubmitting(true)
    setSubmitError(null)

    try {
      await api.post<{ rating: any; message: string }>(`/sessions/${session.id}/rate`, {
        score: data.rating,
        comment: data.comment || undefined,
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
        setSubmitError('Failed to submit review. Please try again.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!isOpen || !session) return null

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-labelledby="review-sheet-title">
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
          <h2 id="review-sheet-title" className="text-lg sm:text-xl font-semibold text-sl-text-primary">
            Rate Your Session
          </h2>
          <button
            onClick={onClose}
            disabled={isSubmitting || submitSuccess}
            className="p-2 text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary rounded-lg transition-colors disabled:opacity-50"
            aria-label="Close review sheet"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-6">
          {/* Session Info */}
          <div className="bg-sl-bg-secondary rounded-xl p-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-sl-accent-primary/10 flex items-center justify-center">
                <span className="text-xl font-bold text-sl-accent-primary">
                  {session.subject.charAt(0).toUpperCase()}
                </span>
              </div>
              <div className="flex-1 min-w-0">
                <p className="font-medium text-sl-text-primary truncate">{session.subject}</p>
                {session.topic && (
                  <p className="text-sm text-sl-text-secondary truncate">{session.topic}</p>
                )}
                <p className="text-xs text-sl-text-muted mt-1">
                  With {session.tutor.fullName} • {new Date(session.scheduledAt).toLocaleDateString()}
                </p>
              </div>
            </div>
          </div>

          {/* Star Rating */}
          <div>
            <label className="block text-sm font-medium text-sl-text-primary mb-3">
              Your Rating <span className="text-sl-accent-primary">*</span>
            </label>
            <div className="flex items-center justify-center gap-2 sm:gap-3" role="radiogroup" aria-label="Star rating">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => handleStarClick(star)}
                  className="p-1 -ml-1 transition-transform hover:scale-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary rounded"
                  aria-label={`${star} star${star > 1 ? 's' : ''}`}
                  role="radio"
                  aria-checked={watch('rating') === star}
                >
                  <Star
                    className={cn(
                      'w-9 h-9 sm:w-10 sm:h-10 transition-colors',
                      watch('rating') >= star
                        ? 'fill-yellow-400 text-yellow-400'
                        : 'text-sl-border'
                    )}
                    fill="currentColor"
                  />
                </button>
              ))}
            </div>
            {errors.rating && (
              <p className="mt-2 text-center text-sm text-red-500" role="alert">{errors.rating.message}</p>
            )}
            <p className="mt-2 text-center text-sm text-sl-text-secondary">
              {watch('rating') > 0 ? `Rated ${watch('rating')} out of 5 stars` : 'Tap a star to rate'}
            </p>
          </div>

          {/* Comment */}
          <div>
            <label htmlFor="review-comment" className="block text-sm font-medium text-sl-text-primary mb-2">
              Your Feedback (Optional)
            </label>
            <textarea
              id="review-comment"
              {...register('comment')}
              rows={4}
              className={cn(
                'w-full px-4 py-3 text-sm text-sl-text-primary bg-sl-bg-input border rounded-xl',
                'placeholder:text-sl-text-muted',
                'focus:outline-none focus:ring-2 focus:ring-sl-accent-primary focus:border-transparent',
                'disabled:opacity-50 disabled:cursor-not-allowed',
                'resize-y min-h-[100px] max-h-[150px]'
              )}
              placeholder="Share your experience... (optional)"
              maxLength={MAX_COMMENT_LENGTH}
              disabled={isSubmitting || submitSuccess}
              aria-describedby="comment-counter"
            />
            <div className="flex justify-between items-center mt-2">
              {errors.comment && (
                <p className="text-sm text-red-500" role="alert">{errors.comment.message}</p>
              )}
              <p id="comment-counter" className={cn(
                'text-xs font-medium transition-colors',
                commentLength > MAX_COMMENT_LENGTH * 0.9 ? 'text-sl-accent-primary' : 'text-sl-text-muted'
              )}>
                {commentLength}/{MAX_COMMENT_LENGTH}
              </p>
            </div>
          </div>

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
              <span>Thank you for your review!</span>
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="px-4 sm:px-6 pb-4 sm:pb-6 pt-2 border-t border-sl-border">
          <button
            type="button"
            onClick={handleSubmit(onSubmit)}
            disabled={isSubmitting || submitSuccess || watch('rating') === 0}
            className={cn(
              'w-full py-3.5 px-6 rounded-xl font-semibold text-sm sm:text-base transition-all duration-200',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card',
              'active:scale-[0.98]',
              isSubmitting || submitSuccess || watch('rating') === 0
                ? 'bg-sl-border text-sl-text-muted cursor-not-allowed'
                : 'bg-sl-accent-primary text-white hover:bg-sl-accent-primary/90 hover:shadow-glow-primary hover:-translate-y-0.5'
            )}
          >
            {isSubmitting ? (
              <span className="flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                Submitting...
              </span>
            ) : submitSuccess ? (
              <span className="flex items-center justify-center gap-2">
                <CheckCircle className="w-4 h-4" />
                Submitted!
              </span>
            ) : (
              <span className="flex items-center justify-center gap-2">
                <Send className="w-4 h-4" />
                Submit Review
              </span>
            )}
          </button>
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
if (typeof document !== 'undefined' && !document.querySelector('#review-sheet-styles')) {
  style.id = 'review-sheet-styles'
  document.head.appendChild(style)
}