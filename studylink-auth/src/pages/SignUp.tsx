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
  CheckCircle,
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
  SubjectSelector,
  YearLevelSelect,
  AvailabilityPicker,
  ExpertiseSelector,
  CollegeSelector,
  AuthTabs,
  ActionArea,
  Checkbox,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components'
import { cn } from '@/utils'

type FormData = RegisterFormData

// Policy version - increment when policy content changes
const POLICY_VERSION = '1.0.0'

const steps = [
  { id: 1, title: 'Personal Info', description: 'Tell us about yourself' },
  { id: 2, title: 'Role', description: 'How will you use StudyLink?' },
  { id: 3, title: 'Details', description: 'Share your preferences' },
  { id: 4, title: 'Security', description: 'Secure your account' },
]

// Terms and Conditions content
const TERMS_CONTENT = `
<h3 class="text-lg font-semibold text-sl-text-primary mb-4">Terms and Conditions</h3>

<p class="text-sl-text-secondary mb-4"><strong>Last updated:</strong> December 2026 | <strong>Version:</strong> ${POLICY_VERSION}</p>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">1. Eligibility</h4>
  <p class="text-sl-text-secondary text-sm">StudyLink is exclusively for current students of Caraga State University (CSU). By creating an account, you confirm that you are a currently enrolled CSU student with a valid @carsu.edu.ph email address. Accounts created with false information will be terminated.</p>
</section>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">2. Accurate Information</h4>
  <p class="text-sl-text-secondary text-sm">You agree to provide accurate, current, and complete information during registration and to keep it updated. This includes your full name, CSU email, course/program, college affiliation, year level, and any profile details. Impersonation or misrepresentation is prohibited.</p>
</section>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">3. Respectful Use</h4>
  <p class="text-sl-text-secondary text-sm">StudyLink is a peer-to-peer academic community. You agree to treat all users with respect and courtesy. Harassment, discrimination, hate speech, bullying, or any form of abusive behavior toward other students, tutors, or staff is strictly prohibited.</p>
</section>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">4. Prohibited Content & Activities</h4>
  <ul class="text-sl-text-secondary text-sm list-disc list-inside space-y-1 ml-4">
    <li>Sharing or requesting academic dishonesty assistance (exam answers, completing assignments for others)</li>
    <li>Posting copyrighted material without permission</li>
    <li>Soliciting payments outside the platform (all tutoring arrangements must remain within StudyLink)</li>
    <li>Spam, advertising, or commercial solicitation</li>
    <li>Any illegal activity or content violating Philippine law</li>
  </ul>
</section>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">5. Administrative Actions</h4>
  <p class="text-sl-text-secondary text-sm">StudyLink administrators reserve the right to suspend or terminate accounts that violate these terms. Reports of misconduct will be investigated, and appropriate action will be taken, which may include warnings, temporary suspension, or permanent account termination.</p>
</section>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">6. No Payments Through Platform</h4>
  <p class="text-sl-text-secondary text-sm">StudyLink does not process payments between students and tutors. Any financial arrangements are strictly between the parties involved. StudyLink assumes no liability for payment disputes.</p>
</section>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">7. No Guarantee of Results</h4>
  <p class="text-sl-text-secondary text-sm">StudyLink connects students with peer tutors but does not guarantee specific academic outcomes, grade improvements, or tutoring quality. Tutoring effectiveness depends on many factors including student engagement, tutor expertise, and subject difficulty.</p>
</section>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">8. Changes to Terms</h4>
  <p class="text-sl-text-secondary text-sm">We may update these Terms from time to time. Continued use of StudyLink after changes constitutes acceptance of the new terms. Significant changes will be communicated via your CSU email.</p>
</section>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">9. Contact</h4>
  <p class="text-sl-text-secondary text-sm">For questions about these Terms, contact: <a href="mailto:support@studylink.carsu.edu.ph" class="text-sl-accent-primary hover:underline">support@studylink.carsu.edu.ph</a></p>
</section>
`

