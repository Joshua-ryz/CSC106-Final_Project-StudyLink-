/**
 * SignUp Page
 * Multi-step registration: Personal Info → Role → Details → Security
 * NFR-004 NFR-005 NFR-011 references
 */

import { useState, useEffect, Fragment, useRef, useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import {
  Mail,
  User,
  GraduationCap,
  Lock,
  ArrowRight,
  ArrowLeft,
  CheckCircle,
  Calendar,
  UserCheck,
} from 'lucide-react'
import {
  registerSchema,
  type RegisterFormData,
  getPasswordStrength,
  PASSWORD_REQUIREMENTS,
} from '@/utils/validation'
import { register as registerUser } from '@/services/authService'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/components/ui/toaster'
import {
  AuthLayout,
  InputField,
  RoleSelector,
  PrimaryButton,
  SubjectSelector,
  YearLevelSelect,
  AvailabilityPicker,
  ExpertiseSelector,
  CollegeSelector,
  Button,
  AuthTabs,
} from '@/components'
import { cn } from '@/utils'

type FormData = RegisterFormData

const steps = [
  { id: 1, title: 'Personal Info', description: 'Tell us about yourself' },
  { id: 2, title: 'Role', description: 'How will you use StudyLink?' },
  { id: 3, title: 'Details', description: 'Share your preferences' },
  { id: 4, title: 'Security', description: 'Secure your account' },
]

function getStrengthBgColor(textColor: string): string {
  const colorMap: Record<string, string> = {
    'text-sl-error': 'var(--color-sl-error)',
    'text-yellow-500': 'var(--color-sl-warning)',
    'text-sl-accent-secondary': 'var(--color-sl-accent-secondary)',
    'text-sl-success': 'var(--color-sl-success)',
  }
  return colorMap[textColor] || 'var(--color-sl-accent-primary)'
}

export function SignUp() {
  const navigate = useNavigate()
  const { login: setAuthUser } = useAuth()
  const { toast } = useToast()
  const [currentStep, setCurrentStep] = useState(1)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [passwordStrength, setPasswordStrength] = useState<{
    score: number
    label: string
    color: string
    passedRequirements: string[]
    failedRequirements: string[]
  }>({ score: 0, label: '', color: '', passedRequirements: [], failedRequirements: [] })

  // Ref for the form panel to handle scrolling to errors
  const formPanelRef = useRef<HTMLDivElement>(null)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
    setError,
    clearErrors,
    trigger,
  } = useForm<RegisterFormData>({
    resolver: zodResolver(registerSchema) as any,
    defaultValues: {
      fullName: '',
      email: '',
      course: '',
      password: '',
      confirmPassword: '',
      role: undefined,
      yearLevel: '',
      college: '',
      subjectsNeedHelp: [] as string[],
      subjectsCanTutor: [] as string[],
      expertiseLevels: { beginner: false, intermediate: false, advanced: false },
      studentAvailability: { morning: false, afternoon: false, evening: false },
      tutorAvailability: { morning: false, afternoon: false, evening: false },
      goal: '',
      about: '',
    },
    mode: 'onChange',
  })

  const watchedPassword = watch('password')
  const watchedRole = watch('role')
  const watchedStudentAvailability = watch('studentAvailability')
  const watchedTutorAvailability = watch('tutorAvailability')
  const watchedExpertiseLevels = watch('expertiseLevels')
  const watchedSubjectsNeedHelp = watch('subjectsNeedHelp')
  const watchedSubjectsCanTutor = watch('subjectsCanTutor')
  const watchedCollege = watch('college')
  const watchedYearLevel = watch('yearLevel')

  // Clear role-specific fields when role changes
  useEffect(() => {
    if (watchedRole === 'seeker') {
      // Clear tutor-only fields
      setValue('subjectsCanTutor', [], { shouldValidate: true })
      setValue('expertiseLevels', { beginner: false, intermediate: false, advanced: false }, { shouldValidate: true })
      setValue('tutorAvailability', { morning: false, afternoon: false, evening: false }, { shouldValidate: true })
      setValue('about', '', { shouldValidate: true })
    } else if (watchedRole === 'tutor') {
      // Clear seeker-only fields
      setValue('subjectsNeedHelp', [], { shouldValidate: true })
      setValue('studentAvailability', { morning: false, afternoon: false, evening: false }, { shouldValidate: true })
      setValue('goal', '', { shouldValidate: true })
    } else if (watchedRole === 'both') {
      // For both, keep both sets - don't clear anything
    }
    // Note: yearLevel, college, fullName, email, course, password, confirmPassword are shared
  }, [watchedRole, setValue])

  // Update password strength when password changes
  useEffect(() => {
    if (watchedPassword) {
      setPasswordStrength(getPasswordStrength(watchedPassword))
    } else {
      setPasswordStrength({ score: 0, label: '', color: '', passedRequirements: [], failedRequirements: [] })
    }
  }, [watchedPassword])

  const getNextStep = () => {
    if (currentStep < steps.length) {
      return currentStep + 1
    }
    return currentStep
  }

  const getPrevStep = () => {
    if (currentStep > 1) {
      return currentStep - 1
    }
    return currentStep
  }

  // Scroll to first error in the form panel
  const scrollToError = useCallback((errorPath: string) => {
    if (formPanelRef.current) {
      const errorElement = formPanelRef.current.querySelector(`[data-error-path="${errorPath}"]`)
      if (errorElement) {
        errorElement.scrollIntoView({ behavior: 'smooth', block: 'center' })
        // Add a temporary highlight
        errorElement.classList.add('ring-2', 'ring-sl-error', 'ring-offset-2', 'ring-offset-sl-bg-main')
        setTimeout(() => {
          errorElement.classList.remove('ring-2', 'ring-sl-error', 'ring-offset-2', 'ring-offset-sl-bg-main')
        }, 3000)
      }
    }
  }, [])

  const nextStep = async () => {
    let fieldsToValidate: Array<keyof FormData> = []

    switch (currentStep) {
      case 1:
        fieldsToValidate = ['fullName', 'email', 'course']
        break
      case 2:
        fieldsToValidate = ['role']
        break
      case 3:
        if (watchedRole === 'seeker') {
          // Tutee: college, year level, subjects needing help, availability
          // Note: college is validated on step 1 (course field), so not here
          fieldsToValidate = ['yearLevel', 'subjectsNeedHelp', 'studentAvailability']
          // Cross-field validation for seeker refinements
          fieldsToValidate = [...fieldsToValidate, 'role', 'yearLevel', 'subjectsNeedHelp', 'studentAvailability']
        } else if (watchedRole === 'tutor') {
          // Tutor: college (from step 1), subjects can tutor, expertise levels, availability, year level
          fieldsToValidate = ['yearLevel', 'subjectsCanTutor', 'expertiseLevels', 'tutorAvailability']
          // Cross-field validation for tutor refinements
          fieldsToValidate = [...fieldsToValidate, 'role', 'subjectsCanTutor', 'expertiseLevels', 'tutorAvailability']
        } else if (watchedRole === 'both') {
          // Both: everything + duplicate check
          fieldsToValidate = ['yearLevel', 'subjectsNeedHelp', 'studentAvailability', 'subjectsCanTutor', 'expertiseLevels', 'tutorAvailability']
          // Cross-field validation for both refinements
          fieldsToValidate = [...fieldsToValidate, 'role', 'subjectsNeedHelp', 'subjectsCanTutor', 'yearLevel', 'studentAvailability', 'tutorAvailability', 'expertiseLevels']
        }
        break
      case 4:
        fieldsToValidate = ['password', 'confirmPassword']
        break
    }

    const isValid = await trigger(fieldsToValidate)
    if (isValid && currentStep < steps.length) {
      setCurrentStep(getNextStep())
    } else if (!isValid) {
      // Log failing fields
      console.error('[SignUp] Step validation failed at step', currentStep, '- fields:', Object.keys(errors))
      // Scroll to first error
      const firstErrorKey = Object.keys(errors)[0] as keyof FormData
      if (firstErrorKey) {
        scrollToError(firstErrorKey as string)
      }
    }
  }

  const prevStep = () => {
    if (currentStep > 1) {
      setCurrentStep(getPrevStep())
    }
  }

  // Error handler for form validation failures
  const onSubmitError = (errors: Record<string, any>) => {
    console.error('[SignUp] Form validation failed:', errors)
    console.error('[SignUp] Error fields:', Object.keys(errors))
    const errorFields = Object.keys(errors)
    if (errorFields.length === 0) return

    // Map field to step number
    const fieldToStep: Record<string, number> = {
      fullName: 1, email: 1, course: 1,
      role: 2,
      yearLevel: 3, subjectsNeedHelp: 3, studentAvailability: 3, subjectsCanTutor: 3, expertiseLevels: 3, tutorAvailability: 3,
      password: 4, confirmPassword: 4,
    }

    // Find the earliest step with an error
    const stepsWithErrors = errorFields.map(f => fieldToStep[f]).filter(Boolean)
    const targetStep = stepsWithErrors.length > 0 ? Math.min(...stepsWithErrors) : 1

    // Show toast with first error message
    const firstErrorKey = errorFields[0]
    const firstError = errors[firstErrorKey]
    const message = firstError?.message || `Please fix the error in ${firstErrorKey}`

    toast({
      title: 'Validation Error',
      description: `Step ${targetStep}: ${message}`,
      variant: 'error',
      onClose: () => {},
    })

    // Navigate to the step with the error
    setCurrentStep(targetStep)
  }

  const onSubmit = async (data: any) => {
    console.log('[SignUp] onSubmit called with data:', data)
    setIsSubmitting(true)
    clearErrors()

    try {
      // NOTE: College field is not yet supported by the backend API.
      // It is collected in the form for future use but not sent to the backend.

      // Build request based on selected role - only send fields for that role
      const role = data.role
      const isSeeker = role === 'seeker'
      const isTutor = role === 'tutor'
      const isBoth = role === 'both'

      // Use role-specific availability, not merged
      const availability = isSeeker
        ? (data.studentAvailability || { morning: false, afternoon: false, evening: false })
        : (data.tutorAvailability || { morning: false, afternoon: false, evening: false })

      const requestData: any = {
        fullName: data.fullName,
        email: data.email,
        password: data.password,
        confirmPassword: data.confirmPassword,
        course: data.course,
        role: data.role,
        yearLevel: data.yearLevel || '',
        availability,
      }

      // Seeker and Both: send seeker fields
      if (isSeeker || isBoth) {
        requestData.subjectsNeedHelp = (data.subjectsNeedHelp || []).join(',')
        requestData.goal = data.goal || ''
      } else {
        requestData.subjectsNeedHelp = ''
        requestData.goal = ''
      }

      // Tutor and Both: send tutor fields
      if (isTutor || isBoth) {
        requestData.subjectsCanTutor = (data.subjectsCanTutor || []).join(',')
        requestData.expertiseLevels = data.expertiseLevels || { beginner: false, intermediate: false, advanced: false }
        requestData.about = data.about || ''
      } else {
        requestData.subjectsCanTutor = ''
        requestData.expertiseLevels = { beginner: false, intermediate: false, advanced: false }
        requestData.about = ''
      }

      console.log('[SignUp] Sending to backend:', requestData)
      const response = await registerUser(requestData)

      // Wait for auth context to fully update before showing toast/navigating
      await setAuthUser(response.user)

      toast({
        title: 'Account Created!',
        description: `Welcome to StudyLink, ${response.user.fullName}!`,
        variant: 'success',
        onClose: () => {},
      })

      navigate('/dashboard')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Registration failed. Please try again.'
      if (message.includes('email') || message.includes('Email')) {
        setError('email', { type: 'manual', message })
      } else {
        toast({
        title: 'Registration Failed',
        description: message,
        variant: 'error',
        onClose: () => {},
      })
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const renderStep1 = () => (
    <div className="space-y-4 sm:space-y-5 animate-in slide-up">
      <InputField
        label="Full Name"
        type="text"
        placeholder="Juan Dela Cruz"
        error={errors.fullName?.message}
        leftIcon={<User className="w-5 h-5" />}
        autoComplete="name"
        id="fullName"
        {...register('fullName')}
      />

      <InputField
        label="CSU Email Address"
        type="email"
        placeholder="student@carsu.edu.ph"
        error={errors.email?.message}
        leftIcon={<Mail className="w-5 h-5" />}
        autoComplete="email"
        id="email"
        {...register('email')}
      />

      <InputField
        label="Course / Program"
        type="text"
        placeholder="e.g., BS Computer Science"
        error={errors.course?.message}
        leftIcon={<GraduationCap className="w-5 h-5" />}
        autoComplete="off"
        id="course"
        {...register('course')}
      />
    </div>
  )

  const renderStep2 = () => (
    <div className="animate-in slide-up">
      <RoleSelector
        value={watchedRole}
        onChange={(role) => setValue('role', role, { shouldValidate: true })}
        error={errors.role?.message}
      />
    </div>
  )

  const renderStep3 = () => {
    const isSeeker = watchedRole === 'seeker'
    const isTutor = watchedRole === 'tutor'
    const isBoth = watchedRole === 'both'

    const subtitle = isSeeker
      ? 'Help us match you with the right tutors'
      : isTutor
      ? 'Help students find you by sharing your expertise'
      : 'Tell us about both your learning needs and tutoring expertise'

    // College is shared between student and tutor in "both" mode
    const showCollege = isSeeker || isTutor || isBoth

    return (
      <div className="space-y-6 animate-in slide-up" ref={formPanelRef}>
        <p className="text-sm text-sl-text-secondary mb-2">{subtitle}</p>

        {/* College / Academic Affiliation - shown for all roles */}
        {showCollege && (
          <div className="space-y-2" data-error-path="college">
            <CollegeSelector
              label="College / Academic Affiliation"
              value={watchedCollege || ''}
              onChange={(val) => setValue('college', val, { shouldValidate: true })}
              error={errors.college?.message}
              placeholder="Select your college"
              leftIcon={<GraduationCap className="w-5 h-5" />}
              id="college"
            />
            <p className="text-xs text-sl-text-muted">
              Select the CSU college you are currently affiliated with.
            </p>
          </div>
        )}

        {/* Student Details Section - shown for seeker and both */}
        {(isSeeker || isBoth) && (
          <fieldset className="space-y-4 sm:space-y-6 p-4 sm:p-6 bg-sl-bg-input/30 border border-sl-border/50 rounded-xl" data-error-path="subjectsNeedHelp">
            <legend className="flex items-center gap-2 text-base font-semibold text-sl-text-primary">
              <GraduationCap className="w-5 h-5 text-sl-accent-primary" aria-hidden="true" />
              Student Details
            </legend>

            <YearLevelSelect
              label="Year Level"
              value={watchedYearLevel || ''}
              onChange={(val) => setValue('yearLevel', val, { shouldValidate: true })}
              error={errors.yearLevel?.message}
              leftIcon={<Calendar className="w-5 h-5" />}
              id="yearLevel"
            />

            <SubjectSelector
              value={watchedSubjectsNeedHelp || []}
              onChange={(selected) => setValue('subjectsNeedHelp', selected, { shouldValidate: true })}
              disabledSubjects={watchedRole === 'both' ? (watchedSubjectsCanTutor || []) : []}
              context="student"
              error={errors.subjectsNeedHelp?.message}
              ariaLabel="Select subjects you need help with"
            />

            <AvailabilityPicker
              label="Availability"
              value={watchedStudentAvailability}
              onChange={(avail) => setValue('studentAvailability', avail, { shouldValidate: true })}
              error={errors.studentAvailability?.message}
              helperText="Select when you're available for tutoring sessions"
              ariaLabel="Select your available time slots as a student"
            />

            <div className="space-y-2" data-error-path="goal">
              <label className="block mb-2 text-sm font-medium text-sl-text-primary">
                Learning Goal (Optional)
              </label>
              <textarea
                {...register('goal')}
                placeholder="e.g., Improve my grades in Calculus, Prepare for final exams"
                className={cn(
                  'input-field min-h-[100px] resize-y',
                  errors.goal && 'border-sl-error focus:border-sl-error focus:ring-sl-error/20'
                )}
                rows={3}
                id="goal"
                aria-describedby={errors.goal ? 'goal-error' : undefined}
              />
              {errors.goal && (
                <p id="goal-error" className="text-sm text-sl-error flex items-center gap-1" role="alert">
                  <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  {errors.goal.message}
                </p>
              )}
            </div>
          </fieldset>
        )}

        {/* Tutor Details Section - shown for tutor and both */}
        {(isTutor || isBoth) && (
          <fieldset className="space-y-4 sm:space-y-6 p-4 sm:p-6 bg-sl-bg-input/30 border border-sl-border/50 rounded-xl" data-error-path="subjectsCanTutor">
            <legend className="flex items-center gap-2 text-base font-semibold text-sl-text-primary">
              <UserCheck className="w-5 h-5 text-sl-accent-secondary" aria-hidden="true" />
              Tutor Details
            </legend>

            <YearLevelSelect
              label="Year Level"
              value={watchedYearLevel || ''}
              onChange={(val) => setValue('yearLevel', val, { shouldValidate: true })}
              error={errors.yearLevel?.message}
              leftIcon={<Calendar className="w-5 h-5" />}
              id="yearLevel"
            />

            <SubjectSelector
              value={watchedSubjectsCanTutor || []}
              onChange={(selected) => setValue('subjectsCanTutor', selected, { shouldValidate: true })}
              disabledSubjects={watchedRole === 'both' ? (watchedSubjectsNeedHelp || []) : []}
              context="tutor"
              error={errors.subjectsCanTutor?.message}
              ariaLabel="Select subjects you can tutor"
            />

            <ExpertiseSelector
              value={watchedExpertiseLevels}
              onChange={(expertise) => setValue('expertiseLevels', expertise, { shouldValidate: true })}
              error={errors.expertiseLevels?.message}
              ariaLabel="Select your expertise levels"
            />

            <AvailabilityPicker
              label="Tutor Availability"
              value={watchedTutorAvailability}
              onChange={(avail) => setValue('tutorAvailability', avail, { shouldValidate: true })}
              error={errors.tutorAvailability?.message}
              helperText="Select when you're available for tutoring sessions"
              ariaLabel="Select your available time slots as a tutor"
            />

            <div className="space-y-2" data-error-path="about">
              <label className="block mb-2 text-sm font-medium text-sl-text-primary">
                About You (Optional)
              </label>
              <textarea
                {...register('about')}
                placeholder="e.g., Dean's Lister, 3.8 GPA, Teaching Assistant for CS101, 2 years tutoring experience"
                className={cn(
                  'input-field min-h-[100px] resize-y',
                  errors.about && 'border-sl-error focus:border-sl-error focus:ring-sl-error/20'
                )}
                rows={3}
                id="about"
                aria-describedby={errors.about ? 'about-error' : undefined}
              />
              {errors.about && (
                <p id="about-error" className="text-sm text-sl-error flex items-center gap-1" role="alert">
                  <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  {errors.about.message}
                </p>
              )}
            </div>
          </fieldset>
        )}
      </div>
    )
  }

  const renderStep4 = () => (
    <div className="space-y-4 sm:space-y-5 animate-in slide-up">
      <InputField
        label="Password"
        type="password"
        placeholder="Create a strong password"
        error={errors.password?.message}
        leftIcon={<Lock className="w-5 h-5" />}
        showPasswordToggle
        autoComplete="new-password"
        id="password"
        {...register('password')}
      />

      {watchedPassword && (
        <div className="mt-3 p-3 sm:p-4 bg-sl-bg-input/50 border border-sl-border/50 rounded-xl animate-in slide-down" role="region" aria-label="Password requirements">
          <div className="flex items-center gap-2 mb-2">
            <div className="flex-1 h-1.5 bg-sl-border rounded-full overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${(passwordStrength.score / PASSWORD_REQUIREMENTS.length) * 100}%`,
                  backgroundColor: getStrengthBgColor(passwordStrength.color),
                }}
              />
            </div>
            <span className={cn('text-sm font-medium', passwordStrength.color)}>{passwordStrength.label}</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5 text-xs">
            {PASSWORD_REQUIREMENTS.map((req, index) => (
              <div
                key={index}
                className="flex items-center gap-1.5"
                style={{ color: passwordStrength.passedRequirements.includes(req.label) ? 'var(--color-sl-success)' : 'var(--color-sl-text-secondary)' }}
              >
                <CheckCircle
                  className={cn('w-3.5 h-3.5 flex-shrink-0', passwordStrength.passedRequirements.includes(req.label) ? 'text-sl-success' : 'text-sl-border')}
                  aria-hidden="true"
                />
                <span className={passwordStrength.passedRequirements.includes(req.label) ? 'line-through' : ''}>
                  {req.label}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      <InputField
        label="Confirm Password"
        type="password"
        placeholder="Confirm your password"
        error={errors.confirmPassword?.message}
        leftIcon={<Lock className="w-5 h-5" />}
        showPasswordToggle
        autoComplete="new-password"
        id="confirmPassword"
        {...register('confirmPassword')}
      />
    </div>
  )

  const renderStepContent = () => {
    switch (currentStep) {
      case 1:
        return renderStep1()
      case 2:
        return renderStep2()
      case 3:
        return renderStep3()
      case 4:
        return renderStep4()
      default:
        return null
    }
  }

  return (
    <AuthLayout>
      <div className="card-auth w-full max-w-xl">
        {/* Progress Indicator */}
        <div className="mb-6 sm:mb-8 animate-in slide-up">
          <div className="flex items-center justify-between">
            {steps.map((step, index) => (
              <Fragment key={step.id}>
                <div className="flex flex-col items-center">
                  <div
                    className={cn(
                      'w-8 h-8 sm:w-10 sm:h-10 rounded-full flex items-center justify-center font-semibold transition-all duration-300',
                      currentStep > step.id
                        ? 'bg-sl-accent-primary text-white'
                        : currentStep === step.id
                        ? 'bg-sl-accent-primary/20 text-sl-accent-primary border-2 border-sl-accent-primary'
                        : 'bg-sl-bg-input text-sl-text-secondary/50 border-2 border-sl-border'
                    )}
                  >
                    {currentStep > step.id ? (
                      <CheckCircle className="w-4 h-4 sm:w-5 sm:h-5" />
                    ) : (
                      step.id
                    )}
                  </div>
                  <span className={cn('mt-1 sm:mt-2 text-[10px] sm:text-xs text-center max-w-[70px] sm:max-w-[80px]', currentStep >= step.id ? 'text-sl-text-primary font-medium' : 'text-sl-text-secondary')}>
                    {step.title}
                  </span>
                </div>
                  {index < steps.length - 1 && (
                  <div
                      className={cn(
                        'flex-1 h-1 mx-1 sm:mx-2 rounded-full',
                        currentStep > step.id
                          ? 'bg-sl-accent-primary'
                          : 'bg-sl-border'
                      )}
                    />
                )}
              </Fragment>
            ))}
          </div>
          <p className="mt-3 sm:mt-4 text-center text-sm text-sl-text-secondary">
            Step {currentStep} of {steps.length}: {steps[currentStep - 1].description}
          </p>
        </div>

        <AuthTabs />

        <form onSubmit={handleSubmit(onSubmit, onSubmitError)} className="space-y-4 sm:space-y-5" noValidate>
          {renderStepContent()}

          {/* Navigation Buttons - Sticky Footer */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-3 sm:pt-4 mt-3 sm:mt-4 border-t border-sl-border animate-in slide-up sticky bottom-0 bg-sl-bg-card pb-3 sm:pb-4 z-10 pointer-events-none" style={{ marginBottom: '-1.5rem', marginLeft: '-2rem', marginRight: '-2rem', paddingLeft: '2rem', paddingRight: '2rem' }}>
            {currentStep > 1 && (
              <Button
                type="button"
                variant="ghost"
                size="md"
                onClick={prevStep}
                disabled={isSubmitting}
                iconLeft={<ArrowLeft className="w-4 h-4" aria-hidden="true" />}
                className="pointer-events-auto w-full sm:w-auto min-h-[44px]"
              >
                Back
              </Button>
            )}

            <div className="flex-1"></div>

            {currentStep < steps.length ? (
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={nextStep}
                disabled={isSubmitting}
                iconRight={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
                className="pointer-events-auto w-full sm:w-auto min-h-[44px]"
              >
                Continue
              </Button>
            ) : (
              <PrimaryButton
                type="submit"
                loading={isSubmitting}
                className="w-full sm:w-auto pointer-events-auto min-h-[44px]"
              >
                Create Account
              </PrimaryButton>
            )}
          </div>
        </form>

        <p className="mt-6 sm:mt-8 text-center text-sl-text-secondary animate-in slide-up" style={{ animationDelay: '0.3s' }}>
          Already have an account?{' '}
          <Link to="/login" className="link-text">
            Sign in
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}