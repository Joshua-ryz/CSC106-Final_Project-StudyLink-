/**
 * Dashboard Page
 * Role-based dashboard home with summary cards, upcoming sessions, and quick actions
 * Each section loads independently for resilience
 */

import { useEffect, useState, useRef, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  Calendar,
  Users,
  CheckCircle,
  Clock,
  Star,
  ArrowRight,
  Plus,
  BookOpen,
  TrendingUp,
  User,
  RefreshCw,
  AlertTriangle,
  Loader2,
  AlertCircle,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/hooks/useAuth'
import { cn, formatDate, formatTime } from '@/utils'
import { getSessions, updateSession, type Session } from '@/services/sessionService'
import { getRequests, getRequestStats, updateRequest, type TutorRequest as TutorRequestType } from '@/services/requestService'
import { getStats } from '@/services/profileService'
import { ApiError } from '@/services/api'
import { useToast } from '@/components/ui/toaster'
import { CancellationBottomSheet } from '@/components/CancellationBottomSheet'

interface StatCard {
  title: string
  value: string | number
  icon: React.ReactNode
  trend?: string
  trendUp?: boolean
  color: string
}

interface SectionState<T> {
  data: T | null
  loading: boolean
  error: string | null
  retryCount: number
}

export function Dashboard() {
  const { user } = useAuth()
  const { toast } = useToast()
  const userRole = user?.role || 'seeker'
  const isProduction = import.meta.env.PROD

  // Section states - each loads independently
  const [statsState, setStatsState] = useState<SectionState<StatCard[]>>({ data: null, loading: true, error: null, retryCount: 0 })
  const [upcomingSessionsState, setUpcomingSessionsState] = useState<SectionState<Session[]>>({ data: null, loading: true, error: null, retryCount: 0 })
  const [tutorRequestsState, setTutorRequestsState] = useState<SectionState<TutorRequestType[]>>({ data: null, loading: true, error: null, retryCount: 0 })

  // Mark as Done confirmation dialog state
  const [markDoneDialog, setMarkDoneDialog] = useState<{ open: boolean; session: Session | null; loading: boolean }>({
    open: false,
    session: null,
    loading: false,
  })

  // Cancellation bottom sheet state
  const [cancelDialog, setCancelDialog] = useState<{ open: boolean; session: Session | null; type: 'pending' | 'accepted' }>({
    open: false,
    session: null,
    type: 'pending',
  })

  // Tutor request action states
  const [acceptingRequestId, setAcceptingRequestId] = useState<string | null>(null)
  const [decliningRequestId, setDecliningRequestId] = useState<string | null>(null)

  // Timeout refs for retries
  const statsRetryRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const sessionsRetryRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const requestsRetryRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Helper: Check if session start time has passed (for "Mark as Done" eligibility)
  const isSessionPastDue = (session: Session): boolean => {
    const sessionStart = new Date(session.scheduledAt)
    const now = new Date()
    return now >= sessionStart
  }

  // Helper: Check if tutor has any past-due ACCEPTED sessions
  const hasPastDueSessions = (sessions: Session[]): boolean => {
    return sessions.some(s => s.isTutor && s.status === 'ACCEPTED' && isSessionPastDue(s))
  }

  // Handle Accept Request
  const handleAcceptRequest = useCallback(async (requestId: string) => {
    setAcceptingRequestId(requestId)
    try {
      const updated = await updateRequest(requestId, { status: 'Accepted' })
      setTutorRequestsState(prev => ({
        ...prev,
        data: prev.data?.map(r => r.id === requestId ? updated : r) ?? []
      }))
      toast({
        title: 'Request Accepted',
        description: 'Session has been confirmed. The student has been notified.',
        variant: 'success',
        onClose: () => {},
      })
    } catch (err) {
      toast({
        title: 'Error',
        description: err instanceof Error ? err.message : 'Failed to accept request',
        variant: 'error',
        onClose: () => {},
      })
    } finally {
      setAcceptingRequestId(null)
    }
  }, [toast])

  // Handle Decline Request
  const handleDeclineRequest = useCallback(async (requestId: string) => {
    setDecliningRequestId(requestId)
    try {
      // For simplicity, using a generic reason - could be enhanced with a modal like TutorRequests page
      const updated = await updateRequest(requestId, {
        status: 'Rejected',
        rejectionReason: 'Unable to accommodate at this time'
      })
      setTutorRequestsState(prev => ({
        ...prev,
        data: prev.data?.map(r => r.id === requestId ? updated : r) ?? []
      }))
      toast({
        title: 'Request Declined',
        description: 'The student has been notified.',
        variant: 'warning',
        onClose: () => {},
      })
    } catch (err) {
      toast({
        title: 'Error',
        description: err instanceof Error ? err.message : 'Failed to decline request',
        variant: 'error',
        onClose: () => {},
      })
    } finally {
      setDecliningRequestId(null)
    }
  }, [toast])

  // Handle "Mark as Done" confirmation
  const handleMarkDoneConfirm = useCallback(async () => {
    if (!markDoneDialog.session) return
    setMarkDoneDialog(prev => ({ ...prev, loading: true }))
    try {
      await updateSession(markDoneDialog.session.id, { status: 'COMPLETED' })
      // Refresh upcoming sessions
      await loadUpcomingSessions()
      // Also refresh stats if needed
      await loadStats()
      setMarkDoneDialog({ open: false, session: null, loading: false })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to mark session as done'
      alert(message)
      setMarkDoneDialog(prev => ({ ...prev, loading: false }))
    }
  }, [markDoneDialog.session])

  // Open Mark as Done dialog
  const handleMarkDoneClick = useCallback((session: Session) => {
    setMarkDoneDialog({ open: true, session, loading: false })
  }, [])

  // Open Cancellation dialog
  const handleCancelClick = useCallback((session: Session, type: 'pending' | 'accepted') => {
    setCancelDialog({ open: true, session, type })
  }, [])

  // Error message helper
  const getErrorMessage = useCallback((err: unknown): string => {
    if (err instanceof ApiError) {
      switch (err.statusCode) {
        case 401:
          return 'Session expired. Please log in again.'
        case 403:
          return 'You do not have permission to view this data.'
        case 404:
          return 'Data not found.'
        case 500:
          return 'Server error. Please try again later.'
        case 503:
          return 'Server is waking up, please wait...'
        default:
          return err.message || 'Failed to load data'
      }
    }
    if (err instanceof TypeError && err.message.includes('fetch')) {
      return 'Could not reach the server. It may be waking up...'
    }
    return 'Failed to load data'
  }, [])

  // Retryable check
  const isRetryableError = useCallback((err: unknown): boolean => {
    if (err instanceof ApiError) {
      return [500, 502, 503, 504].includes(err.statusCode)
    }
    if (err instanceof TypeError && err.message.includes('fetch')) {
      return true
    }
    return false
  }, [])

  // Generic retry handler
  const handleRetry = useCallback((
    err: unknown,
    currentRetry: number,
    maxRetries: number,
    baseDelay: number,
    setState: React.Dispatch<React.SetStateAction<SectionState<any>>>,
    loadFn: () => Promise<void>,
    retryRef: React.MutableRefObject<ReturnType<typeof setTimeout> | null>
  ) => {
    if (!isRetryableError(err) || currentRetry >= maxRetries) {
      return false
    }

    const nextRetry = currentRetry + 1
    const delay = baseDelay * Math.pow(2, currentRetry) // 2s, 4s, 8s

    setState(prev => ({ ...prev, retryCount: nextRetry, loading: true, error: null }))

    if (isProduction) {
      console.log('[Dashboard] Retrying section...', { attempt: nextRetry, delay, maxRetries })
    }

    retryRef.current = setTimeout(() => {
      loadFn()
    }, delay)

    return true
  }, [isRetryableError, isProduction])

  // ---- STATS SECTION ----
  const loadStats = useCallback(async () => {
    const maxRetries = 3
    const baseDelay = 2000
    let attempt = 0

    const attemptLoad = async () => {
      attempt++
      if (isProduction) {
        console.log('[Dashboard] Loading stats', { attempt, userRole })
      }

      try {
        const profileStats = await getStats()

        let newStats: StatCard[]

        if (userRole === 'seeker') {
          const studentStats = profileStats.student || {
            totalSessions: 0, upcomingSessions: 0, completedSessions: 0, pendingRequests: 0
          }
          newStats = [
            { title: 'Upcoming Sessions', value: studentStats.upcomingSessions, icon: <Calendar className="w-6 h-6" />, color: 'bg-sl-accent-primary/20 text-sl-accent-primary' },
            { title: 'Sessions Completed', value: studentStats.completedSessions, icon: <CheckCircle className="w-6 h-6" />, color: 'bg-sl-success/20 text-sl-success' },
            { title: 'Pending Requests', value: studentStats.pendingRequests, icon: <Clock className="w-6 h-6" />, color: 'bg-sl-warning/20 text-sl-warning' },
            { title: 'Total Sessions', value: studentStats.totalSessions, icon: <BookOpen className="w-6 h-6" />, color: 'bg-sl-accent-secondary/20 text-sl-accent-secondary' },
          ]
        } else if (userRole === 'tutor') {
          const tutorStats = profileStats.tutor || {
            totalSessions: 0, pendingRequests: 0, acceptedSessions: 0, completedSessions: 0, avgRating: 0, totalReviews: 0, hasRatings: false
          }
          const requestStats = await getRequestStats()
          newStats = [
            { title: 'Pending Requests', value: requestStats.pendingRequests, icon: <BookOpen className="w-6 h-6" />, color: 'bg-sl-warning/20 text-sl-warning' },
            { title: 'Upcoming Sessions', value: tutorStats.acceptedSessions, icon: <Calendar className="w-6 h-6" />, color: 'bg-sl-accent-primary/20 text-sl-accent-primary' },
            { title: 'Sessions Completed', value: tutorStats.completedSessions, icon: <CheckCircle className="w-6 h-6" />, color: 'bg-sl-success/20 text-sl-success' },
            { title: 'Average Rating', value: tutorStats.hasRatings ? tutorStats.avgRating.toFixed(1) : 'No ratings yet', icon: <Star className="w-6 h-6" />, color: 'bg-sl-accent-secondary/20 text-sl-accent-secondary' },
          ]
        } else {
          // Both role
          const studentStats = profileStats.student || { totalSessions: 0, upcomingSessions: 0, completedSessions: 0, pendingRequests: 0 }
          const tutorStats = profileStats.tutor || { totalSessions: 0, pendingRequests: 0, acceptedSessions: 0, completedSessions: 0, avgRating: 0, totalReviews: 0, hasRatings: false }
          const requestStats = await getRequestStats()
          newStats = [
            { title: 'Upcoming Sessions', value: (studentStats.upcomingSessions ?? 0) + (tutorStats.acceptedSessions ?? 0), icon: <Calendar className="w-6 h-6" />, color: 'bg-sl-accent-primary/20 text-sl-accent-primary' },
            { title: 'Pending Requests', value: requestStats.pendingRequests, icon: <BookOpen className="w-6 h-6" />, color: 'bg-sl-warning/20 text-sl-warning' },
            { title: 'Sessions Completed', value: (studentStats.completedSessions ?? 0) + (tutorStats.completedSessions ?? 0), icon: <CheckCircle className="w-6 h-6" />, color: 'bg-sl-success/20 text-sl-success' },
            { title: 'Average Rating', value: tutorStats.hasRatings ? tutorStats.avgRating.toFixed(1) : 'No ratings yet', icon: <Star className="w-6 h-6" />, color: 'bg-sl-accent-secondary/20 text-sl-accent-secondary' },
          ]
        }

        setStatsState({ data: newStats, loading: false, error: null, retryCount: 0 })
        if (isProduction) console.log('[Dashboard] Stats loaded')
      } catch (err) {
        if (handleRetry(err, attempt, maxRetries, baseDelay, setStatsState, attemptLoad, statsRetryRef)) {
          return
        }
        const errorMessage = getErrorMessage(err)
        setStatsState(prev => ({ ...prev, loading: false, error: errorMessage, retryCount: attempt }))
      }
    }

    attemptLoad()
  }, [userRole, getErrorMessage, handleRetry, isProduction])

  // ---- UPCOMING SESSIONS SECTION ----
  const loadUpcomingSessions = useCallback(async () => {
    const maxRetries = 3
    const baseDelay = 2000
    let attempt = 0

    const attemptLoad = async () => {
      attempt++
      if (isProduction) {
        console.log('[Dashboard] Loading upcoming sessions', { attempt, userRole })
      }

      try {
        const sessionsResponse = await getSessions({
          status: 'all',
          role: userRole === 'tutor' ? 'tutor' : userRole === 'seeker' ? 'student' : 'all',
          limit: 10,
        })

        const now = new Date()
        const nextWeek = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000)
        const filteredSessions = (sessionsResponse.data ?? [])
          .filter((s) => {
            const sessionDate = new Date(s.scheduledAt)
            return (
              sessionDate >= now &&
              sessionDate <= nextWeek &&
              ['PENDING', 'ACCEPTED'].includes(s.status)
            )
          })
          .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())
          .slice(0, 5)

        setUpcomingSessionsState({ data: filteredSessions, loading: false, error: null, retryCount: 0 })
        if (isProduction) console.log('[Dashboard] Upcoming sessions loaded', { count: filteredSessions.length })
      } catch (err) {
        if (handleRetry(err, attempt, maxRetries, baseDelay, setUpcomingSessionsState, attemptLoad, sessionsRetryRef)) {
          return
        }
        const errorMessage = getErrorMessage(err)
        setUpcomingSessionsState(prev => ({ ...prev, loading: false, error: errorMessage, retryCount: attempt }))
      }
    }

    attemptLoad()
  }, [userRole, getErrorMessage, handleRetry, isProduction])

  // ---- TUTOR REQUESTS SECTION ----
  const loadTutorRequests = useCallback(async () => {
    if (userRole !== 'tutor' && userRole !== 'both') {
      setTutorRequestsState({ data: [], loading: false, error: null, retryCount: 0 })
      return
    }

    const maxRetries = 3
    const baseDelay = 2000
    let attempt = 0

    const attemptLoad = async () => {
      attempt++
      if (isProduction) {
        console.log('[Dashboard] Loading tutor requests', { attempt, userRole })
      }

      try {
        const requestsResponse = await getRequests({ status: 'PENDING', limit: 5 })
        setTutorRequestsState({ data: requestsResponse.data ?? [], loading: false, error: null, retryCount: 0 })
        if (isProduction) console.log('[Dashboard] Tutor requests loaded', { count: requestsResponse.data?.length })
      } catch (err) {
        if (handleRetry(err, attempt, maxRetries, baseDelay, setTutorRequestsState, attemptLoad, requestsRetryRef)) {
          return
        }
        const errorMessage = getErrorMessage(err)
        setTutorRequestsState(prev => ({ ...prev, loading: false, error: errorMessage, retryCount: attempt }))
      }
    }

    attemptLoad()
  }, [userRole, getErrorMessage, handleRetry, isProduction])

  // Handle cancellation success - must be after load functions are defined
  const handleCancelSuccess = useCallback(async () => {
    // Refresh sessions and stats
    await loadUpcomingSessions()
    await loadStats()
    await loadTutorRequests()
    setCancelDialog({ open: false, session: null, type: 'pending' })
  }, [loadUpcomingSessions, loadStats, loadTutorRequests])

  // Load all sections on mount
  useEffect(() => {
    loadStats()
    loadUpcomingSessions()
    loadTutorRequests()

    return () => {
      if (statsRetryRef.current) clearTimeout(statsRetryRef.current)
      if (sessionsRetryRef.current) clearTimeout(sessionsRetryRef.current)
      if (requestsRetryRef.current) clearTimeout(requestsRetryRef.current)
    }
  }, [loadStats, loadUpcomingSessions, loadTutorRequests])

  // Helper: Section wrapper with independent loading/error/retry
  const Section = ({ children, state, onRetry, title }: {
    children: React.ReactNode
    state: SectionState<any>
    onRetry: () => void
    title: string
  }) => {
    const { loading, error, retryCount } = state

    if (loading) {
      return (
        <Card className="animate-pulse">
          <CardHeader>
            <CardTitle className="text-lg">{title}</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="flex items-center justify-center py-8">
              <Loader2 className="w-8 h-8 text-sl-accent-primary animate-spin" />
              <span className="ml-3 text-sl-text-secondary">Loading {title.toLowerCase()}...</span>
            </div>
          </CardContent>
        </Card>
      )
    }

    if (error) {
      return (
        <Card className="border-sl-error/30">
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              {title}
              <AlertTriangle className="w-4 h-4 text-sl-warning" />
            </CardTitle>
          </CardHeader>
          <CardContent className="text-center py-6">
            <div className="mx-auto mb-3 w-12 h-12 rounded-full bg-sl-error/10 flex items-center justify-center">
              <AlertTriangle className="w-6 h-6 text-sl-error" />
            </div>
            <p className="text-sl-text-secondary mb-4">{error}</p>
            {(retryCount > 0) && (
              <p className="text-sm text-sl-text-muted mb-4">
                Automatic retry attempted {retryCount} time{retryCount > 1 ? 's' : ''}.
              </p>
            )}
            <Button onClick={onRetry} className="w-full sm:w-auto">
              <RefreshCw className="w-4 h-4 mr-2" />
              Retry {title}
            </Button>
          </CardContent>
        </Card>
      )
    }

    return <>{children}</>
  }

  const getStatusColor = (status: Session['status']) => {
    switch (status) {
      case 'ACCEPTED': return 'bg-sl-success/20 text-sl-success'
      case 'PENDING': return 'bg-sl-warning/20 text-sl-warning'
      case 'DECLINED':
      case 'CANCELLED': return 'bg-sl-error/20 text-sl-error'
      case 'COMPLETED': return 'bg-sl-accent-secondary/20 text-sl-accent-secondary'
      default: return 'bg-sl-border text-sl-text-secondary'
    }
  }

  const getRoleBasedQuickActions = () => {
    if (userRole === 'seeker') {
      return [
        { label: 'Find a Tutor', href: '/find-tutor', icon: <Users className="w-5 h-5" />, primary: true },
        { label: 'Book a Session', href: '/book-session', icon: <Plus className="w-5 h-5" />, primary: false },
        { label: 'View All Sessions', href: '/my-sessions', icon: <Calendar className="w-5 h-5" />, primary: false },
      ]
    } else if (userRole === 'tutor') {
      return [
        { label: 'Manage Availability', href: '/my-availability', icon: <Calendar className="w-5 h-5" />, primary: true },
        { label: 'View Requests', href: '/tutor-requests', icon: <BookOpen className="w-5 h-5" />, primary: false },
        { label: 'View All Sessions', href: '/my-sessions', icon: <Calendar className="w-5 h-5" />, primary: false },
      ]
    } else {
      return [
        { label: 'Find a Tutor', href: '/find-tutor', icon: <Users className="w-5 h-5" />, primary: true },
        { label: 'Manage Availability', href: '/my-availability', icon: <Calendar className="w-5 h-5" />, primary: false },
        { label: 'View Requests', href: '/tutor-requests', icon: <BookOpen className="w-5 h-5" />, primary: false },
        { label: 'View All Sessions', href: '/my-sessions', icon: <Calendar className="w-5 h-5" />, primary: false },
      ]
    }
  }

  return (
    <>
      <div className="space-y-6 animate-in slide-up">
      {/* Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-sl-text-primary">
            Welcome back, {user?.fullName?.split(' ')[0] || 'User'}!
          </h1>
          <p className="text-sl-text-secondary mt-1">
            Here's what's happening with your {userRole === 'tutor' ? 'tutoring' : userRole === 'both' ? 'learning & tutoring' : 'learning'} journey.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className={cn(
            'px-3 py-1 rounded-full text-sm font-medium capitalize',
            userRole === 'seeker' && 'bg-sl-accent-primary/20 text-sl-accent-primary',
            userRole === 'tutor' && 'bg-sl-success/20 text-sl-success',
            userRole === 'both' && 'bg-sl-warning/20 text-sl-warning'
          )}>
            {userRole}
          </span>
        </div>
      </div>

      {/* Summary Cards - Stats Section */}
      <Section
        state={statsState}
        onRetry={loadStats}
        title="Summary"
      >
        {statsState.data && (
          <div className="grid grid-cols-2 gap-3 sm:gap-4">
            {statsState.data.map((stat, index) => (
              <Card key={index} className="hover:shadow-card-hover transition-shadow duration-300">
                <CardContent className="p-3 sm:p-4">
                  <div className="flex flex-col items-center text-center gap-2">
                    <div className={cn('p-2.5 rounded-xl w-10 h-10 flex items-center justify-center', stat.color)}>
                      {stat.icon}
                    </div>
                    <p className="text-2xl font-bold text-sl-text-primary">{stat.value}</p>
                    <p className="text-xs font-medium text-sl-text-secondary whitespace-normal">{stat.title}</p>
                    {stat.trend && (
                      <p className={cn('text-[10px] font-medium flex items-center gap-1', stat.trendUp ? 'text-sl-success' : 'text-sl-error')}>
                        <TrendingUp className={cn('w-3 h-3', stat.trendUp ? '' : 'rotate-180')} />
                        {stat.trend}
                      </p>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </Section>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Upcoming Sessions */}
        <div className="lg:col-span-2 space-y-6">
          {/* Needs Your Action Alert for Tutors */}
          {(userRole === 'tutor' || userRole === 'both') && upcomingSessionsState.data && hasPastDueSessions(upcomingSessionsState.data) && (
            <Card className="border-sl-warning/50 bg-sl-warning/5 animate-in slide-up">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-sl-warning flex-shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <p className="font-medium text-sl-text-primary">Sessions need your action</p>
                    <p className="text-sm text-sl-text-secondary mt-1">
                      You have accepted sessions that have passed their start time. Mark them as completed so students can leave reviews.
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-sl-text-primary">Upcoming Sessions</h2>
            <Link to="/my-sessions" className="text-sm text-sl-accent-primary hover:underline flex items-center gap-1">
              View all
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <Section
            state={upcomingSessionsState}
            onRetry={loadUpcomingSessions}
            title="Upcoming Sessions"
          >
            {upcomingSessionsState.data !== null && (
              <Card>
                <CardContent className="p-0">
                  {upcomingSessionsState.data!.length === 0 ? (
                    <div className="p-4 sm:p-6 text-center">
                      <Calendar className="w-12 h-12 text-sl-border mx-auto mb-4" />
                      <p className="text-sl-text-secondary">No upcoming sessions</p>
                      <p className="text-sm text-sl-text-muted mt-1">Book your first session to get started!</p>
                      <Link to="/book-session" className="mt-4 inline-flex items-center justify-center px-6 py-3.5 text-base font-semibold rounded-xl bg-sl-accent-primary text-white hover:bg-sl-accent-primary/90 hover:shadow-glow-primary hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card">
                        Book a Session
                      </Link>
                    </div>
                  ) : (
                    <div className="divide-y divide-sl-border">
                      {upcomingSessionsState.data!.map((session) => (
                        <div key={session.id} className="p-3 sm:p-4 hover:bg-sl-bg-secondary/50 transition-colors">
                          <div className="flex flex-col gap-3">
                            <div className="flex items-center gap-3">
                              <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0', session.isTutor ? 'bg-sl-success/20 text-sl-success' : 'bg-sl-accent-primary/20 text-sl-accent-primary')}>
                                {session.isTutor ? <Users className="w-5 h-5" /> : <BookOpen className="w-5 h-5" />}
                              </div>
                              <div className="min-w-0">
                                <p className="font-medium text-sl-text-primary truncate">{session.subject}</p>
                                {session.topic && <p className="text-sm text-sl-text-secondary truncate">{session.topic}</p>}
                                <p className={cn('text-xs font-medium mt-1 px-2 py-0.5 rounded-full', getStatusColor(session.status))}>
                                  {session.status}
                                </p>
                              </div>
                            </div>
                            <div className="space-y-2 text-sm text-sl-text-secondary">
                              <div className="flex items-center gap-2">
                                <Calendar className="w-4 h-4 flex-shrink-0" />
                                <span>{formatDate(session.scheduledAt)}</span>
                              </div>
                              <div className="flex items-center gap-2">
                                <Clock className="w-4 h-4 flex-shrink-0" />
                                <span>{formatTime(session.scheduledAt)} • {session.duration}min</span>
                              </div>
                              {session.isStudent && session.tutor && (
                                <div className="flex items-center gap-2">
                                  <User className="w-4 h-4 flex-shrink-0" />
                                  <span className="truncate">with {session.tutor.fullName}</span>
                                </div>
                              )}
                              {session.isTutor && session.student && (
                                <div className="flex items-center gap-2">
                                  <User className="w-4 h-4 flex-shrink-0" />
                                  <span className="truncate">with {session.student.fullName}</span>
                                </div>
                              )}
                            </div>
                            {session.status === 'ACCEPTED' && session.isTutor && isSessionPastDue(session) && (
                              <Button
                                onClick={() => handleMarkDoneClick(session)}
                                disabled={markDoneDialog.loading}
                                className="w-full min-h-[44px]"
                              >
                                {markDoneDialog.loading && markDoneDialog.session?.id === session.id ? (
                                  <>
                                    <Loader2 className="w-4 h-4 animate-spin mr-2" />
                                    Marking as Done...
                                  </>
                                ) : (
                                  'Mark as Done'
                                )}
                              </Button>
                            )}
                            {session.isStudent && (session.status === 'PENDING' || session.status === 'ACCEPTED') && (
                              <Button
                                variant="secondary"
                                className="w-full min-h-[44px] bg-sl-error/10 text-sl-error hover:bg-sl-error/20 border-sl-error/30"
                                onClick={() => handleCancelClick(session, session.status === 'PENDING' ? 'pending' : 'accepted')}
                              >
                                {session.status === 'PENDING' ? 'Cancel Request' : 'Cancel Session'}
                              </Button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}
          </Section>
        </div>

        {/* Tutor Requests / Quick Actions Sidebar */}
        <div className="space-y-6">
          {userRole === 'tutor' || userRole === 'both' ? (
            <>
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-semibold text-sl-text-primary">Tutor Requests</h2>
                <Link to="/tutor-requests" className="text-sm text-sl-accent-primary hover:underline flex items-center gap-1">
                  View all
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>

              <Section
                state={tutorRequestsState}
                onRetry={loadTutorRequests}
                title="Tutor Requests"
              >
                {tutorRequestsState.data !== null && (
                  <Card>
                    <CardContent className="p-0">
                      {tutorRequestsState.data!.length === 0 ? (
                        <div className="p-4 sm:p-6 text-center">
                          <BookOpen className="w-12 h-12 text-sl-border mx-auto mb-4" />
                          <p className="text-sl-text-secondary">No pending requests</p>
                          <p className="text-sm text-sl-text-muted mt-1">New session requests will appear here</p>
                        </div>
                      ) : (
                        <div className="divide-y divide-sl-border">
                          {tutorRequestsState.data!.map((request) => (
                            <div key={request.id} className="p-3 sm:p-4 hover:bg-sl-bg-secondary/50 transition-colors">
                              <div className="flex flex-col gap-3">
                                <div className="flex items-start gap-3">
                                  <div className="w-10 h-10 rounded-xl bg-sl-warning/20 text-sl-warning flex items-center justify-center flex-shrink-0">
                                    <BookOpen className="w-5 h-5" />
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <p className="font-medium text-sl-text-primary truncate">{request.student.fullName}</p>
                                    <p className="text-sm text-sl-text-secondary truncate">{request.subject}</p>
                                    {request.topic && <p className="text-xs text-sl-text-muted mt-1 truncate">{request.topic}</p>}
                                  </div>
                                </div>
                                <div className="space-y-2 text-sm text-sl-text-secondary">
                                  <div className="flex items-center gap-2">
                                    <Calendar className="w-4 h-4 flex-shrink-0" />
                                    <span>{formatDate(request.scheduledAt)}</span>
                                  </div>
                                  <div className="flex items-center gap-2">
                                    <Clock className="w-4 h-4 flex-shrink-0" />
                                    <span>{request.duration}min</span>
                                  </div>
                                  {request.notes && (
                                    <p className="text-xs text-sl-text-muted line-clamp-1">{request.notes}</p>
                                  )}
                                </div>
                                <div className="flex gap-2">
                                  <Button
                                    size="sm"
                                    variant="primary"
                                    className="flex-1"
                                    onClick={() => handleAcceptRequest(request.id)}
                                    disabled={acceptingRequestId === request.id}
                                  >
                                    {acceptingRequestId === request.id ? (
                                      <>
                                        <Loader2 className="w-4 h-4 animate-spin mr-2" />
                                        Accepting...
                                      </>
                                    ) : (
                                      'Accept'
                                    )}
                                  </Button>
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    className="flex-1 bg-sl-error/10 text-sl-error hover:bg-sl-error/20 border-sl-error/30"
                                    onClick={() => handleDeclineRequest(request.id)}
                                    disabled={decliningRequestId === request.id}
                                  >
                                    {decliningRequestId === request.id ? (
                                      <>
                                        <Loader2 className="w-4 h-4 animate-spin mr-2" />
                                        Declining...
                                      </>
                                    ) : (
                                      'Decline'
                                    )}
                                  </Button>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </CardContent>
                  </Card>
                )}
              </Section>
            </>
          ) : (
            <>
              {/* Quick Actions for Seeker */}
              <Section
                state={{ data: true, loading: false, error: null, retryCount: 0 }}
                onRetry={() => {}}
                title="Quick Actions"
              >
                <Card>
                  <CardHeader>
                    <CardTitle className="text-lg">Quick Actions</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    {getRoleBasedQuickActions().map((action, index) => (
                      <Link
                        key={index}
                        to={action.href}
                        className={cn(
                          'flex items-center gap-3 px-6 py-3.5 text-base font-semibold rounded-xl transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card w-full',
                          action.primary
                            ? 'bg-sl-accent-primary text-white hover:bg-sl-accent-primary/90 hover:shadow-glow-primary hover:-translate-y-0.5 active:scale-[0.98]'
                            : 'bg-sl-bg-secondary text-sl-text-primary border border-sl-border hover:bg-sl-bg-input hover:border-sl-accent-primary/50 hover:text-sl-accent-primary active:scale-[0.98]'
                        )}
                      >
                        <span className="flex-shrink-0 w-5 h-5">{action.icon}</span>
                        {action.label}
                      </Link>
                    ))}
                  </CardContent>
                </Card>
              </Section>
            </>
          )}
        </div>
      </div>
    </div>

    {/* Mark as Done Confirmation Dialog */}
    {markDoneDialog.open && markDoneDialog.session && (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 animate-in fade-in" role="dialog" aria-modal="true" aria-labelledby="mark-done-title">
        <div className="w-full max-w-md bg-sl-bg-card rounded-2xl shadow-xl p-6 animate-in slide-up">
          <h3 id="mark-done-title" className="text-lg font-semibold text-sl-text-primary mb-2">Mark Session as Completed</h3>
          <p className="text-sl-text-secondary text-sm mb-6">
            Are you sure you want to mark <strong>{markDoneDialog.session.subject}</strong> as completed?
            The student will be notified and can leave a review.
          </p>
          <div className="flex gap-3 justify-end">
            <Button variant="secondary" onClick={() => setMarkDoneDialog({ open: false, session: null, loading: false })} disabled={markDoneDialog.loading} className="min-w-[100px]">
              Cancel
            </Button>
            <Button variant="primary" onClick={handleMarkDoneConfirm} disabled={markDoneDialog.loading} className="min-w-[100px]">
              {markDoneDialog.loading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin mr-2" />
                  Confirm
                </>
              ) : (
                'Yes, Mark as Done'
              )}
            </Button>
          </div>
        </div>
      </div>
    )}

    {/* Cancellation Bottom Sheet */}
    <CancellationBottomSheet
      request={cancelDialog.session}
      requestType={cancelDialog.type}
      isOpen={cancelDialog.open}
      onClose={() => setCancelDialog({ open: false, session: null, type: 'pending' })}
      onSuccess={handleCancelSuccess}
    />
    </>
  )
}