/**
 * My Sessions Page
 * Tabbed view of upcoming, past, and cancelled sessions
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  Calendar,
  Clock,
  CheckCircle,
  XCircle,
  Star,
  Filter,
  BookOpen,
  Users,
  User,
  AlertCircle,
  Loader2,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn, formatDate, formatTime } from '@/utils'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/components/ui/toaster'
import { getSessions, updateSession, type Session, type SessionStatus } from '@/services/sessionService'
import { updateRequest } from '@/services/requestService'
import { ReviewBottomSheet } from '@/components/ReviewBottomSheet'
import { CancellationDialog } from '@/components/CancellationDialog'

type Tab = 'upcoming' | 'past' | 'cancelled'

const getStatusBadge = (status: SessionStatus) => {
  const variants: Record<SessionStatus, { variant: 'default' | 'success' | 'warning' | 'error' | 'secondary'; label: string }> = {
    PENDING: { variant: 'warning', label: 'Pending' },
    ACCEPTED: { variant: 'success', label: 'Accepted' },
    DECLINED: { variant: 'error', label: 'Declined' },
    CANCELLED: { variant: 'error', label: 'Cancelled' },
    COMPLETED: { variant: 'default', label: 'Completed' },
  }
  return variants[status]
}

const getStatusIcon = (status: SessionStatus) => {
  switch (status) {
    case 'PENDING':
      return <Clock className="w-4 h-4 text-sl-warning" />
    case 'ACCEPTED':
      return <CheckCircle className="w-4 h-4 text-sl-success" />
    case 'DECLINED':
    case 'CANCELLED':
      return <XCircle className="w-4 h-4 text-sl-error" />
    case 'COMPLETED':
      return <CheckCircle className="w-4 h-4 text-sl-accent-secondary" />
    default:
      return <Clock className="w-4 h-4 text-sl-text-muted" />
  }
}

export function MySessions() {
  const { user } = useAuth()
  const { toast } = useToast()
  const userRole = user?.role || 'seeker'
  const [searchParams] = useSearchParams()
  const [activeTab, setActiveTab] = useState<Tab>('upcoming')
  const [searchQuery, setSearchQuery] = useState('')
  const [filterStatus, setFilterStatus] = useState<SessionStatus | 'all'>('all')
  const [sessions, setSessions] = useState<Session[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  })
  const [highlightedSessionId, setHighlightedSessionId] = useState<string | null>(null)
  const requestIdHandled = useRef(false)

  // Mark as Done confirmation dialog state
  const [markDoneDialog, setMarkDoneDialog] = useState<{ open: boolean; session: Session | null; loading: boolean }>({
    open: false,
    session: null,
    loading: false,
  })

  // Review bottom sheet state
  const [reviewDialog, setReviewDialog] = useState<{ open: boolean; session: Session | null }>({
    open: false,
    session: null,
  })

  // Cancellation dialog state
  const [cancelDialog, setCancelDialog] = useState<{ open: boolean; session: Session | null }>({
    open: false,
    session: null,
  })

  // Tutor request action states
  const [acceptingSessionId, setAcceptingSessionId] = useState<string | null>(null)
  const [decliningSessionId, setDecliningSessionId] = useState<string | null>(null)

  // Determine role filter based on user role and active tab
  const getRoleFilter = (): 'student' | 'tutor' | 'all' => {
    if (user?.role === 'seeker') return 'student'
    if (user?.role === 'tutor') return 'tutor'
    return 'all'
  }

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

  // Load sessions
  const loadSessions = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      // Map tab to frontend SessionStatus (service converts to backend format)
      // For 'cancelled' tab, we fetch 'all' and filter locally to include both 'Cancelled' and 'Rejected'
      const statusMap: Record<Tab, SessionStatus | 'all'> = {
        upcoming: 'all', // Show both PENDING and ACCEPTED
        past: 'COMPLETED',
        cancelled: 'all', // Fetch all, filter locally for CANCELLED + DECLINED
      }
      const roleFilter = getRoleFilter()
      const statusFilter = statusMap[activeTab]
      console.log('[MySessions] Loading sessions:', { activeTab, roleFilter, statusFilter, userRole: user?.role })
      const response = await getSessions({
        status: statusFilter,
        role: roleFilter,
        page: pagination.page,
        limit: pagination.limit,
      })
      console.log('[MySessions] Received sessions:', response.data?.length, response.data)
      setSessions(response.data ?? [])
      setPagination(prev => ({
        ...prev,
        page: response.pagination.page,
        total: response.pagination.total,
        totalPages: response.pagination.totalPages,
      }))
    } catch (err) {
      setError('Failed to load sessions. Please try again.')
      console.error('MySessions error:', err)
    } finally {
      setLoading(false)
    }
  }, [activeTab, pagination.page, pagination.limit, user?.role])

  // Handle requestId from URL - find and highlight the session, switch to correct tab
  useEffect(() => {
    const requestId = searchParams.get('requestId')
    if (requestId && !requestIdHandled.current) {
      requestIdHandled.current = true
      // Fetch all sessions to find the one with matching requestId
      getSessions({
        status: 'all',
        role: 'all',
        page: 1,
        limit: 100, // Fetch enough to find it
      }).then(response => {
        const foundSession = response.data.find(s => s.id === requestId)
        if (foundSession) {
          // Determine which tab to switch to
          let targetTab: Tab
          if (foundSession.status === 'PENDING' || foundSession.status === 'ACCEPTED') {
            targetTab = 'upcoming'
          } else if (foundSession.status === 'COMPLETED') {
            targetTab = 'past'
          } else {
            targetTab = 'cancelled'
          }
          setActiveTab(targetTab)
          // The loadSessions effect will fire due to activeTab change
          // After sessions load, highlight the session
          setHighlightedSessionId(requestId)
        } else {
          // Session not found or not user's
          toast({
            title: 'Session not found',
            description: 'The requested session could not be found or you do not have access to it.',
            variant: 'warning',
          })
        }
      }).catch(() => {
        toast({
          title: 'Error',
          description: 'Failed to locate the session.',
          variant: 'error',
        })
      })
    }
  }, [searchParams, toast])

  // Reset requestIdHandled when searchParams changes (e.g., different requestId)
  useEffect(() => {
    if (searchParams.get('requestId')) {
      requestIdHandled.current = false
    }
  }, [searchParams])

  // Scroll to highlighted session after render
  useEffect(() => {
    if (highlightedSessionId) {
      const element = document.getElementById('highlighted-session')
      if (element) {
        element.scrollIntoView({ behavior: 'smooth', block: 'center' })
        // Clear highlight after a delay
        setTimeout(() => setHighlightedSessionId(null), 5000)
      }
    }
  }, [highlightedSessionId])

  // Handle review submission success
  const handleReviewSuccess = useCallback(() => {
    loadSessions()
    setReviewDialog({ open: false, session: null })
  }, [loadSessions])

  // Handle "Mark as Done" confirmation
  const handleMarkDoneConfirm = useCallback(async () => {
    if (!markDoneDialog.session) return
    setMarkDoneDialog(prev => ({ ...prev, loading: true }))
    try {
      await updateSession(markDoneDialog.session.id, { status: 'COMPLETED' })
      // Refresh sessions
      await loadSessions()
      setMarkDoneDialog({ open: false, session: null, loading: false })
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to mark session as done'
      alert(message)
      setMarkDoneDialog(prev => ({ ...prev, loading: false }))
    }
  }, [markDoneDialog.session, loadSessions])

  // Open Mark as Done dialog
  const handleMarkDoneClick = useCallback((session: Session) => {
    setMarkDoneDialog({ open: true, session, loading: false })
  }, [])

  // Handle Accept Request (for tutors on pending sessions)
  const handleAcceptSession = useCallback(async (sessionId: string) => {
    setAcceptingSessionId(sessionId)
    try {
      const updated = await updateRequest(sessionId, { status: 'Accepted' })
      setSessions(prev => prev.map(s => s.id === sessionId ? (updated as unknown as Session) : s))
      toast({
        title: 'Request Accepted',
        description: 'Session has been confirmed. The student has been notified.',
        variant: 'success',
        
      })
    } catch (err) {
      toast({
        title: 'Error',
        description: err instanceof Error ? err.message : 'Failed to accept request',
        variant: 'error',
        
      })
    } finally {
      setAcceptingSessionId(null)
    }
  }, [toast])

  // Handle Decline Request (for tutors on pending sessions)
  const handleDeclineSession = useCallback(async (sessionId: string) => {
    setDecliningSessionId(sessionId)
    try {
      const updated = await updateRequest(sessionId, {
        status: 'Rejected',
        rejectionReason: 'Unable to accommodate at this time'
      })
      setSessions(prev => prev.map(s => s.id === sessionId ? (updated as unknown as Session) : s))
      toast({
        title: 'Request Declined',
        description: 'The student has been notified.',
        variant: 'warning',
        
      })
    } catch (err) {
      toast({
        title: 'Error',
        description: err instanceof Error ? err.message : 'Failed to decline request',
        variant: 'error',
        
      })
    } finally {
      setDecliningSessionId(null)
    }
  }, [toast])

  // Open Cancellation dialog
  const handleCancelClick = useCallback((session: Session) => {
    setCancelDialog({ open: true, session })
  }, [])

  // Handle cancellation success
  const handleCancelSuccess = useCallback(async () => {
    await loadSessions()
    setCancelDialog({ open: false, session: null })
  }, [loadSessions])

  useEffect(() => {
    loadSessions()
  }, [loadSessions])

  // Compute tab counts from loaded sessions (this is approximate - in reality you'd want a separate stats call)
  const tabs: { id: Tab; label: string; count: number }[] = [
    {
      id: 'upcoming',
      label: 'Upcoming',
      count: sessions.filter(s => s.status === 'PENDING' || s.status === 'ACCEPTED').length,
    },
    {
      id: 'past',
      label: 'Past',
      count: sessions.filter(s => s.status === 'COMPLETED').length,
    },
    {
      id: 'cancelled',
      label: 'Cancelled',
      count: sessions.filter(s => s.status === 'CANCELLED' || s.status === 'DECLINED').length,
    },
  ]

  // Safe sessions array for filtering
  const safeSessions = sessions ?? []

  const filteredSessions = safeSessions
    .filter((session) => {
      const matchesTab = activeTab === 'upcoming'
        ? session.status === 'PENDING' || session.status === 'ACCEPTED'
        : activeTab === 'past'
        ? session.status === 'COMPLETED'
        : session.status === 'CANCELLED' || session.status === 'DECLINED'

      const matchesSearch = session.subject.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (session.topic?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false) ||
        (session.tutor?.fullName?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false) ||
        (session.student?.fullName?.toLowerCase().includes(searchQuery.toLowerCase()) ?? false)

      const matchesFilter = filterStatus === 'all' || session.status === filterStatus

      return matchesTab && matchesSearch && matchesFilter
    })
    .sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime())

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-4 border-sl-accent-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sl-text-secondary">Loading sessions...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <Card className="text-center py-12">
        <CardContent>
          <Calendar className="w-12 h-12 text-sl-error mx-auto mb-4" />
          <h3 className="text-lg font-medium text-sl-text-primary mb-2">Error</h3>
          <p className="text-sl-text-secondary mb-4">{error}</p>
          <Button onClick={loadSessions}>Retry</Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <>
      <div className="space-y-6 animate-in slide-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-sl-text-primary">My Sessions</h1>
          <p className="text-sl-text-secondary mt-1">Manage and track all your tutoring sessions</p>
        </div>
        <Link
          to="/book-session"
          className="inline-flex items-center gap-2 px-6 py-3.5 text-base font-semibold rounded-xl bg-sl-accent-primary text-white hover:bg-sl-accent-primary/90 hover:shadow-glow-primary hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card"
        >
          <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
          </svg>
          Book New Session
        </Link>
      </div>

      {/* Needs Your Action Alert for Tutors */}
      {(userRole === 'tutor' || userRole === 'both') && hasPastDueSessions(sessions) && (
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

      {/* Tabs */}
      <Card>
        <CardContent className="p-1.5 sm:p-2">
          <div className="flex gap-1" role="tablist">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeTab === tab.id}
                onClick={() => {
                  setActiveTab(tab.id)
                  setPagination(prev => ({ ...prev, page: 1 }))
                }}
                className={cn(
                  'flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200',
                  activeTab === tab.id
                    ? 'bg-sl-accent-primary text-white shadow-glow-primary'
                    : 'text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary'
                )}
              >
                {tab.label}
                <span className={cn(
                  'px-2 py-0.5 text-xs rounded-full font-medium',
                  activeTab === tab.id
                    ? 'bg-white/20 text-white'
                    : 'bg-sl-bg-input text-sl-text-muted'
                )}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Search & Filter */}
      <Card>
        <CardContent className="p-3 sm:p-4">
          <div className="flex flex-col sm:flex-row gap-4">
            <div className="relative flex-1">
              <Filter className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-sl-text-muted" />
              <select
                value={filterStatus}
                onChange={(e) => {
                  setFilterStatus(e.target.value as SessionStatus | 'all')
                  setPagination(prev => ({ ...prev, page: 1 }))
                }}
                className="input-field pl-10 appearance-none cursor-pointer"
              >
                <option value="all">All Status</option>
                <option value="PENDING">Pending</option>
                <option value="ACCEPTED">Accepted</option>
                <option value="COMPLETED">Completed</option>
                <option value="CANCELLED">Cancelled</option>
                <option value="DECLINED">Declined</option>
              </select>
            </div>
            <div className="relative flex-1">
              <svg className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-sl-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
              </svg>
              <input
                type="text"
                placeholder="Search sessions..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setPagination(prev => ({ ...prev, page: 1 }))
                }}
                className="input-field pl-10"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Sessions List */}
      <Card>
        <CardContent className="p-0 pt-3 pb-3">
          {filteredSessions.length === 0 ? (
            <div className="p-4 sm:p-6 text-center">
              <Calendar className="w-12 h-12 text-sl-border mx-auto mb-4" />
              <h3 className="text-lg font-medium text-sl-text-primary mb-2">
                {activeTab === 'upcoming' ? 'No upcoming sessions' : activeTab === 'past' ? 'No past sessions' : 'No cancelled sessions'}
              </h3>
              <p className="text-sl-text-secondary mb-4">
                {activeTab === 'upcoming' ? 'Book a session to get started!' : 'Your completed sessions will appear here'}
              </p>
              {activeTab === 'upcoming' && (
                <Link
                  to="/book-session"
                  className="inline-flex items-center justify-center px-6 py-3.5 text-base font-semibold rounded-xl bg-sl-accent-primary text-white hover:bg-sl-accent-primary/90 hover:shadow-glow-primary hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card"
                >
                  Book a Session
                </Link>
              )}
            </div>
          ) : (
            <div className="divide-y divide-sl-border">
              {filteredSessions.map((session) => {
                const isHighlighted = highlightedSessionId === session.id
                return (
                  <div
                    key={session.id}
                    className={cn(
                      'p-3 sm:p-4 hover:bg-sl-bg-secondary/50 transition-colors',
                      isHighlighted && 'ring-2 ring-sl-accent-primary bg-sl-accent-primary/5 animate-in pulse'
                    )}
                    id={isHighlighted ? 'highlighted-session' : undefined}
                  >
                    <div className="flex flex-col gap-3">
                    {/* Session Info */}
                    <div className="flex items-start gap-3">
                      <div className={cn(
                        'w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0',
                        session.isTutor ? 'bg-sl-success/20 text-sl-success' : 'bg-sl-accent-primary/20 text-sl-accent-primary'
                      )}>
                        {session.isTutor ? (
                          <Users className="w-5 h-5" />
                        ) : (
                          <BookOpen className="w-5 h-5" />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold text-sl-text-primary truncate">{session.subject}</h3>
                          <Badge variant={getStatusBadge(session.status).variant}>
                            {getStatusIcon(session.status)}
                            {getStatusBadge(session.status).label}
                          </Badge>
                        </div>
                        {session.topic && (
                          <p className="text-sm text-sl-text-secondary mt-1 truncate">{session.topic}</p>
                        )}
                        <div className="space-y-1.5 mt-2 text-sm text-sl-text-secondary">
                          <div className="flex items-center gap-2">
                            <Calendar className="w-4 h-4 flex-shrink-0" />
                            <span>{formatDate(session.scheduledAt)}</span>
                          </div>
                          <div className="flex items-center gap-2">
                            <Clock className="w-4 h-4 flex-shrink-0" />
                            <span>{formatTime(session.scheduledAt)} • {session.duration}min</span>
                          </div>
                          {session.isStudent && session.tutor && (
                            <div className="flex items-center gap-2 min-w-0">
                              <User className="w-4 h-4 flex-shrink-0" />
                              <span className="truncate">
                                with {session.tutor.fullName}
                                {session.tutor.college && (
                                  <span className="text-sl-text-muted"> · {session.tutor.college}</span>
                                )}
                              </span>
                            </div>
                          )}
                          {session.isTutor && session.student && (
                            <div className="flex items-center gap-2 min-w-0">
                              <User className="w-4 h-4 flex-shrink-0" />
                              <span className="truncate">
                                with {session.student.fullName}
                                {session.student.college && (
                                  <span className="text-sl-text-muted"> · {session.student.college}</span>
                                )}
                              </span>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Cancelled session details - only show in Cancelled tab for CANCELLED status */}
                    {(activeTab === 'cancelled' && session.status === 'CANCELLED') && (
                      <div className="mt-3 p-3 bg-sl-warning/5 border border-sl-warning/20 rounded-xl space-y-2">
                        {session.cancelledBy && (
                          <div className="flex items-center gap-2 text-sm">
                            <span className="font-medium text-sl-text-secondary">Cancelled by:</span>
                            <span className="text-sl-text-primary">
                              {session.cancelledBy}
                              {session.cancelledBy === (session.isTutor ? session.tutor?.fullName : session.student?.fullName) && ' (You)'}
                              {' · '}
                              {session.isTutor ? 'Tutor' : 'Tutee'}
                            </span>
                          </div>
                        )}
                        {session.cancellationReason && (
                          <div className="flex items-start gap-2 text-sm">
                            <span className="font-medium text-sl-text-secondary shrink-0">Reason:</span>
                            <span className="text-sl-text-primary break-words">{session.cancellationReason}</span>
                          </div>
                        )}
                        {session.cancelledAt && (
                          <div className="flex items-center gap-2 text-sm">
                            <span className="font-medium text-sl-text-secondary shrink-0">Cancelled on:</span>
                            <span className="text-sl-text-primary">
                              {new Date(session.cancelledAt).toLocaleDateString('en-PH', {
                                timeZone: 'Asia/Manila',
                                weekday: 'short',
                                year: 'numeric',
                                month: 'short',
                                day: 'numeric',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </div>
                        )}
                      </div>
                    )}

                    {/* Actions */}
                    <div className="flex flex-col gap-2 w-full">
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

                      {session.status === 'PENDING' && session.isTutor && (
                        <div className="flex gap-2">
                          <Button
                            variant="primary"
                            size="sm"
                            className="flex-1 min-h-[44px]"
                            onClick={() => handleAcceptSession(session.id)}
                            disabled={acceptingSessionId === session.id}
                          >
                            {acceptingSessionId === session.id ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin mr-2" />
                                Accepting...
                              </>
                            ) : (
                              'Accept'
                            )}
                          </Button>
                          <Button
                            variant="secondary"
                            size="sm"
                            className="flex-1 min-h-[44px] bg-sl-error/10 text-sl-error hover:bg-sl-error/20 border-sl-error/30"
                            onClick={() => handleDeclineSession(session.id)}
                            disabled={decliningSessionId === session.id}
                          >
                            {decliningSessionId === session.id ? (
                              <>
                                <Loader2 className="w-4 h-4 animate-spin mr-2" />
                                Declining...
                              </>
                            ) : (
                              'Decline'
                            )}
                          </Button>
                        </div>
                      )}
                      {session.status === 'PENDING' && session.isStudent && (
                        <Button
                          variant="secondary"
                          size="sm"
                          className="w-full min-h-[44px] bg-sl-error/10 text-sl-error hover:bg-sl-error/20 border-sl-error/30"
                          onClick={() => handleCancelClick(session)}
                        >
                          Cancel Request
                        </Button>
                      )}

                      {session.status === 'ACCEPTED' && session.isStudent && (
                        <Button
                          variant="secondary"
                          size="sm"
                          className="w-full min-h-[44px] bg-sl-error/10 text-sl-error hover:bg-sl-error/20 border-sl-error/30"
                          onClick={() => handleCancelClick(session)}
                        >
                          Cancel Session
                        </Button>
                      )}

                      {session.status === 'ACCEPTED' && session.isTutor && (
                        <Button
                          variant="secondary"
                          size="sm"
                          className="w-full min-h-[44px] bg-sl-error/10 text-sl-error hover:bg-sl-error/20 border-sl-error/30"
                          onClick={() => handleCancelClick(session)}
                        >
                          Cancel Session
                        </Button>
                      )}

                      {session.status === 'COMPLETED' && !session.rating && session.isStudent && (
                        <Button
                          onClick={() => setReviewDialog({ open: true, session })}
                          className="w-full min-h-[44px] bg-sl-accent-primary text-white hover:bg-sl-accent-primary/90 hover:shadow-glow-primary hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200"
                        >
                          <Star className="w-4 h-4 fill-current mr-2" />
                          Rate Session
                        </Button>
                      )}

                      {session.status === 'COMPLETED' && session.rating && (
                        <div className="w-full flex items-center justify-center gap-1 text-yellow-500 py-2">
                          <Star className="w-4 h-4 fill-current" />
                          <span className="font-medium">Reviewed ★{session.rating.score}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            </div>
          )}

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 p-3 sm:p-4 border-t border-sl-border">
              <button
                onClick={() => setPagination(prev => ({ ...prev, page: prev.page - 1 }))}
                disabled={pagination.page === 1}
                className="px-4 py-2 text-sm font-medium text-sl-text-primary bg-sl-bg-secondary border border-sl-border rounded-lg hover:bg-sl-bg-input disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Previous
              </button>
              <span className="px-4 py-2 text-sm text-sl-text-secondary">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))}
                disabled={pagination.page === pagination.totalPages}
                className="px-4 py-2 text-sm font-medium text-sl-text-primary bg-sl-bg-secondary border border-sl-border rounded-lg hover:bg-sl-bg-input disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                Next
              </button>
            </div>
          )}
        </CardContent>
      </Card>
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

    {/* Review Bottom Sheet */}
    <ReviewBottomSheet
      session={reviewDialog.session}
      isOpen={reviewDialog.open}
      onClose={() => setReviewDialog({ open: false, session: null })}
      onSuccess={handleReviewSuccess}
    />

    {/* Cancellation Dialog */}
    <CancellationDialog
      request={cancelDialog.session}
      isOpen={cancelDialog.open}
      onClose={() => setCancelDialog({ open: false, session: null })}
      onSuccess={handleCancelSuccess}
    />
    </>
  )
}