// Privacy Policy content
const PRIVACY_CONTENT = `
<h3 class="text-lg font-semibold text-sl-text-primary mb-4">Privacy Policy</h3>

<p class="text-sl-text-secondary mb-4"><strong>Last updated:</strong> December 2026 | <strong>Version:</strong> ${POLICY_VERSION}</p>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">1. Data We Collect</h4>
  <p class="text-sl-text-secondary text-sm">We collect the following personal data to provide StudyLink services:</p>
  <ul class="text-sl-text-secondary text-sm list-disc list-inside space-y-1 ml-4 mt-2">
    <li><strong>Account Information:</strong> Full name, CSU email address (@carsu.edu.ph), password (hashed)</li>
    <li><strong>Academic Profile:</strong> Course/program, college affiliation, year level</li>
    <li><strong>Role-Specific Data:</strong> Subjects you need help with (seekers), subjects you can tutor with expertise levels (tutors)</li>
    <li><strong>Availability:</strong> Preferred time slots (morning, afternoon, evening)</li>
    <li><strong>Profile Content:</strong> Learning goals (optional), About you / tutor bio (optional), Profile photo (optional)</li>
    <li><strong>Communications:</strong> Messages exchanged with other users, session requests and responses</li>
    <li><strong>Ratings & Reviews:</strong> Ratings given and received for tutoring sessions</li>
    <li><strong>Reports:</strong> Any reports you submit or are subject to</li>
    <li><strong>Technical Data:</strong> IP address, device information, login timestamps, usage analytics</li>
  </ul>
</section>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">2. Purpose of Processing</h4>
  <ul class="text-sl-text-secondary text-sm list-disc list-inside space-y-1 ml-4">
    <li>Create and manage your StudyLink account</li>
    <li>Match students with suitable tutors based on subjects, availability, and expertise</li>
    <li>Facilitate communication between students and tutors</li>
    <li>Enable session scheduling and management</li>
    <li>Display tutor profiles and student requests</li>
    <li>Process ratings and reviews for quality assurance</li>
    <li>Handle reports and enforce community guidelines</li>
    <li>Send system notifications (account security, session updates, platform announcements)</li>
    <li>Improve platform features through analytics (aggregated, anonymized)</li>
    <li>Comply with legal obligations under Philippine law</li>
  </ul>
</section>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">3. Who Can See Your Data</h4>
  <ul class="text-sl-text-secondary text-sm list-disc list-inside space-y-1 ml-4">
    <li><strong>Other Students:</strong> Can see your full name, course, year level, subjects you need help with, availability, and learning goal (if provided)</li>
    <li><strong>Tutors:</strong> Can see your full name, course, year level, subjects you can tutor with expertise levels, availability, and bio (if provided)</li>
    <li><strong>StudyLink Administrators:</strong> Full access for platform management, support, and safety</li>
    <li><strong>Public/Unregistered Users:</strong> No access to personal data</li>
  </ul>
</section>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">4. Data Storage & Security</h4>
  <p class="text-sl-text-secondary text-sm">Your data is stored on <strong>Supabase</strong> (PostgreSQL database) hosted in the Asia-Pacific region. The application runs on <strong>Vercel</strong>. We implement:</p>
  <ul class="text-sl-text-secondary text-sm list-disc list-inside space-y-1 ml-4 mt-2">
    <li>Passwords hashed with bcrypt (cost factor 12)</li>
    <li>JWT tokens for authentication (15-min access, 7-30 day refresh)</li>
    <li>HTTP-only, Secure, SameSite cookies</li>
    <li>HTTPS enforcement in production</li>
    <li>Row-level security policies in Supabase</li>
    <li>Regular security updates and dependency scanning</li>
  </ul>
</section>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">5. Data Retention</h4>
  <ul class="text-sl-text-secondary text-sm list-disc list-inside space-y-1 ml-4">
    <li>Account data: Retained while account is active + 30 days after deletion request</li>
    <li>Messages: Retained for 2 years for dispute resolution</li>
    <li>Session records: Retained for 2 years</li>
    <li>Ratings/Reviews: Retained while tutor profile is visible</li>
    <li>Reports: Retained for 3 years</li>
    <li>Analytics/Logs: Aggregated data retained indefinitely; raw logs 90 days</li>
  </ul>
</section>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">6. Your Rights Under RA 10173 (Data Privacy Act of 2012)</h4>
  <p class="text-sl-text-secondary text-sm">As a data subject, you have the right to:</p>
  <ul class="text-sl-text-secondary text-sm list-disc list-inside space-y-1 ml-4 mt-2">
    <li><strong>Access:</strong> Request a copy of your personal data</li>
    <li><strong>Rectification:</strong> Correct inaccurate or incomplete data</li>
    <li><strong>Erasure:</strong> Request deletion of your account and associated data (subject to retention requirements)</li>
    <li><strong>Restriction:</strong> Limit processing of your data</li>
    <li><strong>Portability:</strong> Receive your data in a structured, machine-readable format</li>
    <li><strong>Object:</strong> Object to processing for direct marketing or legitimate interests</li>
    <li><strong>Complain:</strong> Lodge a complaint with the National Privacy Commission (NPC)</li>
  </ul>
</section>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">7. Contact</h4>
  <p class="text-sl-text-secondary text-sm">For privacy concerns or to exercise your rights, contact our Data Protection Officer:<br />
  <a href="mailto:privacy@studylink.carsu.edu.ph" class="text-sl-accent-primary hover:underline">privacy@studylink.carsu.edu.ph</a><br />
  Caraga State University, Butuan City, Philippines</p>
</section>

<section class="mb-6">
  <h4 class="font-medium text-sl-text-primary mb-2">8. Changes to This Policy</h4>
  <p class="text-sl-text-secondary text-sm">We may update this Privacy Policy. The version number and date will be updated. Continued use constitutes acceptance. Material changes will be notified via your CSU email.</p>
</section>
`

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

  // Dialog states
  const [termsOpen, setTermsOpen] = useState(false)
  const [privacyOpen, setPrivacyOpen] = useState(false)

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
      termsAccepted: false,
      privacyAccepted: false,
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
          fieldsToValidate = ['yearLevel', 'subjectsNeedHelp', 'studentAvailability']
          fieldsToValidate = [...fieldsToValidate, 'role', 'yearLevel', 'subjectsNeedHelp', 'studentAvailability']
        } else if (watchedRole === 'tutor') {
          fieldsToValidate = ['yearLevel', 'subjectsCanTutor', 'expertiseLevels', 'tutorAvailability']
          fieldsToValidate = [...fieldsToValidate, 'role', 'subjectsCanTutor', 'expertiseLevels', 'tutorAvailability']
        } else if (watchedRole === 'both') {
          fieldsToValidate = ['yearLevel', 'subjectsNeedHelp', 'studentAvailability', 'subjectsCanTutor', 'expertiseLevels', 'tutorAvailability']
          fieldsToValidate = [...fieldsToValidate, 'role', 'subjectsNeedHelp', 'subjectsCanTutor', 'yearLevel', 'studentAvailability', 'tutorAvailability', 'expertiseLevels']
        }
        break
      case 4:
        fieldsToValidate = ['password', 'confirmPassword', 'termsAccepted', 'privacyAccepted']
        break
    }

    const isValid = await trigger(fieldsToValidate)
    if (isValid && currentStep < steps.length) {
      setCurrentStep(getNextStep())
    } else if (!isValid) {
      console.error('[SignUp] Step validation failed at step', currentStep, '- fields:', Object.keys(errors))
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
      password: 4, confirmPassword: 4, termsAccepted: 4, privacyAccepted: 4,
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

    })

    // Navigate to the step with the error
    setCurrentStep(targetStep)
  }

  const onSubmit = async (data: any) => {
    console.log('[SignUp] onSubmit called with data:', data)
    setIsSubmitting(true)
    clearErrors()

    try {
      // Client-side validation before API call
      // 1. Password missing or invalid
      if (!data.password) {
        setError('password', { type: 'manual', message: 'Password is required' })
        toast({ title: 'Validation Error', description: 'Password is required', variant: 'error' })
        scrollToError('password')
        return
      }
      const pw = data.password
      const pwErrors: string[] = []
      if (pw.length < 8) pwErrors.push('at least 8 characters')
      if (!/[A-Z]/.test(pw)) pwErrors.push('one uppercase letter')
      if (!/[a-z]/.test(pw)) pwErrors.push('one lowercase letter')
      if (!/[0-9]/.test(pw)) pwErrors.push('one number')
      if (!/[^A-Za-z0-9]/.test(pw)) pwErrors.push('one special character')
      if (pwErrors.length > 0) {
        const msg = `Password must contain ${pwErrors.join(', ')}`
        setError('password', { type: 'manual', message: msg })
        toast({ title: 'Validation Error', description: msg, variant: 'error' })
        scrollToError('password')
        return
      }

      // 2. Passwords don't match
      if (data.password !== data.confirmPassword) {
        setError('confirmPassword', { type: 'manual', message: 'Passwords do not match' })
        toast({ title: 'Validation Error', description: 'Passwords do not match', variant: 'error' })
        scrollToError('confirmPassword')
        return
      }

      // 3. Either consent box unchecked
      if (!data.termsAccepted || !data.privacyAccepted) {
        const msg = 'Please read and accept the Terms and Conditions and Privacy Policy to create your account.'
        if (!data.termsAccepted) {
          setError('termsAccepted', { type: 'manual', message: 'You must accept the Terms and Conditions' })
          // Focus the terms checkbox
          const termsCheckbox = document.getElementById('termsAccepted')
          termsCheckbox?.focus()
        }
        if (!data.privacyAccepted) {
          setError('privacyAccepted', { type: 'manual', message: 'You must accept the Privacy Policy' })
          // Focus the privacy checkbox if terms is already checked
          if (data.termsAccepted) {
            const privacyCheckbox = document.getElementById('privacyAccepted')
            privacyCheckbox?.focus()
          }
        }
        toast({ title: 'Validation Error', description: msg, variant: 'error' })
        scrollToError(data.termsAccepted ? 'privacyAccepted' : 'termsAccepted')
        return
      }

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
        termsAccepted: data.termsAccepted,
        privacyAccepted: data.privacyAccepted,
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

      // Wait for auth context to fully update before navigating
      await setAuthUser(response.user)

      navigate('/dashboard')
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Registration failed. Please try again.'
      // Stay on Step 4 for API errors, show toast
      // If error belongs to an earlier field (e.g., email already used), set field error
      if (message.includes('email') || message.includes('Email')) {
        setError('email', { type: 'manual', message })
        toast({ title: 'Registration Failed', description: message, variant: 'error' })
        // Optionally navigate to step 1, but requirement says stay on Step 4 and let user choose to go back
      } else {
        toast({
          title: 'Registration Failed',
          description: message,
          variant: 'error',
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
      <div className="space-y-5 sm:space-y-6 animate-in slide-up" ref={formPanelRef}>
        <p className="text-sm text-sl-text-secondary">{subtitle}</p>

        {/* College / Academic Affiliation - shown for all roles */}
        {showCollege && (
          <div className="space-y-2" data-error-path="college">
            <CollegeSelector
              label="College / Academic Affiliation"
              value={watchedCollege || ''}
              onChange={(val) => setValue('college', val, { shouldValidate: true })}
              error={errors.college?.message}
              placeholder="Select your college"
              id="college"
            />
            <p className="text-xs text-sl-text-muted">
              Select the CSU college you are currently affiliated with.
            </p>
          </div>
        )}

        {/* Student Details Section - shown for seeker and both */}
        {(isSeeker || isBoth) && (
          <div
            role="group"
            aria-labelledby="student-details-heading"
            className="space-y-4 sm:space-y-5 p-4 sm:p-5 bg-sl-bg-input/30 border border-sl-border/50 rounded-xl"
            data-error-path="subjectsNeedHelp"
          >
            <div id="student-details-heading" className="flex items-center gap-2 text-base font-semibold text-sl-text-primary">
              <GraduationCap className="w-5 h-5 text-sl-accent-primary" aria-hidden="true" />
              Student Details
            </div>

            <YearLevelSelect
              label="Year Level"
              value={watchedYearLevel || ''}
              onChange={(val) => setValue('yearLevel', val, { shouldValidate: true })}
              error={errors.yearLevel?.message}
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
                  'w-full px-4 py-3 box-border leading-6 text-base resize-y min-h-28 bg-sl-bg-input border border-sl-border rounded-xl text-sl-text-primary placeholder-sl-text-secondary/60',
                  'transition-all duration-200',
                  'focus:border-sl-accent-primary focus:ring-2 focus:ring-sl-accent-primary/20 focus:outline-none',
                  'disabled:opacity-50 disabled:cursor-not-allowed',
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
          </div>
        )}

        {/* Tutor Details Section - shown for tutor and both */}
        {(isTutor || isBoth) && (
          <div
            role="group"
            aria-labelledby="tutor-details-heading"
            className="space-y-4 sm:space-y-5 p-4 sm:p-5 bg-sl-bg-input/30 border border-sl-border/50 rounded-xl"
            data-error-path="subjectsCanTutor"
          >
            <div id="tutor-details-heading" className="flex items-center gap-2 text-base font-semibold text-sl-text-primary">
              <UserCheck className="w-5 h-5 text-sl-accent-secondary" aria-hidden="true" />
              Tutor Details
            </div>

            <YearLevelSelect
              label="Year Level"
              value={watchedYearLevel || ''}
              onChange={(val) => setValue('yearLevel', val, { shouldValidate: true })}
              error={errors.yearLevel?.message}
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
                  'w-full px-4 py-3 box-border leading-6 text-base resize-y min-h-28 bg-sl-bg-input border border-sl-border rounded-xl text-sl-text-primary placeholder-sl-text-secondary/60',
                  'transition-all duration-200',
                  'focus:border-sl-accent-primary focus:ring-2 focus:ring-sl-accent-primary/20 focus:outline-none',
                  'disabled:opacity-50 disabled:cursor-not-allowed',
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
          </div>
        )}
      </div>
    )
  }

  const renderStep4 = () => {
    const watchedTermsAccepted = watch('termsAccepted')
    const watchedPrivacyAccepted = watch('privacyAccepted')
    const consentComplete = watchedTermsAccepted && watchedPrivacyAccepted

    return (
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
        />        {/* Consent Checkboxes */}
        <div className="space-y-3 pt-2">
          {/* Terms and Conditions */}
          <div className="flex items-start gap-3">
            <Checkbox
              id="termsAccepted"
              checked={watchedTermsAccepted}
              onCheckedChange={(checked) => setValue('termsAccepted', Boolean(checked), { shouldValidate: true })}
              aria-describedby="terms-error"
              disabled={isSubmitting}
              className="mt-0.5 shrink-0"
            />
            <div className="flex-1 min-w-0">
              <label htmlFor="termsAccepted" className="text-sm text-sl-text-primary cursor-pointer">
                I agree to the{' '}
                <button
                  type="button"
                  onClick={() => setTermsOpen(true)}
                  className="text-sl-accent-primary hover:underline font-medium focus:outline-none focus:ring-2 focus:ring-sl-accent-primary focus:ring-offset-2 focus:ring-offset-sl-bg-main rounded"
                >
                  Terms and Conditions
                </button>
              </label>
              {errors.termsAccepted && (
                <p id="terms-error" className="mt-1 text-sm text-sl-error flex items-center gap-1" role="alert">
                  <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  {errors.termsAccepted.message}
                </p>
              )}
            </div>
          </div>

          {/* Privacy Policy */}
          <div className="flex items-start gap-3">
            <Checkbox
              id="privacyAccepted"
              checked={watchedPrivacyAccepted}
              onCheckedChange={(checked) => setValue('privacyAccepted', Boolean(checked), { shouldValidate: true })}
              aria-describedby="privacy-error"
              disabled={isSubmitting}
              className="mt-0.5 shrink-0"
            />
            <div className="flex-1 min-w-0">
              <label htmlFor="privacyAccepted" className="text-sm text-sl-text-primary cursor-pointer">
                I have read and agree to the{' '}
                <button
                  type="button"
                  onClick={() => setPrivacyOpen(true)}
                  className="text-sl-accent-primary hover:underline font-medium focus:outline-none focus:ring-2 focus:ring-sl-accent-primary focus:ring-offset-2 focus:ring-offset-sl-bg-main rounded"
                >
                  Privacy Policy
                </button>
              </label>
              {errors.privacyAccepted && (
                <p id="privacy-error" className="mt-1 text-sm text-sl-error flex items-center gap-1" role="alert">
                  <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  {errors.privacyAccepted.message}
                </p>
              )}
            </div>
          </div>

          {/* Hint when not both checked */}
          {!consentComplete && (
            <p className="text-xs text-sl-text-muted flex items-center gap-1">
              <svg className="w-4 h-4 flex-shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
              Both checkboxes must be checked to create your account.
            </p>
          )}
        </div>

        {/* Terms Dialog */}
        <Dialog open={termsOpen} onOpenChange={setTermsOpen}>
          <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Terms and Conditions</DialogTitle>
              <DialogDescription>
                Version {POLICY_VERSION} · Last updated December 2024
              </DialogDescription>
            </DialogHeader>
            <div className="prose prose-invert max-w-none text-sm" dangerouslySetInnerHTML={{ __html: TERMS_CONTENT }} />
            <DialogFooter>
              <button
                type="button"
                onClick={() => setTermsOpen(false)}
                className="w-full sm:w-auto px-6 py-3.5 bg-sl-accent-primary text-white font-semibold rounded-xl transition-all duration-200 hover:bg-sl-accent-primary/90 hover:shadow-glow-primary hover:-translate-y-0.5 active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-sl-accent-primary focus:ring-offset-2 focus:ring-offset-sl-bg-main disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Close
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        {/* Privacy Dialog */}
        <Dialog open={privacyOpen} onOpenChange={setPrivacyOpen}>
          <DialogContent className="max-w-2xl max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>Privacy Policy</DialogTitle>
              <DialogDescription>
                Version {POLICY_VERSION} · Last updated December 2024
              </DialogDescription>
            </DialogHeader>
            <div className="prose prose-invert max-w-none text-sm" dangerouslySetInnerHTML={{ __html: PRIVACY_CONTENT }} />
            <DialogFooter>
              <button
                type="button"
                onClick={() => setPrivacyOpen(false)}
                className="w-full sm:w-auto px-6 py-3.5 bg-sl-accent-primary text-white font-semibold rounded-xl transition-all duration-200 hover:bg-sl-accent-primary/90 hover:shadow-glow-primary hover:-translate-y-0.5 active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-sl-accent-primary focus:ring-offset-2 focus:ring-offset-sl-bg-main disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Close
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </div>
    )
  }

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

        {currentStep === 1 && <AuthTabs />}

        <form onSubmit={handleSubmit(onSubmit, onSubmitError)} className="space-y-4 sm:space-y-5" noValidate>
          {renderStepContent()}

          <ActionArea
            currentStep={currentStep}
            totalSteps={steps.length}
            isSubmitting={isSubmitting}
            onBack={prevStep}
            onContinue={nextStep}
          />
        </form>

        <p className="mt-4 text-center text-sl-text-secondary animate-in slide-up" style={{ animationDelay: '0.3s' }}>
          Already have an account?{' '}
          <Link to="/login" className="link-text">
            Sign in
          </Link>
        </p>
      </div>
    </AuthLayout>
  )
}