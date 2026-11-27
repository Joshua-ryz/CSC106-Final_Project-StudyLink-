/**
 * Login Page
 * Email/password authentication with remember me and forgot password
 * Part A: Vertical spacing, autofill, eye toggle, divider, OAuth buttons
 * Part B: Shared Button component
 * Part F: Global polish
 */

import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Mail, Lock, ArrowRight } from 'lucide-react'
import { loginSchema, type LoginFormData } from '@/utils/validation'
import { login } from '@/services/authService'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/components/ui/toaster'
import {
  AuthLayout,
  InputField,
  Button,
  AuthTabs,
} from '@/components'

export function Login() {
  const navigate = useNavigate()
  const { login: setAuthUser } = useAuth()
  const { toast } = useToast()
  const [isSubmitting, setIsSubmitting] = useState(false)

  const {
    register,
    handleSubmit,
    formState: { errors },
    setError,
      clearErrors,
  } = useForm<LoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: '',
      password: '',
      rememberMe: false,
    },
  })

  const onSubmit = async (data: LoginFormData) => {
    setIsSubmitting(true)
    clearErrors()

    try {
      const response = await login({
        email: data.email,
        password: data.password,
        rememberMe: data.rememberMe,
      })

      // Wait for auth context to fully update before showing toast/navigating
      await setAuthUser(response.user)

      toast({
        title: 'Welcome back!',
        description: `Logged in as ${response.user.fullName}`,
        variant: 'success',
        onClose: () => {},
      })

      navigate('/dashboard')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Login failed. Please try again.'
      setError('email', { type: 'manual', message })
      toast({
        title: 'Login Failed',
        description: message,
        variant: 'error',
        onClose: () => {},
      })
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <AuthLayout>
      <div className="card-auth w-full max-w-md">
        <div className="text-center mb-6 sm:mb-8 animate-in slide-up">
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-sl-text-primary">Welcome Back</h1>
          <p className="mt-2 text-sl-text-secondary">
            Sign in to your StudyLink account to continue
          </p>
        </div>

        <AuthTabs />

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

          <InputField
            label="Password"
            type="password"
            placeholder="Enter your password"
            error={errors.password?.message}
            leftIcon={<Lock className="w-5 h-5" />}
            showPasswordToggle
            autoComplete="current-password"
            {...register('password')}
          />

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <label className="flex items-center gap-3 cursor-pointer">
              <input
                type="checkbox"
                className="peer h-4 w-4 shrink-0 rounded-md border border-sl-border bg-sl-bg-input text-sl-accent-primary focus:outline-none focus:ring-2 focus:ring-sl-accent-primary focus:ring-offset-2 focus:ring-offset-sl-bg-main disabled:cursor-not-allowed disabled:opacity-50 data-[state=checked]:bg-sl-accent-primary data-[state=checked]:border-sl-accent-primary transition-all duration-200"
                {...register('rememberMe')}
              />
              <span className="text-sm text-sl-text-secondary">Remember me</span>
            </label>

            <Link
              to="/forgot-password"
              className="link-text text-sm"
              tabIndex={0}
            >
              Forgot password?
            </Link>
          </div>

          <Button
            type="submit"
            variant="primary"
            size="md"
            fullWidth
            loading={isSubmitting}
            className="mt-3 sm:mt-4 min-h-[44px]"
            iconRight={<ArrowRight className="w-5 h-5" aria-hidden="true" />}
          >
            Sign In
          </Button>
        </form>

        {/* Part A4: Redesign divider as flex row with lines on both sides */}
        <div className="mt-6 sm:mt-8 animate-in slide-up" style={{ animationDelay: '0.2s' }}>
          <div className="relative w-full my-4 sm:my-6 flex items-center">
            <div className="w-full h-px bg-sl-border" />
            <span className="px-3 sm:px-4 text-sm text-sl-text-secondary bg-sl-bg-card whitespace-nowrap flex-shrink-0">Or continue with</span>
            <div className="w-full h-px bg-sl-border" />
          </div>

          {/* Part A5: Redesign Google/GitHub as bordered inline-flex buttons */}
          <div className="flex flex-col sm:flex-row gap-3">
            <Button
              type="button"
              variant="outline"
              size="md"
              className="w-full sm:flex-1 min-h-[44px]"
            >
              <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
                <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              Google
            </Button>
            <Button
              type="button"
              variant="outline"
              size="md"
              className="w-full sm:flex-1 min-h-[44px]"
            >
              <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 0c-6.626 0-12 5.373-12 12 0 5.302 3.438 9.8 8.207 11.387.599.111.793-.261.793-.577v-2.234c-3.338.726-4.033-1.416-4.033-1.416-.546-1.387-1.333-1.756-1.333-1.756-1.089-.745.083-.729.083-.729 1.205.084 1.839 1.237 1.839 1.237 1.07 1.834 2.807 1.304 3.492.997.107-.775.418-1.305.762-1.604-2.665-.305-5.467-1.334-5.467-5.931 0-1.311.469-2.381 1.236-3.221-.124-.303-.535-1.524.117-3.176 0 0 1.008-.322 3.301 1.23.957-.266 1.983-.399 3.003-.404 1.02.005 2.047.138 3.006.404 2.291-1.552 3.297-1.23 3.297-1.23.653 1.653.242 2.874.118 3.176.77.84 1.235 1.911 1.235 3.221 0 4.609-2.807 5.624-5.479 5.921.43.372.823 1.102.823 2.222v3.293c0 .319.192.694.801.576 4.765-1.589 8.199-6.086 8.199-11.386 0-6.627-5.373-12-12-12z" />
              </svg>
              GitHub
            </Button>
          </div>
        </div>

        <p className="mt-6 sm:mt-8 text-center text-sl-text-secondary animate-in slide-up" style={{ animationDelay: '0.3s' }}>
          Don't have an account?{' '}
          <Link to="/register" className="link-text">
            Create one
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}