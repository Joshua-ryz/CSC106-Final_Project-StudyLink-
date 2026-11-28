/**
 * Tutor Profile Page
 * Full tutor profile view with photo, bio, subjects, availability, reviews, and request session button
 * Enhanced with polished visual design matching StudyLink's design system
 */

import { useState, useEffect } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import {
  Star,
  BookOpen,
  Calendar,
  MessageSquare,
  ChevronLeft,
  UserCheck,
  Award,
  Check,
  Sparkles,
  Loader2,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { getTutorById, type TutorDetail, type Availability } from '@/services/tutorService'
import { createConversation } from '@/services/conversationService'
import { useToast } from '@/components/ui/toaster'
import { useAuth } from '@/hooks/useAuth'
import { cn } from '@/utils'

const expertiseLabels: Record<string, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
}

const dayLabelsFull: Record<string, string> = {
  MON: 'Monday',
  TUE: 'Tuesday',
  WED: 'Wednesday',
  THU: 'Thursday',
  FRI: 'Friday',
  SAT: 'Saturday',
  SUN: 'Sunday',
}

const timeSlotShort: Record<string, string> = {
  morning: '8AM–12PM',
  afternoon: '12PM–5PM',
  evening: '5PM–9PM',
}

// Map display day keys to availability object keys
const dayKeyMap: Record<string, keyof Availability> = {
  MON: 'monday',
  TUE: 'tuesday',
  WED: 'wednesday',
  THU: 'thursday',
  FRI: 'friday',
  SAT: 'saturday',
  SUN: 'sunday',
}

// Color coding for expertise levels
const expertiseColors: Record<string, { bg: string; text: string; border: string; icon: string }> = {
  beginner: {
    bg: 'bg-emerald-500/15',
    text: 'text-emerald-400',
    border: 'border-emerald-500/30',
    icon: '🌱',
  },
  intermediate: {
    bg: 'bg-amber-500/15',
    text: 'text-amber-400',
    border: 'border-amber-500/30',
    icon: '⚡',
  },
  advanced: {
    bg: 'bg-rose-500/15',
    text: 'text-rose-400',
    border: 'border-rose-500/30',
    icon: '🔥',
  },
}

// Color coding for time slots
const timeSlotColors: Record<string, { bg: string; text: string; border: string }> = {
  morning: { bg: 'bg-sky-500/15', text: 'text-sky-400', border: 'border-sky-500/30' },
  afternoon: { bg: 'bg-amber-500/15', text: 'text-amber-400', border: 'border-amber-500/30' },
  evening: { bg: 'bg-purple-500/15', text: 'text-purple-400', border: 'border-purple-500/30' },
}

