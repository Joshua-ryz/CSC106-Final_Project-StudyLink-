/**
 * Reset Password Page
 * Reached from the emailed reset link (/reset-password?token=...).
 * Validates the token via the backend, applies the same password rules as
 * registration, then returns the user to the login page.
 */

import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Lock, ArrowLeft, CheckCircle, AlertCircle, KeyRound } from 'lucide-react'
import { resetPasswordFormSchema, type ResetPasswordFormFormData } from '@/utils/validation'
import { resetPassword } from '@/services/authService'
import { useToast } from '@/components/ui/toaster'
import {
  AuthLayout,
  PasswordInput,
  Button,
  AuthTabs,
} from '@/components'

const REDIRECT_SECONDS = 4

export function ResetPassword() {
  const { toast } = useToast()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const token = searchParams.get('token')?.trim() ?? ''

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isSuccess, setIsSuccess] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [redirectInSeconds, setRedirectInSeconds] = useState(REDIRECT_SECONDS)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordFormFormData>({
    resolver: zodResolver(resetPasswordFormSchema),
    defaultValues: {
      password: '',
      confirmPassword: '',
    },
  })

  // Auto-redirect to login after a successful reset
  useEffect(() => {
    if (!isSuccess) return
    if (redirectInSeconds <= 0) {
      navigate('/login', { replace: true })
      return
    }
    const timer = setTimeout(() => setRedirectInSeconds((s) => s - 1), 1000)
    return () => clearTimeout(timer)
  }, [isSuccess, redirectInSeconds, navigate])

  const onSubmit = async (data: ResetPasswordFormFormData) => {
    if (!token) return
    setIsSubmitting(true)
    setServerError(null)

    try {
      await resetPassword({
        token,
        password: data.password,
        confirmPassword: data.confirmPassword,
      })

      setIsSuccess(true)
      toast({
        title: 'Password Updated!',
        description: 'Your password has been reset. Please log in with your new password.',
        variant: 'success',
      })
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'We could not reset your password. The link may be invalid or expired.'
      setServerError(message)
      toast({
        title: 'Reset Failed',
        description: message,
        variant: 'error',
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  /* ------------------------------------------------------------------ */
  /* Invalid / missing token state                                       */
  /* ------------------------------------------------------------------ */
  if (!token) {
    return (
      <AuthLayout>
        <div className="card-auth text-center">
          <div className="mb-6 sm:mb-8 animate-in slide-up">
            <div className="inline-flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-sl-error/10 mb-4 sm:mb-6">
              <AlertCircle className="w-8 h-8 sm:w-10 sm:h-10 text-sl-error" aria-hidden="true" />
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-sl-text-primary">Invalid Reset Link</h1>
            <p className="mt-3 text-sl-text-secondary max-w-md mx-auto">
              This password reset link is invalid or incomplete. Please request a new one from the Forgot Password page.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-center animate-in slide-up" style={{ animationDelay: '0.2s' }}>
            <Link to="/forgot-password" className="btn-primary min-h-[44px]">
              Request New Link
            </Link>
            <Link to="/login" className="btn-secondary min-h-[44px] inline-flex items-center justify-center">
              <ArrowLeft className="w-4 h-4 mr-2" aria-hidden="true" />
              Back to Login
            </Link>
          </div>
        </div>
      </AuthLayout>
    )
  }

  /* ------------------------------------------------------------------ */
  /* Success state                                                        */
  /* ------------------------------------------------------------------ */
  if (isSuccess) {
    return (
      <AuthLayout>
        <div className="card-auth text-center">
          <div className="mb-6 sm:mb-8 animate-in slide-up">
            <div className="inline-flex items-center justify-center w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-sl-success/10 mb-4 sm:mb-6">
              <CheckCircle className="w-8 h-8 sm:w-10 sm:h-10 text-sl-success" aria-hidden="true" />
            </div>
            <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-sl-text-primary">Password Updated!</h1>
            <p className="mt-3 text-sl-text-secondary max-w-md mx-auto">
              Your password has been reset successfully. For your security, all other sessions have been signed out.
              You can now log in with your new password.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-3 justify-center animate-in slide-up" style={{ animationDelay: '0.2s' }}>
            <Button
              variant="primary"
              size="md"
              onClick={() => navigate('/login', { replace: true })}
              className="min-h-[44px]"
            >
              Go to Login Now
            </Button>
          </div>

          <p className="mt-4 text-sm text-sl-text-secondary animate-in slide-up" style={{ animationDelay: '0.3s' }}>
            Redirecting to login in {redirectInSeconds}s…
          </p>
        </div>
      </AuthLayout>
    )
  }

  /* ------------------------------------------------------------------ */
  /* Form state                                                           */
  /* ------------------------------------------------------------------ */
  return (
    <AuthLayout>
      <div className="card-auth w-full max-w-md">
        <div className="text-center mb-6 sm:mb-8 animate-in slide-up">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-sl-text-primary">Set New Password</h1>
          <p className="mt-2 text-sl-text-secondary">
            Choose a new password for your StudyLink account. Make it strong and unique.
          </p>
        </div>

        <AuthTabs />

        {serverError && (
          <div
            className="mb-4 sm:mb-6 p-3 sm:p-4 bg-sl-error/10 border border-sl-error/30 rounded-xl flex items-start gap-3 animate-in slide-up"
            role="alert"
          >
            <AlertCircle className="w-5 h-5 text-sl-error flex-shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-sm text-sl-text-secondary">
              <p className="text-sl-error font-medium mb-1">Unable to reset password</p>
              <p>{serverError}</p>
              <Link to="/forgot-password" className="link-text underline inline-block mt-2">
                Request a new reset link
              </Link>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 sm:space-y-5" noValidate>
          <PasswordInput
            label="New Password"
            placeholder="Enter your new password"
            error={errors.password?.message}
            showStrength
            strengthTarget="password"
            icon={<Lock className="w-5 h-5" aria-hidden="true" />}
            autoComplete="new-password"
            {...register('password')}
          />

          <PasswordInput
            label="Confirm New Password"
            placeholder="Re-enter your new password"
            error={errors.confirmPassword?.message}
            icon={<KeyRound className="w-5 h-5" aria-hidden="true" />}
            autoComplete="new-password"
            {...register('confirmPassword')}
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
            Reset Password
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