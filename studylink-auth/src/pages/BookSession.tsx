/**
 * Book Session Page
 * Form to book a tutoring session with selected tutor
 * Mobile-first: compact tutor card + bottom sheet picker
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { Link } from 'react-router-dom'
import {
  Calendar,
  Clock,
  BookOpen,
  User,
  ArrowLeft,
  ChevronDown,
  AlertCircle,
  Edit,
  Search,
  CheckCircle,
  Star,
} from 'lucide-react'
import { SectionCard } from '@/components/ui/section-card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Avatar } from '@/components/ui/avatar'
import { FormSelect, SelectItem } from '@/components/ui/form-select'
import { DateStrip } from '@/components/ui/date-strip'
import { TimeSlotGrid } from '@/components/ui/time-slot-grid'
import { ToggleGroup, type SegmentedControlItem } from '@/components/ui/segmented-control'
import { cn, formatDate, formatTime, formatCurrency, getInitials } from '@/utils'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useToast } from '@/components/ui/toaster'
import { getTutors, getAvailabilitySlots, getRecentTutors, type Tutor } from '@/services/tutorService'
import { createSession } from '@/services/sessionService'
import { ApiError } from '@/services/api'
import { TutorPickerSheet } from '@/components/TutorPickerSheet'
import { useAuth } from '@/hooks/useAuth'

const durationItems = [
  { value: '60', label: '60 min', subLabel: '1 hour' },
  { value: '90', label: '90 min', subLabel: '1.5 hours' },
  { value: '120', label: '120 min', subLabel: '2 hours' },
] as const

const bookingSchema = z.object({
  tutorId: z.string().min(1, 'Please select a tutor'),
  subject: z.string().min(1, 'Subject is required'),
  topic: z.string().min(1, 'Topic is required'),
  date: z.string().min(1, 'Date is required'),
  startTime: z.string().min(1, 'Start time is required'),
  duration: z.union([
    z.literal('60'),
    z.literal('90'),
    z.literal('120'),
  ]).refine((val) => val !== undefined, { message: 'Duration is required' }),
  notes: z.string().optional(),
  meetingType: z.union([
    z.literal('online'),
    z.literal('in-person'),
  ]).refine((val) => val !== undefined, { message: 'Meeting type is required' }),
})

type BookingFormData = z.infer<typeof bookingSchema>

export function BookSession() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { toast } = useToast()
  const [allTutors, setAllTutors] = useState<Tutor[]>([])
  const [selectedTutor, setSelectedTutor] = useState<Tutor | null>(null)
  const [availableDates, setAvailableDates] = useState<string[]>([])
  const [availableSlots, setAvailableSlots] = useState<string[]>([])
  const [tutorAvailability, setTutorAvailability] = useState<{ morning?: boolean; afternoon?: boolean; evening?: boolean } | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [loadingSlots, setLoadingSlots] = useState(false)
  const [loadingTutors, setLoadingTutors] = useState(true)
  const [showTutorPicker, setShowTutorPicker] = useState(false)
  const [recentTutorIds, setRecentTutorIds] = useState<string[]>([])
  const [tutorsError, setTutorsError] = useState<string | null>(null)
  const initialTutorHandled = useRef(false)

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setError,
    formState: { errors },
  } = useForm<BookingFormData>({
    resolver: zodResolver(bookingSchema),
    defaultValues: {
      tutorId: '',
      subject: '',
      topic: '',
      date: '',
      startTime: '',
      duration: '60',
      notes: '',
      meetingType: 'online',
    },
  })

  const watchedTutorId = watch('tutorId')
  const watchedSubject = watch('subject')
  const watchedDate = watch('date')
  const watchedDuration = watch('duration')
  const watchedStartTime = watch('startTime')
  const watchedMeetingType = watch('meetingType')

  // Load all tutors on mount
  useEffect(() => {
    const loadTutors = async () => {
      setLoadingTutors(true)
      setTutorsError(null)
      try {
        // Backend validation allows max limit of 50
        const response = await getTutors({ limit: 50, sortBy: 'rating', sortOrder: 'desc' })
        setAllTutors(response.data)
      } catch (err) {
        console.error('Failed to load tutors:', err)
        const errorMessage = err instanceof Error ? err.message : 'Failed to load tutors. Please try again.'
        setTutorsError(errorMessage)
        // Don't show toast here - let the sheet handle the error state
      } finally {
        setLoadingTutors(false)
      }
    }
    loadTutors()

    // Load recent tutors (requires authentication)
    const loadRecentTutors = async () => {
      try {
        const recent = await getRecentTutors()
        setRecentTutorIds(recent.map(t => t.id))
      } catch (err) {
        // Silently fail - recent tutors is a nice-to-have feature
        console.debug('Could not load recent tutors:', err)
      }
    }
    if (user) {
      loadRecentTutors()
    }
  }, [toast, user])

  // Generate available dates (next 30 days)
  useEffect(() => {
    const dates: string[] = []
    const today = new Date()
    for (let i = 1; i <= 30; i++) {
      const date = new Date(today)
      date.setDate(date.getDate() + i)
      dates.push(date.toISOString().split('T')[0])
    }
    setAvailableDates(dates)
  }, [])

  // Reset dependent fields when tutor changes
  const handleTutorChange = useCallback((tutor: Tutor | null) => {
    setSelectedTutor(tutor)
    if (tutor) {
      setValue('tutorId', tutor.id)
      // Auto-select first subject if only one, otherwise clear
      setValue('subject', tutor.subjects.length === 1 ? tutor.subjects[0] : '')
    } else {
      setValue('tutorId', '')
      setValue('subject', '')
    }
    // Always reset date and time when tutor changes
    setValue('date', '')
    setValue('startTime', '')
    setAvailableSlots([])
    setTutorAvailability(null)
    setShowTutorPicker(false)
  }, [setValue])

  // Load available slots when tutor and date change
  useEffect(() => {
    const loadSlots = async () => {
      if (!watchedTutorId || !watchedDate || !selectedTutor) {
        setAvailableSlots([])
        setTutorAvailability(null)
        return
      }

      setLoadingSlots(true)
      try {
        // Use userId (user_id) for availability API, not tutor_profile_id
        const response = await getAvailabilitySlots(selectedTutor.userId, watchedDate)
        setAvailableSlots(response.availableSlots)
        setTutorAvailability(response.tutorAvailability)
      } catch (err) {
        console.error('Failed to load availability:', err)
        setAvailableSlots([])
        setTutorAvailability(null)
      } finally {
        setLoadingSlots(false)
      }
    }
    loadSlots()
  }, [watchedTutorId, watchedDate, selectedTutor])

  // Pre-select tutor from URL param (deep linking) - only once
  useEffect(() => {
    if (initialTutorHandled.current) return
    const tutorId = searchParams.get('tutorId')
    if (tutorId && allTutors.length > 0) {
      const tutor = allTutors.find(t => t.id === tutorId)
      if (tutor) {
        handleTutorChange(tutor)
        initialTutorHandled.current = true
      }
    }
  }, [searchParams, allTutors, handleTutorChange])

  const onSubmit = async (data: BookingFormData) => {
    setIsSubmitting(true)
    try {
      // Calculate end time from start time + duration
      const [hours, minutes] = data.startTime.split(':').map(Number)
      const startMinutes = hours * 60 + minutes
      const endMinutes = startMinutes + parseInt(data.duration, 10)
      const endHours = Math.floor(endMinutes / 60)
      const endMins = endMinutes % 60
      const preferredEndTime = `${endHours.toString().padStart(2, '0')}:${endMins.toString().padStart(2, '0')}`

      // Transform to backend expected format
      const sessionData = {
        tutorId: data.tutorId,
        subject: data.subject,
        topic: data.topic,
        preferredDate: data.date,
        preferredStartTime: data.startTime,
        preferredEndTime,
        sessionMode: data.meetingType === 'online' ? 'Online' : 'In_person' as 'Online' | 'In_person',
        locationOrLink: data.meetingType === 'online' ? 'Video call link will be provided' : '',
        details: data.notes,
      }

      console.log('[BookSession] Submitting session data:', sessionData)
      await createSession(sessionData)

      toast({
        title: 'Session Requested!',
        description: `Your session request has been sent to ${selectedTutor?.name}. You'll be notified when they respond.`,
        variant: 'success',
        
      })

      navigate('/my-sessions')
    } catch (error) {
      // Handle structured validation errors from backend
      if (error instanceof ApiError && error.errors) {
        // Map backend field names to form field names
        const fieldMap: Record<string, keyof BookingFormData | 'preferredEndTime' | 'sessionMode' | 'locationOrLink' | 'details'> = {
          tutorId: 'tutorId',
          subject: 'subject',
          topic: 'topic',
          preferredDate: 'date',
          preferredStartTime: 'startTime',
          preferredEndTime: 'preferredEndTime',
          sessionMode: 'meetingType',
          locationOrLink: 'locationOrLink',
          details: 'notes',
        }

        Object.entries(error.errors).forEach(([backendField, messages]) => {
          const formField = fieldMap[backendField]
          if (formField && formField !== 'preferredEndTime' && formField !== 'locationOrLink') {
            setError(formField as keyof BookingFormData, { type: 'server', message: messages[0] })
          }
        })

        // Show toast for non-form fields or general error
        const nonFormErrors = Object.entries(error.errors)
          .filter(([field]) => !fieldMap[field] || fieldMap[field] === 'preferredEndTime' || fieldMap[field] === 'locationOrLink')
          .flatMap(([, messages]) => messages)

        // Check for self-booking error
        if (nonFormErrors.some(e => e.toLowerCase().includes('yourself') || e.toLowerCase().includes('self'))) {
          toast({
            title: 'Cannot Book Yourself',
            description: 'You cannot book a session with yourself. Please choose a different tutor.',
            variant: 'error',
            
          })
          return
        }

        if (nonFormErrors.length > 0) {
          toast({
            title: 'Booking Failed',
            description: nonFormErrors.join(', '),
            variant: 'error',
            
          })
        } else {
          toast({
            title: 'Booking Failed',
            description: 'Please check the highlighted fields below.',
            variant: 'error',
            
          })
        }
      } else {
        // Generic error fallback
        const errorMessage = error instanceof Error ? error.message : 'Something went wrong. Please try again.'

        // Check for self-booking error in message
        if (errorMessage.toLowerCase().includes('yourself') || errorMessage.toLowerCase().includes('self')) {
          toast({
            title: 'Cannot Book Yourself',
            description: 'You cannot book a session with yourself. Please choose a different tutor.',
            variant: 'error',
            
          })
          return
        }

        toast({
          title: 'Booking Failed',
          description: errorMessage,
          variant: 'error',
          
        })
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  const canSubmit = selectedTutor && watchedDate && watchedStartTime && watchedTutorId

  // Loading state
  if (loadingTutors) {
    return (
      <div className="max-w-3xl mx-auto space-y-4 sm:space-y-6 animate-in slide-up">
        <div className="flex items-center justify-center min-h-[40vh]">
          <div className="flex flex-col items-center gap-4">
            <div className="w-8 h-8 border-4 border-sl-accent-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-sl-text-secondary">Loading tutors...</p>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="max-w-3xl mx-auto space-y-4 sm:space-y-6 animate-in slide-up">
      {/* Header - Back link on its own line above title */}
      <div className="space-y-3 sm:space-y-4">
        <Link to="/find-tutor" className="inline-flex items-center gap-1 px-3 py-2 text-sm font-medium text-sl-text-secondary hover:text-sl-accent-primary hover:bg-sl-bg-secondary rounded-lg transition-all duration-200 min-h-[44px]">
          <ArrowLeft className="w-4 h-4" />
          <span className="hidden sm:inline">Back to Tutors</span>
        </Link>
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-sl-text-primary">Book a Session</h1>
          <p className="text-sl-text-secondary">Schedule your tutoring session</p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 sm:space-y-6" noValidate>
        {/* Tutor Selection - Compact Card with Visual Redesign */}
        <SectionCard
          title="Tutor"
          icon={<User className="w-5 h-5" />}
          className="animate-in slide-up"
          contentClassName="pt-0"
        >
          {selectedTutor ? (
            // Selected Tutor Card - Rich visual state
            <div className="relative overflow-hidden rounded-xl border-2 bg-sl-bg-card transition-all duration-300"
              style={{
                borderColor: selectedTutor.hourlyRate ? 'hsl(var(--sl-accent-primary) / 0.3)' : 'hsl(var(--sl-border))',
                boxShadow: '0 0 20px hsl(var(--sl-accent-primary) / 0.08)',
              }}
            >
              <div className="flex items-start gap-3 p-4">
                {/* Avatar with gradient ring */}
                <div className="relative flex-shrink-0">
                  <div className="relative">
                    <Avatar
                      src={selectedTutor.profilePicture || undefined}
                      fallback={getInitials(selectedTutor.name)}
                      size="xl"
                      className="relative z-10 ring-2 ring-sl-bg-card"
                    />
                    {!selectedTutor.profilePicture && (
                      <div
                        className="absolute inset-0 rounded-full opacity-20 pointer-events-none"
                        style={{
                          background: `linear-gradient(135deg, hsl(${Math.abs(selectedTutor.name.split('').reduce((a, c) => a + c.charCodeAt(0), 0)) % 360}, 70%, 55%), hsl(${(Math.abs(selectedTutor.name.split('').reduce((a, c) => a + c.charCodeAt(0), 0)) + 40) % 360}, 70%, 55%))`,
                        }}
                        aria-hidden="true"
                      />
                    )}
                    {/* Verified check badge */}
                    <span className="absolute -bottom-1 -right-1 flex items-center justify-center w-5 h-5 rounded-full bg-sl-accent-primary text-white ring-2 ring-sl-bg-card">
                      <CheckCircle className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>

                {/* Info */}
                <div className="flex-1 min-w-0">
                  <h3 className="font-semibold text-sl-text-primary truncate">{selectedTutor.name}</h3>

                  <div className="flex items-center gap-2 mt-1.5 flex-wrap">
                    {/* Rating or New badge */}
                    {selectedTutor.rating > 0 ? (
                      <span className="flex items-center gap-1 text-sm text-sl-text-secondary">
                        <Star className="w-3.5 h-3.5 fill-current text-amber-400" aria-hidden="true" />
                        <span className="font-medium">{selectedTutor.rating.toFixed(1)}</span>
                        <span className="text-sl-text-muted">({selectedTutor.reviewCount})</span>
                      </span>
                    ) : (
                      <Badge variant="secondary" className="gap-1 text-xs">
                        <Star className="w-3 h-3" aria-hidden="true" />
                        New
                      </Badge>
                    )}

                    {/* Subject chips */}
                    <div className="flex flex-wrap gap-1.5 ml-auto">
                      {selectedTutor.subjects.slice(0, 2).map((subject) => (
                        <Badge key={subject} variant="outline" className="text-xs gap-1">
                          {subject}
                        </Badge>
                      ))}
                      {selectedTutor.subjects.length > 2 && (
                        <Badge variant="outline" className="text-xs gap-1 text-sl-text-muted">
                          +{selectedTutor.subjects.length - 2}
                        </Badge>
                      )}
                    </div>
                  </div>
                </div>

                {/* Rate & Change button */}
                <div className="flex flex-col items-end gap-2 flex-shrink-0">
                  {selectedTutor.hourlyRate && (
                    <span className="font-semibold text-sl-text-primary whitespace-nowrap">
                      {formatCurrency(selectedTutor.hourlyRate)}/hr
                    </span>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setShowTutorPicker(true)}
                    className="min-h-[40px] min-w-[40px] p-2 rounded-xl transition-all hover:bg-sl-accent-primary/10"
                    aria-label="Change tutor"
                  >
                    <Edit className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </div>
          ) : (
            // Empty State - Dashed border card with gradient circle
            <button
              type="button"
              onClick={() => setShowTutorPicker(true)}
              className="w-full min-h-[72px] p-4 rounded-xl border-2 border-dashed border-sl-border/50 bg-sl-bg-secondary/30 flex items-center gap-4 transition-all duration-300 hover:border-sl-accent-primary hover:bg-sl-accent-primary/10 hover:shadow-glow-primary active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card group"
              aria-label="Choose a tutor"
            >
              {/* Gradient circle with search icon */}
              <div className="flex-shrink-0 w-12 h-12 rounded-full flex items-center justify-center relative overflow-hidden group-hover:scale-110 transition-transform duration-300"
                style={{
                  background: 'linear-gradient(135deg, hsl(var(--sl-accent-primary)) 0%, hsl(var(--sl-accent-secondary)) 100%)',
                }}
              >
                <Search className="w-6 h-6 text-white group-hover:rotate-12 transition-transform duration-300" aria-hidden="true" />
              </div>

              <div className="flex-1 text-left min-w-0">
                <p className="font-semibold text-sl-text-primary group-hover:text-sl-accent-primary transition-colors duration-300">Choose your tutor</p>
                <p className="text-sm text-sl-text-secondary mt-0.5">Search by name or subject</p>
              </div>

              <ChevronDown className="w-5 h-5 text-sl-text-muted flex-shrink-0 group-hover:text-sl-accent-primary group-hover:translate-y-0.5 transition-all duration-300" aria-hidden="true" />
            </button>
          )}
          {errors.tutorId && (
            <p className="mt-2 text-sm text-sl-error flex items-center gap-1">
              <AlertCircle className="w-4 h-4" />
              {errors.tutorId.message}
            </p>
          )}
        </SectionCard>

        {/* Session Details */}
        <SectionCard
          title="Session Details"
          icon={<BookOpen className="w-5 h-5" />}
          className="animate-in slide-up"
          contentClassName="pt-0"
        >
          <div className="space-y-4 sm:space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div>
                <Label htmlFor="subject">Subject</Label>
                <FormSelect
                  value={watchedSubject}
                  onValueChange={(value: string) => setValue('subject', value)}
                  placeholder={selectedTutor ? "Select subject" : "Select a tutor first"}
                  disabled={!selectedTutor}
                  aria-describedby={!selectedTutor ? "subject-hint" : undefined}
                >
                  {selectedTutor?.subjects.map((s) => (
                    <SelectItem key={s} value={s}>{s}</SelectItem>
                  ))}
                </FormSelect>
                {!selectedTutor && (
                  <p id="subject-hint" className="mt-1.5 text-sm text-sl-text-muted">
                    Choose a tutor first to see available subjects
                  </p>
                )}
                {errors.subject && <p className="mt-1 text-sm text-sl-error">{errors.subject.message}</p>}
              </div>

              <div>
                <Label htmlFor="topic">Topic / Focus Area</Label>
                <Input
                  id="topic"
                  placeholder="e.g., Derivatives, Limits, Chain Rule"
                  {...register('topic')}
                  className="h-13"
                />
                {errors.topic && <p className="mt-1 text-sm text-sl-error">{errors.topic.message}</p>}
              </div>
            </div>

            <div>
              <Label htmlFor="notes">Notes (Optional)</Label>
              <Textarea
                id="notes"
                placeholder="What would you like to focus on? Any specific problems or materials to review?"
                {...register('notes')}
                rows={4}
                className="min-h-32 py-3 resize-y"
              />
            </div>

            <div>
              <Label>Meeting Type</Label>
            <div className="flex flex-col sm:flex-row gap-3 sm:gap-4 mt-2">
              <label className={cn(
                'flex-1 flex items-center justify-center gap-2 p-3 sm:p-4 rounded-xl border-2 cursor-pointer transition-all min-h-[44px]',
                watchedMeetingType === 'online'
                  ? 'border-sl-accent-primary bg-sl-accent-primary/10'
                  : 'border-sl-border hover:border-sl-accent-primary/50'
              )}>
                <input
                  type="radio"
                  value="online"
                  {...register('meetingType')}
                  className="sr-only"
                />
                <div className="flex flex-col items-center gap-1">
                  <span className="text-2xl">💻</span>
                  <span className="font-medium">Online</span>
                  <span className="text-xs text-sl-text-muted">Video call</span>
                </div>
              </label>
              <label className={cn(
                'flex-1 flex items-center justify-center gap-2 p-3 sm:p-4 rounded-xl border-2 cursor-pointer transition-all min-h-[44px]',
                watchedMeetingType === 'in-person'
                  ? 'border-sl-accent-primary bg-sl-accent-primary/10'
                  : 'border-sl-border hover:border-sl-accent-primary/50'
              )}>
                <input
                  type="radio"
                  value="in-person"
                  {...register('meetingType')}
                  className="sr-only"
                />
                <div className="flex flex-col items-center gap-1">
                  <span className="text-2xl">📍</span>
                  <span className="font-medium">In-Person</span>
                  <span className="text-xs text-sl-text-muted">Campus meetup</span>
                </div>
              </label>
            </div>
          </div>
        </div>
        </SectionCard>

        {/* Schedule */}
        <SectionCard
          title="Date & Time"
          icon={<Calendar className="w-5 h-5" />}
          className="animate-in slide-up"
          contentClassName="pt-0"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
            <div className="sm:col-span-2">
              <Label htmlFor="date">Date</Label>
              <DateStrip
                value={watchedDate}
                onChange={(date) => setValue('date', date)}
                disabled={!selectedTutor}
                minDate={new Date()}
                maxDate={availableDates.length > 0 ? new Date(availableDates[availableDates.length - 1]) : undefined}
              />
              {errors.date && <p className="mt-1 text-sm text-sl-error">{errors.date.message}</p>}
            </div>

            <div className="sm:col-span-2">
              <Label htmlFor="startTime" className="block mb-3">Start Time</Label>
              <TimeSlotGrid
                value={watchedStartTime}
                onChange={(time) => setValue('startTime', time)}
                availableSlots={availableSlots}
                selectedDate={watchedDate}
                disabled={!watchedDate || loadingSlots || !selectedTutor}
              />
              {errors.startTime && <p className="mt-1 text-sm text-sl-error">{errors.startTime.message}</p>}
              {!loadingSlots && availableSlots.length === 0 && watchedDate && selectedTutor && (
                <p className="mt-1 text-sm text-sl-text-muted">
                  {tutorAvailability && Object.values(tutorAvailability).some(v => v)
                    ? 'All slots are booked for this day, or the tutor is not available on this day.'
                    : 'Please ask the tutor to set their weekly availability in their profile settings.'}
                </p>
              )}
            </div>

            <div>
              <Label htmlFor="duration" className="block mb-3">Duration</Label>
              <ToggleGroup
                value={watchedDuration}
                onValueChange={(v: string) => setValue('duration', v as '60' | '90' | '120')}
                items={durationItems as unknown as SegmentedControlItem[]}
                variant="grid"
                showSubLabelOnMobile
                className="border border-sl-border p-2"
              />
              {errors.duration && <p className="mt-1 text-sm text-sl-error">{errors.duration.message}</p>}
            </div>
          </div>
        </SectionCard>

        {/* Session Summary */}
        {selectedTutor && watchedDate && watchedStartTime && (
          <SectionCard
            title="Session Summary"
            icon={<Clock className="w-5 h-5" />}
            className="animate-in slide-up bg-sl-accent-primary/5 border-sl-accent-primary/20"
            contentClassName="pt-0"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-sl-accent-primary/20 flex items-center justify-center flex-shrink-0">
                <Clock className="w-5 h-5 text-sl-accent-primary" />
              </div>
              <div className="min-w-0">
                <p className="font-medium text-sl-text-primary">Session Summary</p>
                <p className="text-sm text-sl-text-secondary truncate">
                  {(() => {
                    const startMinutes = parseInt(watchedStartTime.split(':')[0]) * 60 + parseInt(watchedStartTime.split(':')[1])
                    const endMinutes = startMinutes + parseInt(watchedDuration)
                    const endHours = Math.floor(endMinutes / 60)
                    const endMins = endMinutes % 60
                    const endTime = `${endHours.toString().padStart(2, '0')}:${endMins.toString().padStart(2, '0')}`
                    return `${formatDate(watchedDate, { weekday: 'short', month: 'short', day: 'numeric' })} · ${formatTime(`2000-01-01T${watchedStartTime}:00`)} – ${formatTime(`2000-01-01T${endTime}:00`)} (${watchedDuration} min)`
                  })()}
                </p>
                <p className="text-sm text-sl-text-secondary truncate mt-1">
                  {selectedTutor.name} • {watchedMeetingType === 'online' ? '💻 Online' : '📍 In-Person'}
                </p>
              </div>
            </div>
          </SectionCard>
        )}

        {/* Submit */}
        <div className="flex flex-col sm:flex-row gap-3 pt-2 sm:pt-4">
          <Link
            to="/find-tutor"
            className="flex-1 inline-flex items-center justify-center px-4 sm:px-6 py-3 text-sm sm:text-base font-semibold rounded-xl bg-sl-bg-secondary text-sl-text-primary border border-sl-border hover:bg-sl-bg-input hover:border-sl-accent-primary/50 hover:text-sl-accent-primary active:scale-[0.98] transition-all duration-200 min-h-[44px]"
          >
            Cancel
          </Link>
          <Button
            type="submit"
            variant="primary"
            loading={isSubmitting}
            className="flex-1 min-h-[44px]"
            disabled={!canSubmit}
          >
            Request Session
            <ChevronDown className="w-4 h-4 ml-2" />
          </Button>
        </div>
      </form>

      {/* Tutor Picker Sheet */}
      <TutorPickerSheet
        isOpen={showTutorPicker}
        onClose={() => setShowTutorPicker(false)}
        onSelect={handleTutorChange}
        tutors={allTutors}
        selectedTutorId={selectedTutor?.id}
        initialTutorId={searchParams.get('tutorId') || undefined}
        currentUserId={user?.id}
        recentTutorIds={recentTutorIds}
        isLoading={loadingTutors}
        error={tutorsError}
        onRetry={() => {
          // Trigger reload by updating a key or calling the load function
          // For simplicity, we'll just re-run the effect by toggling a state
          setLoadingTutors(true)
          setTutorsError(null)
          getTutors({ limit: 50, sortBy: 'rating', sortOrder: 'desc' })
            .then(response => {
              setAllTutors(response.data)
              setLoadingTutors(false)
            })
            .catch(err => {
              console.error('Failed to load tutors:', err)
              const errorMessage = err instanceof Error ? err.message : 'Failed to load tutors. Please try again.'
              setTutorsError(errorMessage)
              setLoadingTutors(false)
            })
        }}
      />
    </div>
  )
}