export function TutorProfile() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const { toast } = useToast()
  const [tutor, setTutor] = useState<TutorDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [messaging, setMessaging] = useState(false)

  useEffect(() => {
    const loadTutor = async () => {
      if (!id) return
      try {
        setLoading(true)
        const data = await getTutorById(id)
        setTutor(data)
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to load tutor profile'
        setError(message)
        toast({
          title: 'Error',
          description: message,
          variant: 'error',
          onClose: () => {},
        })
      } finally {
        setLoading(false)
      }
    }
    loadTutor()
  }, [id, toast])

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }

  // Handle starting a conversation with the tutor
  const handleMessage = async () => {
    if (!tutor || !user) return

    setMessaging(true)
    try {
      // Use tutor.userId (the user_id) not tutor.id (tutor_profile_id)
      const response = await createConversation({ participantId: tutor.userId })
      const conversation = response.data
      toast({
        title: 'Opening Chat',
        description: `Starting conversation with ${tutor.name}`,
        variant: 'default',
        onClose: () => {},
      })
      navigate(`/messages/${conversation.id}`)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to start conversation'
      if (message.includes('confirmed session') || message.includes('403') || message.includes('forbidden')) {
        toast({
          title: 'Messaging Not Available',
          description: 'You can only message this tutor once you have a confirmed session together (accepted or completed request).',
          variant: 'warning',
          onClose: () => {},
        })
      } else {
        toast({
          title: 'Error',
          description: message,
          variant: 'error',
          onClose: () => {},
        })
      }
    } finally {
      setMessaging(false)
    }
  }

  // Determine expertise level for color coding (using tutor's overall expertise)
  const expertiseColor = expertiseColors[tutor?.expertise || 'intermediate'] || expertiseColors.intermediate

  if (loading) {
    return (
      <div className="space-y-6 animate-in slide-up">
        <div className="animate-pulse space-y-6">
          {/* Hero skeleton */}
          <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-sl-bg-card via-sl-bg-secondary to-sl-bg-card p-8">
            <div className="flex flex-col md:flex-row md:items-center gap-6 relative z-10">
              <div className="w-28 h-28 rounded-2xl bg-sl-bg-input mx-auto md:mx-0" />
              <div className="flex-1 text-center md:text-left space-y-3">
                <div className="h-10 w-2/3 bg-sl-bg-input rounded mx-auto md:mx-0" />
                <div className="h-6 w-1/2 bg-sl-bg-input rounded mx-auto md:mx-0" />
                <div className="h-5 w-1/3 bg-sl-bg-input rounded mx-auto md:mx-0" />
              </div>
            </div>
          </div>
          {/* Content skeleton */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-2 space-y-6">
              <div className="h-48 bg-sl-bg-card rounded-2xl" />
              <div className="h-56 bg-sl-bg-card rounded-2xl" />
              <div className="h-72 bg-sl-bg-card rounded-2xl" />
            </div>
            <div className="lg:col-span-1">
              <div className="h-80 bg-sl-bg-card rounded-2xl sticky top-24" />
            </div>
          </div>
        </div>
      </div>
    )
  }

  if (error || !tutor) {
    return (
      <div className="space-y-6 animate-in slide-up">
        <Card className="text-center py-12">
          <CardContent>
            <UserCheck className="w-16 h-16 text-sl-border mx-auto mb-4" />
            <h3 className="text-lg font-medium text-sl-text-primary mb-2">Tutor Not Found</h3>
            <p className="text-sl-text-secondary">This tutor profile doesn't exist or is no longer available.</p>
            <Link to="/find-tutor" className="mt-4 inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base font-semibold rounded-xl bg-sl-accent-primary text-white hover:bg-sl-accent-primary/90 transition-all duration-200">
              <ChevronLeft className="w-4 h-4" />
              Back to Find Tutor
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="space-y-6 animate-in slide-up">
      {/* ===== HERO SECTION ===== */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-br from-sl-accent-primary/10 via-sl-bg-card to-sl-bg-secondary border border-sl-accent-primary/10">
        {/* Subtle decorative background elements */}
        <div className="absolute -top-1/2 -right-1/2 w-96 h-96 bg-sl-accent-primary/5 rounded-full blur-3xl" aria-hidden="true" />
        <div className="absolute -bottom-1/2 -left-1/2 w-96 h-96 bg-sl-accent-secondary/5 rounded-full blur-3xl" aria-hidden="true" />

        <div className="relative p-6 md:p-8">
          <div className="flex flex-col md:flex-row md:items-center gap-6">
            {/* Avatar with enhanced styling */}
            <div className="relative flex-shrink-0 mx-auto md:mx-0">
              <div className="relative">
                <Avatar
                  src={tutor.profilePicture || undefined}
                  alt={tutor.name}
                  fallback={getInitials(tutor.name)}
                  size="xl"
                  className="ring-4 ring-sl-bg-card shadow-[0_0_0_1px_rgba(119,117,245,0.3),_0_20px_40px_rgba(0,0,0,0.3)] transition-all duration-300 hover:ring-4 hover:ring-sl-accent-primary/50 hover:scale-[1.02]"
                />
                {/* Online/Verified indicator */}
                <div className="absolute -bottom-1 -right-1 w-7 h-7 bg-sl-success text-white rounded-full flex items-center justify-center ring-4 ring-sl-bg-card shadow-glow-primary">
                  <Check className="w-4 h-4" />
                </div>
              </div>
            </div>

            {/* Name, Rating, Role */}
            <div className="flex-1 text-center md:text-left">
              <div className="flex items-center justify-center md:justify-start gap-2 mb-3 flex-wrap">
                <h1 className="text-3xl md:text-4xl font-bold text-sl-text-primary tracking-tight">{tutor.name}</h1>
                <Badge variant="secondary" className="capitalize text-sm px-3 py-1">
                  {tutor.role === 'both' ? 'Tutor & Student' : tutor.role === 'tutor' ? 'Tutor' : 'Student'}
                </Badge>
              </div>

              <div className="flex items-center justify-center md:justify-start gap-4 mb-4 flex-wrap">
                <div className="flex items-center gap-1.5 text-yellow-500">
                  <Star className="w-5 h-5 fill-current" />
                  <span className="font-semibold text-lg text-sl-text-primary">{tutor.rating.toFixed(1)}</span>
                  <span className="text-sl-text-muted">({tutor.reviewCount} reviews)</span>
                </div>
                {tutor.sessionsCount > 0 && (
                  <div className="flex items-center gap-1.5 text-sl-accent-primary bg-sl-accent-primary/10 px-3 py-1.5 rounded-full">
                    <Award className="w-4 h-4" />
                    <span className="font-medium text-sm">{tutor.sessionsCount} sessions completed</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-center md:justify-start gap-4 text-sl-text-secondary text-sm">
                {tutor.course && (
                  <span className="flex items-center gap-1.5">
                    <BookOpen className="w-4 h-4" />
                    {tutor.course}
                  </span>
                )}
                {tutor.user.yearLevel && (
                  <span className="flex items-center gap-1.5">
                    <Award className="w-4 h-4" />
                    Year {tutor.user.yearLevel}
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* ===== MAIN CONTENT GRID ===== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* ===== LEFT COLUMN ===== */}
        <div className="lg:col-span-2 space-y-6">
          {/* --- ABOUT / BIO CARD --- */}
          <Card className="bg-sl-bg-card border-sl-border/50 hover:border-sl-accent-primary/20 transition-all duration-300 animate-in slide-up" style={{ animationDelay: '50ms' }}>
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-sl-accent-primary" />
                About
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="bg-sl-bg-secondary/50 rounded-xl p-6 border border-sl-border/30">
                <p className="text-sl-text-secondary whitespace-pre-wrap leading-relaxed text-base">
                  {tutor.bio || tutor.about || 'No bio available. This tutor hasn\'t added a description yet.'}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* --- SUBJECTS & EXPERTISE CARD --- */}
          <Card className="bg-sl-bg-card border-sl-border/50 hover:border-sl-accent-primary/20 transition-all duration-300 animate-in slide-up" style={{ animationDelay: '100ms' }}>
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="w-5 h-5 text-sl-accent-primary" />
                Subjects & Expertise
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              {tutor.subjects.length > 0 ? (
                <div className="space-y-3">
                  {tutor.subjects.map((subject, index) => {
                    // Get per-subject expertise from expertiseLevels
                    const subjectExpertise = tutor.expertiseLevels?.[subject] || tutor.expertise
                    const colors = expertiseColors[subjectExpertise] || expertiseColors.intermediate

                    return (
                      <div
                        key={subject}
                        className={cn(
                          'flex items-center justify-between p-4 rounded-xl border transition-all duration-200 animate-in slide-up',
                          'bg-sl-bg-secondary/30 border-sl-border/50 hover:border-sl-accent-primary/30 hover:bg-sl-bg-secondary/50 hover:shadow-[0_0_20px_rgba(119,117,245,0.05)] hover:-translate-x-1',
                          index % 2 === 0 ? '' : 'bg-sl-bg-secondary/20'
                        )}
                        style={{ animationDelay: `${150 + index * 30}ms` }}
                      >
                        <div className="flex items-center gap-4">
                          <div className={cn(
                            'w-11 h-11 rounded-xl flex items-center justify-center text-xl font-medium',
                            colors.bg,
                            colors.text,
                            colors.border
                          )}>
                            {colors.icon}
                          </div>
                          <div>
                            <p className="font-semibold text-sl-text-primary text-lg">{subject}</p>
                            <Badge variant="outline" className={cn('capitalize text-xs px-2 py-0.5', colors.text, colors.border)}>
                              {expertiseLabels[subjectExpertise] || subjectExpertise}
                            </Badge>
                          </div>
                        </div>
                        <Sparkles className="w-5 h-5 text-sl-accent-primary/50" />
                      </div>
                    )
                  })}
                </div>
              ) : (
                <div className="text-center py-8">
                  <BookOpen className="w-12 h-12 text-sl-border mx-auto mb-3" />
                  <p className="text-sl-text-muted">No subjects listed</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* --- WEEKLY AVAILABILITY CARD --- */}
          <Card className="bg-sl-bg-card border-sl-border/50 hover:border-sl-accent-primary/20 transition-all duration-300 animate-in slide-up" style={{ animationDelay: '150ms' }}>
            <CardHeader className="pb-4">
              <CardTitle className="flex items-center gap-2">
                <Calendar className="w-5 h-5 text-sl-accent-primary" />
                Weekly Availability
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-sl-border/50">
                      <th className="text-left py-3 px-4 font-medium text-sl-text-muted text-sm w-28">Day</th>
                      {['morning', 'afternoon', 'evening'].map((slot) => (
                        <th key={slot} className="text-center py-3 px-2 font-medium text-sl-text-muted text-xs uppercase tracking-wider">
                          {timeSlotShort[slot]}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'].map((day, dayIndex) => {
                      const availKey = dayKeyMap[day]
                      const slots = tutor.availability[availKey] || { morning: false, afternoon: false, evening: false }
                      return (
                        <tr
                          key={day}
                          className={cn(
                            'border-b border-sl-border/30 transition-colors',
                            dayIndex % 2 === 0 ? 'bg-sl-bg-secondary/20' : 'bg-transparent',
                            'hover:bg-sl-accent-primary/5'
                          )}
                        >
                          <td className="py-4 px-4 font-medium text-sl-text-primary w-28">
                            {dayLabelsFull[day]}
                          </td>
                          {['morning', 'afternoon', 'evening'].map((slot) => {
                            const isAvailable = slots[slot as keyof typeof slots]
                            const colors = timeSlotColors[slot]
                            return (
                              <td key={slot} className="py-3 px-2 text-center">
                                {isAvailable ? (
                                  <span className={cn(
                                    'inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-200 hover:scale-105',
                                    colors.bg,
                                    colors.text,
                                    colors.border
                                  )}>
                                    <span className="w-1.5 h-1.5 rounded-full bg-current animate-pulse" />
                                    Available
                                  </span>
                                ) : (
                                  <span className="text-sl-text-muted text-xs">—</span>
                                )}
                              </td>
                            )
                          })}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {Object.entries(tutor.availability).every(([, slots]) => !Object.values(slots || {}).some(v => v)) && (
                <div className="text-center py-8">
                  <Calendar className="w-12 h-12 text-sl-border mx-auto mb-3" />
                  <p className="text-sl-text-muted">No availability specified</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* --- REVIEWS CARD --- */}
          {tutor.recentReviews.length > 0 && (
            <Card className="bg-sl-bg-card border-sl-border/50 hover:border-sl-accent-primary/20 transition-all duration-300 animate-in slide-up" style={{ animationDelay: '200ms' }}>
              <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2">
                  <Star className="w-5 h-5 fill-yellow-500 text-yellow-500" />
                  Recent Reviews
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <div className="space-y-4">
                  {tutor.recentReviews.map((review, index) => (
                    <div
                      key={review.id}
                      className={cn(
                        'p-4 rounded-xl border transition-all duration-200 animate-in slide-up',
                        'bg-sl-bg-secondary/30 border-sl-border/50 hover:border-sl-accent-primary/30 hover:bg-sl-bg-secondary/50',
                        index % 2 === 0 ? '' : 'bg-sl-bg-secondary/20'
                      )}
                      style={{ animationDelay: `${250 + index * 30}ms` }}
                    >
                      <div className="flex items-center justify-between mb-3">
                        <div className="flex items-center gap-3">
                          <Avatar
                            fallback={review.studentName.charAt(0).toUpperCase()}
                            size="sm"
                          />
                          <span className="font-medium text-sl-text-primary">{review.studentName}</span>
                        </div>
                        <div className="flex items-center gap-0.5 text-yellow-500">
                          {Array.from({ length: 5 }, (_, i) => (
                            <Star
                              key={i}
                              className={cn(
                                'w-4 h-4',
                                i < review.score ? 'fill-current' : 'text-sl-border'
                              )}
                            />
                          ))}
                        </div>
                      </div>
                      {review.comment && (
                        <p className="text-sl-text-secondary text-sm leading-relaxed mb-2">{review.comment}</p>
                      )}
                      <p className="text-xs text-sl-text-muted">
                        {new Date(review.createdAt).toLocaleDateString(undefined, {
                          month: 'short',
                          day: 'numeric',
                          year: 'numeric',
                        })}
                      </p>
                    </div>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        {/* ===== RIGHT COLUMN - ACTION CARD ===== */}
        <div className="lg:col-span-1">
          <Card className="sticky top-24 bg-sl-bg-card border-sl-border/50 hover:border-sl-accent-primary/20 transition-all duration-300 animate-in slide-up" style={{ animationDelay: '250ms' }}>
            <CardHeader className="pb-4 border-b border-sl-border/50">
              <CardTitle className="flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-sl-accent-primary" />
                Tutor Info
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-5 pt-4">
              {/* Trust Signals */}
              <div className="space-y-3">
                <div className="flex items-center gap-3 p-3 bg-sl-bg-secondary/50 rounded-xl border border-sl-border/50 transition-colors hover:border-sl-accent-primary/30">
                  <div className="w-10 h-10 rounded-xl bg-sl-accent-primary/15 flex items-center justify-center flex-shrink-0">
                    <UserCheck className="w-5 h-5 text-sl-accent-primary" />
                  </div>
                  <span className="text-sl-text-secondary text-sm font-medium">Verified CSU Student</span>
                </div>

                <div className="flex items-center gap-3 p-3 bg-sl-bg-secondary/50 rounded-xl border border-sl-border/50 transition-colors hover:border-sl-accent-primary/30">
                  <div className="w-10 h-10 rounded-xl bg-yellow-500/15 flex items-center justify-center flex-shrink-0">
                    <Star className="w-5 h-5 text-yellow-500" />
                  </div>
                  <span className="text-sl-text-secondary text-sm font-medium">{tutor.rating.toFixed(1)} rating • {tutor.reviewCount} reviews</span>
                </div>

                {tutor.sessionsCount > 0 && (
                  <div className="flex items-center gap-3 p-3 bg-sl-bg-secondary/50 rounded-xl border border-sl-border/50 transition-colors hover:border-sl-accent-primary/30">
                    <div className="w-10 h-10 rounded-xl bg-sl-accent-primary/15 flex items-center justify-center flex-shrink-0">
                      <Award className="w-5 h-5 text-sl-accent-primary" />
                    </div>
                    <span className="text-sl-text-secondary text-sm font-medium">{tutor.sessionsCount} sessions completed</span>
                  </div>
                )}

                <div className="flex items-center gap-3 p-3 bg-sl-bg-secondary/50 rounded-xl border border-sl-border/50 transition-colors hover:border-sl-accent-primary/30">
                  <div className="w-10 h-10 rounded-xl bg-sl-accent-secondary/15 flex items-center justify-center flex-shrink-0">
                    <MessageSquare className="w-5 h-5 text-sl-accent-secondary" />
                  </div>
                  <span className="text-sl-text-secondary text-sm font-medium">Responds within 24 hours</span>
                </div>
              </div>

              {/* Request Session Button */}
              <Link
                to={`/book-session?tutor=${tutor.id}`}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-4 text-base font-semibold rounded-xl bg-sl-accent-primary text-white hover:bg-sl-accent-primary/90 hover:shadow-glow-primary hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card group"
              >
                <span>Request Session</span>
                <MessageSquare className="w-4 h-4 group-hover:translate-x-1 transition-transform duration-200" />
              </Link>

              {/* Message Button */}
              <Button
                onClick={handleMessage}
                disabled={messaging || !user}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base font-semibold rounded-xl bg-sl-bg-secondary text-sl-text-primary border border-sl-border hover:bg-sl-bg-input hover:border-sl-accent-primary/50 hover:text-sl-accent-primary active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card"
              >
                {messaging ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Starting chat...</span>
                  </>
                ) : (
                  <>
                    <MessageSquare className="w-4 h-4" />
                    <span>Message</span>
                  </>
                )}
              </Button>
              {!user && (
                <p className="text-xs text-center text-sl-text-muted">
                  <a href="/login" className="text-sl-accent-primary hover:underline">Log in</a> to message this tutor
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}