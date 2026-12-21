/**
 * Forgot Password Page
 * Request password reset link via email
 * NFR-004 NFR-005 NFR-011 references
 */

import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Mail, Lock, ArrowLeft, CheckCircle, AlertCircle, Send, CheckCheck } from 'lucide-react'
import { forgotPasswordSchema, type ForgotPasswordFormData } from '@/utils/validation'
import { forgotPassword } from '@/services/authService'
import { useToast } from '@/components/ui/toaster'
import {
  AuthLayout,
  InputField,
  Button,
  AuthTabs,
} from '@/components'

const RESEND_COOLDOWN_SECONDS = 60
const RESEND_CONFIRM_SECONDS = 5

export function ForgotPassword() {
  const { toast } = useToast()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [submittedEmail, setSubmittedEmail] = useState('')
  const [sendError, setSendError] = useState<string | null>(null)

  // Resend state: cooldown countdown + short "resent" confirmation
  const [isResending, setIsResending] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [resentConfirmed, setResentConfirmed] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: '',
    },
  })

  // Cooldown tick
  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  // Auto-hide the "link resent" confirmation
  useEffect(() => {
    if (!resentConfirmed) return
    const timer = setTimeout(() => setResentConfirmed(false), RESEND_CONFIRM_SECONDS * 1000)
    return () => clearTimeout(timer)
  }, [resentConfirmed])

  const startCooldown = () => setCooldown(RESEND_COOLDOWN_SECONDS)

  const onSubmit = async (data: ForgotPasswordFormData) => {
    setIsSubmitting(true)
    setSendError(null)
    setResentConfirmed(false)

    try {
      // The success screen appears ONLY after the backend answers successfully
      await forgotPassword({ email: data.email })

      setSubmittedEmail(data.email.trim().toLowerCase())
      setIsSuccess(true)
      startCooldown()
      toast({
        title: 'Reset Link Sent!',
        description: 'If an account exists with that email, you will receive a password reset link shortly.',
        variant: 'success',
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to send reset link. Please try again.'
      setSendError(message)
      toast({
        title: 'Error',
        description: message,
        variant: 'error',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  /** Actually requests a new email for the previously submitted address. */
  const handleResend = async () => {
    if (cooldown > 0 || isResending || isSubmitting || !submittedEmail) return

    setIsResending(true)
    setSendError(null)

    try {
      await forgotPassword({ email: submittedEmail })
      setResentConfirmed(true)
      startCooldown()
      toast({
        title: 'Link Resent!',
        description: `A new password reset link is on its way to ${submittedEmail}.`,
        variant: 'success',
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to resend reset link. Please try again.'
      setSendError(message)
      toast({
        title: 'Error',
        description: message,
        variant: 'error',
      })
    } finally {
      setIsResending(false)
    }
  }

  if (isSuccess) {
    return (
      <AuthLayout>
        <div className="card-auth text-center">
          <div className="mb-6 sm:mb-8 animate-in slide-up">
            <div className="inline-flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-sl-success/10 mb-4 sm:mb-6">
              <CheckCircle className="w-8 h-8 sm:w-10 sm:h-10 text-sl-success" aria-hidden="true" />
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-sl-text-primary">Check Your Email</h1>
            <p className="mt-3 text-sl-text-secondary max-w-md mx-auto">
              We've sent a password reset link to <span className="text-sl-text-primary font-semibold">{submittedEmail}</span>. Please check your inbox (and spam folder) and follow the instructions to reset your password.
            </p>
          </div>

          <AuthTabs />

          <div className="mb-6 sm:mb-8 p-3 sm:p-4 bg-sl-bg-input/50 border border-sl-border/50 rounded-xl animate-in slide-up">
            <div className="flex flex-col sm:flex-row items-center gap-2 sm:gap-3 text-sm">
              <AlertCircle className="w-5 h-5 text-sl-accent-secondary flex-shrink-0" aria-hidden="true" />
              <p className="text-sl-text-secondary">
                Didn't receive the email? Check your spam folder or{' '}
              <button
                  type="button"
                  onClick={handleResend}
                  disabled={cooldown > 0 || isResending}
                  className="link-text underline disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {cooldown > 0 ? `request another link (${cooldown}s)` : 'request another link'}
                </button>
              </p>
            </div>
            {resentConfirmed && (
              <p className="mt-2 text-sm text-sl-success flex items-center justify-center gap-1.5" role="status">
                <CheckCheck className="w-4 h-4" aria-hidden="true" />
                New link sent — check your inbox again.
              </p>
            )}
            {sendError && (
              <p className="mt-2 text-sm text-sl-error flex items-center justify-center gap-1.5" role="alert">
                <AlertCircle className="w-4 h-4 flex-shrink-0" aria-hidden="true" />
                {sendError}
              </p>
            )}
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-center animate-in slide-up" style={{ animationDelay: '0.2s' }}>
            <Link to="/login" className="btn-primary min-h-[44px]">
              <ArrowLeft className="w-4 h-4 mr-2" aria-hidden="true" />
              Back to Login
            </Link>
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={handleResend}
              loading={isResending}
              disabled={cooldown > 0 && !isResending}
              className="min-h-[44px]"
              iconRight={cooldown > 0 && !isResending ? undefined : <Send className="w-4 h-4" aria-hidden="true" />}
            >
              {isResending
                ? 'Resending…'
                : cooldown > 0
                  ? `Resend Email (${cooldown}s)`
                  : 'Resend Email'}
            </Button>
          </div>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <div className="card-auth w-full max-w-md">
        <div className="text-center mb-6 sm:mb-8 animate-in slide-up">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-sl-text-primary">Forgot Password?</h1>
          <p className="mt-2 text-sl-text-secondary">
            Enter your CSU email address and we'll send you a link to reset your password.
          </p>
        </div>

        <AuthTabs />

        {sendError && (
          <div
            className="mb-4 sm:mb-6 p-3 sm:p-4 bg-sl-error/10 border border-sl-error/30 rounded-xl flex items-start gap-3 animate-in slide-up"
            role="alert"
          >
            <AlertCircle className="w-5 h-5 text-sl-error flex-shrink-0 mt-0.5" aria-hidden="true" />
            <p className="text-sm text-sl-text-secondary">{sendError}</p>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 sm:space-y-5" noValidate>
          <InputField
            label="CSU Email Address"
            type="email"
            placeholder="student@carsu.edu.ph"
            error={errors.email?.message}
            leftIcon={<Mail className="w-5 h-5" />}
            autoComplete="email"
            {...register('email')}
          />

          <Button
            type="submit"
            variant="primary"
            size="md"
            fullWidth
            loading={isSubmitting}
            className="mt-2 min-h-[44px]"
            iconRight={<Lock className="w-5 h-5" aria-hidden="true" />}
          >
            Send Reset Link
          </Button>
        </form>

        <div className="mt-6 sm:mt-8 animate-in slide-up" style={{ animationDelay: '0.2s' }}>
          <p className="text-center text-sl-text-secondary">
            Remember your password?{' '}
            <Link to="/login" className="link-text">
              Back to Login
            </Link>
          </p>
        </div>
      </div>
    </AuthLayout>
  )
}