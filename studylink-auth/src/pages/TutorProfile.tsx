/**
 * Tutor Profile Page
 * Full tutor profile view with photo, bio, subjects, availability, reviews, and request session button
 */

import { useState, useEffect } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  Star,
  BookOpen,
  Calendar,
  Clock,
  MessageSquare,
  ChevronLeft,
  UserCheck,
  Award,
  DollarSign,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { getTutorById, type TutorDetail } from '@/services/tutorService'
import { useToast } from '@/components/ui/toaster'
import { cn } from '@/utils'

const expertiseLabels: Record<string, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
}

const dayLabels: Record<string, string> = {
  MON: 'Monday',
  TUE: 'Tuesday',
  WED: 'Wednesday',
  THU: 'Thursday',
  FRI: 'Friday',
  SAT: 'Saturday',
  SUN: 'Sunday',
}

const timeSlotLabels: Record<string, string> = {
  morning: 'Morning (8AM-12PM)',
  afternoon: 'Afternoon (12PM-5PM)',
  evening: 'Evening (5PM-9PM)',
}

export function TutorProfile() {
  const { id } = useParams()
  const { toast } = useToast()
  const [tutor, setTutor] = useState<TutorDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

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

  if (loading) {
    return (
      <div className="space-y-6 animate-in slide-up">
        <div className="animate-pulse space-y-6">
          <div className="flex items-center gap-6">
            <div className="w-24 h-24 rounded-full bg-sl-bg-input" />
            <div className="flex-1 space-y-3">
              <div className="h-8 w-1/3 bg-sl-bg-input rounded" />
              <div className="h-5 w-1/4 bg-sl-bg-input rounded" />
              <div className="h-5 w-1/2 bg-sl-bg-input rounded" />
            </div>
          </div>
          <div className="h-32 bg-sl-bg-input rounded-xl" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="h-48 bg-sl-bg-input rounded-xl" />
            <div className="h-48 bg-sl-bg-input rounded-xl" />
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
      {/* Header with Photo and Basic Info */}
      <Card>
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row md:items-center gap-6">
            {/* Avatar */}
            <div className="flex-shrink-0">
              <Avatar
                src={tutor.profilePicture || undefined}
                alt={tutor.name}
                fallback={getInitials(tutor.name)}
                size="xl"
                className="ring-4 ring-sl-bg-card"
              />
            </div>

            {/* Name, Rating, Role */}
            <div className="flex-1 text-center md:text-left">
              <div className="flex items-center justify-center md:justify-start gap-2 mb-2">
                <h1 className="text-2xl font-bold text-sl-text-primary">{tutor.name}</h1>
                <Badge variant="secondary" className="capitalize">
                  {tutor.role === 'both' ? 'Tutor & Student' : tutor.role}
                </Badge>
              </div>

              <div className="flex items-center justify-center md:justify-start gap-4 mb-3">
                <div className="flex items-center gap-1 text-yellow-500">
                  <Star className="w-5 h-5 fill-current" />
                  <span className="font-semibold text-lg">{tutor.rating.toFixed(1)}</span>
                  <span className="text-sl-text-muted">({tutor.reviewCount} reviews)</span>
                </div>
                {tutor.sessionsCount > 0 && (
                  <div className="flex items-center gap-1 text-sl-accent-primary">
                    <Award className="w-5 h-5" />
                    <span className="font-medium">{tutor.sessionsCount} sessions completed</span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-center md:justify-start gap-4 text-sl-text-secondary text-sm">
                {tutor.course && (
                  <span className="flex items-center gap-1">
                    <BookOpen className="w-4 h-4" />
                    {tutor.course}
                  </span>
                )}
                {tutor.user.yearLevel && (
                  <span className="flex items-center gap-1">
                    <Award className="w-4 h-4" />
                    Year {tutor.user.yearLevel}
                  </span>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column - Bio & Subjects */}
        <div className="lg:col-span-2 space-y-6">
          {/* About / Bio */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserCheck className="w-5 h-5" />
                About
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sl-text-secondary whitespace-pre-wrap">
                {tutor.bio || tutor.about || 'No bio available. This tutor hasn\'t added a description yet.'}
              </p>
            </CardContent>
          </Card>

          {/* Subjects & Expertise */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <BookOpen className="w-5 h-5" />
                Subjects & Expertise
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-4">
                {tutor.subjects.length > 0 ? (
                  tutor.subjects.map((subject) => (
                    <div key={subject} className="flex items-center justify-between p-4 bg-sl-bg-input/50 border border-sl-border/50 rounded-xl">
                      <div className="flex items-center gap-3">
                        <BookOpen className="w-5 h-5 text-sl-accent-primary" />
                        <span className="font-medium text-sl-text-primary">{subject}</span>
                      </div>
                      <Badge variant="outline" className="capitalize">
                        {expertiseLabels[tutor.expertise] || tutor.expertise}
                      </Badge>
                    </div>
                  ))
                ) : (
                  <p className="text-sl-text-muted text-center py-4">No subjects listed</p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Availability */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Calendar className="w-5 h-5" />
                Weekly Availability
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {Object.entries(tutor.availability).map(([day, slots]) => {
                  const activeSlots = Object.entries(slots || {})
                    .filter(([, v]) => v)
                    .map(([slot]) => slot)
                  return activeSlots.length > 0 ? (
                    <div key={day} className="flex items-center gap-4 p-3 bg-sl-bg-input/50 border border-sl-border/50 rounded-xl">
                      <span className="font-medium text-sl-text-primary w-28">{dayLabels[day] || day}</span>
                      <div className="flex flex-wrap gap-2">
                        {activeSlots.map((slot) => (
                          <Badge key={slot} variant="secondary" className="gap-1">
                            <Clock className="w-3 h-3" />
                            {timeSlotLabels[slot] || slot}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  ) : null
                })}
                {Object.entries(tutor.availability).every(([, slots]) => !Object.values(slots || {}).some(v => v)) && (
                  <p className="text-sl-text-muted text-center py-4">No availability specified</p>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Reviews */}
          {tutor.recentReviews.length > 0 && (
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Star className="w-5 h-5 fill-yellow-500 text-yellow-500" />
                  Recent Reviews
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-4">
                  {tutor.recentReviews.map((review) => (
                    <div key={review.id} className="p-4 bg-sl-bg-input/50 border border-sl-border/50 rounded-xl">
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <Avatar
                            fallback={review.studentName.charAt(0).toUpperCase()}
                            size="sm"
                          />
                          <span className="font-medium text-sl-text-primary">{review.studentName}</span>
                        </div>
                        <div className="flex items-center gap-1 text-yellow-500">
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
                        <p className="text-sl-text-secondary text-sm">{review.comment}</p>
                      )}
                      <p className="text-xs text-sl-text-muted mt-2">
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

        {/* Right Column - Action Card */}
        <div className="lg:col-span-1">
          <Card className="sticky top-24">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <DollarSign className="w-5 h-5" />
                Rate
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="text-center">
                <p className="text-3xl font-bold text-sl-text-primary">₱{tutor.hourlyRate || 'N/A'}</p>
                <p className="text-sl-text-muted">per hour</p>
              </div>

              <div className="p-4 bg-sl-bg-input/50 border border-sl-border/50 rounded-xl space-y-3">
                <div className="flex items-center gap-3 text-sm">
                  <UserCheck className="w-5 h-5 text-sl-accent-primary flex-shrink-0" />
                  <span className="text-sl-text-secondary">Verified CSU Student</span>
                </div>
                <div className="flex items-center gap-3 text-sm">
                  <Star className="w-5 h-5 text-yellow-500 flex-shrink-0" />
                  <span className="text-sl-text-secondary">{tutor.rating.toFixed(1)} rating • {tutor.reviewCount} reviews</span>
                </div>
                {tutor.sessionsCount > 0 && (
                  <div className="flex items-center gap-3 text-sm">
                    <Award className="w-5 h-5 text-sl-accent-primary flex-shrink-0" />
                    <span className="text-sl-text-secondary">{tutor.sessionsCount} sessions completed</span>
                  </div>
                )}
                <div className="flex items-center gap-3 text-sm">
                  <MessageSquare className="w-5 h-5 text-sl-accent-secondary flex-shrink-0" />
                  <span className="text-sl-text-secondary">Responds within 24 hours</span>
                </div>
              </div>

              {/* Request Session Button */}
              <Link
                to={`/book-session?tutor=${tutor.id}`}
                className="w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base font-semibold rounded-xl bg-sl-accent-primary text-white hover:bg-sl-accent-primary/90 hover:shadow-glow-primary hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card"
              >
                Request Session
                <MessageSquare className="w-4 h-4" />
              </Link>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}