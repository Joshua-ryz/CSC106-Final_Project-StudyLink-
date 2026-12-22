/**
 * Tutor Requests Page
 * View and manage incoming session requests (Tutor/Both only)
 */

import { useState, useEffect, useCallback, useRef } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  BookOpen,
  User,
  Calendar,
  Clock,
  CheckCircle,
  XCircle,
  ChevronDown,
  X,
  MessageSquare,
  AlertCircle,
  Loader2,
  School,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn, formatDate, formatTime, formatDateTime } from '@/utils'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/components/ui/toaster'
import { getRequests, getRequestStats, getRequestById, updateRequest, type TutorRequest, type RequestStatus, type UpdateRequestRequest } from '@/services/requestService'
import { RequestStatusBackend } from '@/constants/status'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Collapsible, CollapsibleContent } from '@/components/ui/collapsible'
import { CancellationDialog } from '@/components/CancellationDialog'

const getStatusConfig = (status: RequestStatus) => {
  switch (status) {
    case 'PENDING':
      return { variant: 'warning' as const, label: 'Pending', icon: <Clock className="w-3 h-3" /> }
    case 'ACCEPTED':
      return { variant: 'success' as const, label: 'Accepted', icon: <CheckCircle className="w-3 h-3" /> }
    case 'DECLINED':
    case 'CANCELLED':
      return { variant: 'error' as const, label: 'Declined', icon: <XCircle className="w-3 h-3" /> }
    case 'COMPLETED':
      return { variant: 'default' as const, label: 'Completed', icon: <CheckCircle className="w-3 h-3" /> }
    default:
      return { variant: 'default' as const, label: status, icon: <Clock className="w-3 h-3" /> }
  }
}

// Description text component with show more/less functionality
function DescriptionText({ text, label, emptyText }: { text: string; label: string; emptyText: string }) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [isLong, setIsLong] = useState(false)
  const textRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (textRef.current) {
      const lineHeight = 20
      const maxHeight = lineHeight * 3
      setIsLong(textRef.current.scrollHeight > maxHeight)
    }
  }, [text])

  const displayText = isExpanded || !isLong ? text : text

  return (
    <div className="pt-2">
      <p className="text-xs font-medium text-sl-text-muted uppercase tracking-wide mb-1">{label}</p>
      <div className="relative">
        <div
          ref={textRef}
          className={cn(
            'text-sl-text-primary break-words whitespace-pre-wrap text-sm leading-relaxed',
            !isExpanded && isLong && 'max-h-[60px] overflow-hidden'
          )}
        >
          {displayText}
        </div>
        {isLong && (
          <div className={cn(
            'absolute bottom-0 left-0 right-0 h-8 pointer-events-none',
            !isExpanded && 'bg-gradient-to-t from-sl-bg-card to-transparent',
            isExpanded && 'bg-transparent'
          )} />
        )}
        {isLong && (
          <button
            type="button"
            onClick={() => setIsExpanded(!isExpanded)}
            className={cn(
              'absolute bottom-0 left-1/2 -translate-x-1/2 px-3 py-1 text-xs font-medium text-sl-accent-primary',
              'hover:text-sl-accent-primary/80 transition-colors',
              'bg-sl-bg-card/80 backdrop-blur-sm rounded-t-lg border border-sl-border/50 border-b-0',
              'pointer-events-auto z-10'
            )}
          >
            {isExpanded ? 'Show less' : 'Show more'}
          </button>
        )}
        {!text && (
          <p className="text-sl-text-muted text-sm italic">{emptyText}</p>
        )}
      </div>
    </div>
  )
}

// Request Card Component - separated to avoid hooks in .map()
interface RequestCardProps {
  request: TutorRequest
  statusConfig: ReturnType<typeof getStatusConfig>
  onAccept: (id: string) => void
  onDecline: (id: string) => void
  onCancel: (id: string) => void
  acceptingId: string | null
  decliningId: string | null // uses declineRequestId from parent
  isHighlighted?: boolean
}

function RequestCard({ request, statusConfig, onAccept, onDecline, onCancel, acceptingId, decliningId, isHighlighted }: RequestCardProps) {
  const isPending = request.status === 'PENDING'
  const isAccepted = request.status === 'ACCEPTED'
  const isDeclined = request.status === 'DECLINED'
  const isCancelled = request.status === 'CANCELLED'
  const isCompleted = request.status === 'COMPLETED'

  // Determine if there's expandable content
  const hasExpandableContent = request.topic || request.notes ||
    isAccepted || isDeclined || isCancelled || isCompleted

  // Default open state: pending requests open, others closed
  const [isExpanded, setIsExpanded] = useState(isPending)

  return (
    <Card key={request.id} className={cn('overflow-hidden', isHighlighted && 'ring-2 ring-sl-accent-primary bg-sl-accent-primary/5 animate-in pulse')}>
      <CardContent className="p-0">
        {/* Card Header - always visible */}
        <div className="p-3 sm:p-4">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4">
            {/* Student Info */}
            <div className="flex items-start gap-3 flex-1 min-w-0">
              <div className="w-11 h-11 rounded-xl bg-sl-accent-primary/20 flex items-center justify-center flex-shrink-0">
                <User className="w-5 h-5 text-sl-accent-primary" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="font-semibold text-sl-text-primary truncate flex-1 min-w-0">{request.student.fullName}</h3>
                  <Badge variant={statusConfig.variant} className="flex-shrink-0 whitespace-nowrap">
                    {statusConfig.icon}
                    {statusConfig.label}
                  </Badge>
                </div>
                <p className="text-sm text-sl-text-muted mt-1 truncate">{request.student.email}</p>
                <div className="flex flex-wrap items-center gap-2 mt-2 text-sm text-sl-text-secondary">
                  <span className="flex items-center gap-1">
                    <BookOpen className="w-3.5 h-3.5 flex-shrink-0" />
                    <span className="truncate max-w-[200px]">{request.subject}</span>
                  </span>
                  {request.student.college && (
                    <span className="flex items-center gap-1 min-w-0">
                      <School className="w-3.5 h-3.5 flex-shrink-0" />
                      <span className="truncate max-w-[200px]">{request.student.college}</span>
                    </span>
                  )}
                  <span className="flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 flex-shrink-0" />
                    {formatDate(request.scheduledAt)}
                  </span>
                  <span className="flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5 flex-shrink-0" />
                    {formatTime(request.scheduledAt)} • {request.duration}min
                  </span>
                </div>
              </div>
            </div>

            {/* Right side: Expand trigger (top right) or Pending Actions */}
            <div className="flex-shrink-0 w-full sm:w-auto flex sm:items-center justify-end gap-2">
              {/* Pending Actions - always visible, not in expandable section */}
              {isPending && (
                <div className="w-full sm:w-auto flex flex-col sm:flex-row gap-2 sm:ml-4">
                  <Button
                    variant="primary"
                    onClick={(e) => { e.stopPropagation(); onAccept(request.id); }}
                    disabled={acceptingId === request.id}
                    className="w-full sm:flex-1 flex items-center justify-center gap-1.5 min-h-[44px]"
                  >
                    {acceptingId === request.id ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin mr-2" />
                        Accepting...
                      </>
                    ) : (
                      <>
                        <CheckCircle className="w-4 h-4" />
                        <span className="hidden sm:inline">Accept</span>
                      </>
                    )}
                  </Button>
                  <Button
                    variant="secondary"
                    className="w-full sm:flex-1 flex items-center justify-center gap-1.5 bg-sl-error/10 text-sl-error hover:bg-sl-error/20 border-sl-error/30 min-h-[44px]"
                    onClick={(e) => { e.stopPropagation(); onDecline(request.id); }}
                    disabled={decliningId === request.id}
                  >
                    {decliningId === request.id ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin mr-2" />
                        Declining...
                      </>
                    ) : (
                      <>
                        <XCircle className="w-4 h-4" />
                        <span className="hidden sm:inline">Decline</span>
                      </>
                    )}
                  </Button>
                </div>
              )}

              {/* Cancel Action for Accepted sessions */}
              {isAccepted && (
                <div className="w-full sm:w-auto sm:ml-4">
                  <Button
                    variant="secondary"
                    className="w-full sm:flex-1 flex items-center justify-center gap-1.5 bg-sl-warning/10 text-sl-warning hover:bg-sl-warning/20 border-sl-warning/30 min-h-[44px]"
                    onClick={(e) => { e.stopPropagation(); onCancel(request.id); }}
                  >
                    <XCircle className="w-4 h-4" />
                    <span className="hidden sm:inline">Cancel</span>
                  </Button>
                </div>
              )}

              {/* Expand Trigger - only show if there's expandable content and not pending */}
              {hasExpandableContent && !isPending && (
                <button
                  type="button"
                  onClick={() => setIsExpanded(!isExpanded)}
                  className="flex-shrink-0 p-2 rounded-lg text-sl-text-muted hover:text-sl-text-secondary hover:bg-sl-bg-secondary transition-colors min-h-[44px] min-w-[44px] flex items-center justify-center"
                  aria-expanded={isExpanded}
                  aria-controls={`request-details-${request.id}`}
                  aria-label={isExpanded ? 'Collapse details' : 'Expand details'}
                >
                  <ChevronDown
                    className={cn(
                      'w-5 h-5 transition-transform duration-200',
                      isExpanded && 'rotate-180'
                    )}
                  />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Expandable Details Section */}
        {hasExpandableContent && (
          <Collapsible open={isExpanded} onOpenChange={setIsExpanded}>
            <CollapsibleContent className="overflow-hidden transition-all duration-300 ease-in-out data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0">
              <div className="px-3 sm:px-4 pb-3 sm:pb-4 border-t border-sl-border">
                <div className="space-y-4">
                  {/* Topic */}
                  {request.topic && (
                    <div className="pt-2">
                      <p className="text-xs font-medium text-sl-text-muted uppercase tracking-wide mb-1">Topic</p>
                      <p className="text-sl-text-primary break-words whitespace-pre-wrap">{request.topic}</p>
                    </div>
                  )}

                  {/* Description / Student Message */}
                  {(request.notes !== null && request.notes !== undefined) && (
                    <DescriptionText
                      text={request.notes || ''}
                      label="Description"
                      emptyText="No description provided"
                    />
                  )}

                  {/* Status-specific content */}
                  {isAccepted && (
                    <div className="pt-2 border-t border-sl-border">
                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
                        <div className="flex items-center gap-2 text-sm text-sl-text-secondary">
                          <Calendar className="w-4 h-4 flex-shrink-0 text-sl-text-muted" />
                          <span>{formatDateTime(request.scheduledAt)}</span>
                        </div>
                      </div>
                      <Button
                        variant="primary"
                        className="w-full sm:w-auto min-h-[44px]"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <MessageSquare className="w-4 h-4 mr-2" />
                        Join Session
                      </Button>
                    </div>
                  )}

                  {isCompleted && (
                    <div className="pt-2 border-t border-sl-border">
                      <div className="flex items-center gap-2 text-sm text-sl-text-secondary">
                        <CheckCircle className="w-4 h-4 text-sl-success flex-shrink-0" />
                        <span>Session completed</span>
                        {request.completedAt && (
                          <>
                            <span className="text-sl-border">·</span>
                            <span>{formatDateTime(request.completedAt)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  )}

                  {isDeclined && (
                    <div className="pt-2 border-t border-sl-border">
                      <div className="flex items-center gap-2 text-sm text-sl-text-secondary">
                        <XCircle className="w-4 h-4 text-sl-error flex-shrink-0" />
                        <span>Request declined</span>
                        {request.respondedAt && (
                          <>
                            <span className="text-sl-border">·</span>
                            <span>{formatDateTime(request.respondedAt)}</span>
                          </>
                        )}
                      </div>
                      {request.rejectionReason && (
                        <div className="mt-2 p-3 bg-sl-error/5 border border-sl-error/20 rounded-xl">
                          <p className="text-xs font-medium text-sl-error mb-1">Reason</p>
                          <p className="text-sl-text-primary text-sm break-words">{request.rejectionReason}</p>
                        </div>
                      )}
                    </div>
                  )}

                  {isCancelled && (
                    <div className="pt-2 border-t border-sl-border">
                      <div className="flex items-center gap-2 text-sm text-sl-text-secondary">
                        <AlertCircle className="w-4 h-4 text-sl-warning flex-shrink-0" />
                        <span>Request cancelled</span>
                        {request.cancelledAt && (
                          <>
                            <span className="text-sl-border">·</span>
                            <span>{formatDateTime(request.cancelledAt)}</span>
                          </>
                        )}
                      </div>
                      {request.cancellationReason && (
                        <div className="mt-2 p-3 bg-sl-warning/5 border border-sl-warning/20 rounded-xl">
                          <p className="text-xs font-medium text-sl-warning mb-1">Reason</p>
                          <p className="text-sl-text-primary text-sm break-words">{request.cancellationReason}</p>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </CollapsibleContent>
          </Collapsible>
        )}
      </CardContent>
    </Card>
  )
}

// Mobile-first stat card component
function StatCard({ label, count, icon, color }: { label: string; count: number; icon: React.ReactNode; color: string }) {
  return (
    <Card>
      <CardContent className="p-3 sm:p-4">
        <div className="flex items-center justify-between">
          <div className="text-center sm:text-left">
            <p className="text-xs sm:text-sm font-medium text-sl-text-secondary">{label}</p>
            <p className="text-lg sm:text-2xl font-bold text-sl-text-primary">{count}</p>
          </div>
          <div className={cn('p-2 sm:p-3 rounded-xl', color)}>
            {icon}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

export function TutorRequests() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [searchParams] = useSearchParams()
  const [requests, setRequests] = useState<TutorRequest[]>([])
  const [stats, setStats] = useState<{
    pendingRequests: number
    acceptedSessions: number
    completedSessions: number
    declinedRequests: number
    cancelledRequests: number
  }>({
    pendingRequests: 0,
    acceptedSessions: 0,
    completedSessions: 0,
    declinedRequests: 0,
    cancelledRequests: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  })
  // Added 'completed' and 'cancelled' filters
  const [activeFilter, setActiveFilter] = useState<'all' | 'pending' | 'accepted' | 'declined' | 'completed' | 'cancelled'>('all')
  const tabsRef = useRef<HTMLDivElement>(null)
  const [highlightedRequestId, setHighlightedRequestId] = useState<string | null>(null)
  const requestIdHandled = useRef(false)

  // Decline modal state
  const [declineModalOpen, setDeclineModalOpen] = useState(false)
  const [declineRequestId, setDeclineRequestId] = useState<string | null>(null)
  const [declineReason, setDeclineReason] = useState('')
  const [declineCustomReason, setDeclineCustomReason] = useState('')
  const [declineSubmitting, setDeclineSubmitting] = useState(false)

  // Accept/Decline loading states
  const [acceptingRequestId, setAcceptingRequestId] = useState<string | null>(null)

  // Cancellation dialog state
  const [cancelDialog, setCancelDialog] = useState<{ open: boolean; request: TutorRequest | null }>({
    open: false,
    request: null,
  })

  // Predefined decline reasons
  const declineReasons = [
    'Schedule conflict',
    'Not my area of expertise',
    'Already fully booked',
    'Prefer a different meeting type',
    'Other',
  ]

  // Check if user has tutor role - do this BEFORE hooks that depend on user role
  const isTutorRole = user?.role === 'tutor' || user?.role === 'both'

  // Handle requestId from URL - find and highlight the request
  useEffect(() => {
    if (!isTutorRole) return
    const requestId = searchParams.get('requestId')
    if (requestId && !requestIdHandled.current) {
      requestIdHandled.current = true
      // Fetch the specific request by ID
      getRequestById(requestId).then(foundRequest => {
        if (foundRequest) {
          // Ensure the correct filter is active to show this request
          let targetFilter: typeof activeFilter
          if (foundRequest.status === 'PENDING') {
            targetFilter = 'pending'
          } else if (foundRequest.status === 'ACCEPTED') {
            targetFilter = 'accepted'
          } else if (foundRequest.status === 'DECLINED') {
            targetFilter = 'declined'
          } else if (foundRequest.status === 'COMPLETED') {
            targetFilter = 'completed'
          } else {
            targetFilter = 'cancelled'
          }
          setActiveFilter(targetFilter)
          // The loadRequests effect will fire due to activeFilter change
          // After requests load, highlight the request
          setHighlightedRequestId(requestId)
        } else {
          // Request not found or not user's
          toast({
            title: 'Request not found',
            description: 'The requested session could not be found or you do not have access to it.',
            variant: 'warning',
          })
        }
      }).catch(() => {
        toast({
          title: 'Error',
          description: 'Failed to locate the request.',
          variant: 'error',
        })
      })
    }
  }, [searchParams, toast, isTutorRole])

  // Reset requestIdHandled when searchParams changes (e.g., different requestId)
  useEffect(() => {
    if (searchParams.get('requestId')) {
      requestIdHandled.current = false
    }
  }, [searchParams])

  // Load requests
  const loadRequests = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const statusFilter = activeFilter === 'all' ? undefined : activeFilter.toUpperCase() as RequestStatus
      const response = await getRequests({
        status: statusFilter,
        page: pagination.page,
        limit: pagination.limit,
      })
      setRequests(response.data ?? [])
      setPagination(prev => ({
        ...prev,
        page: response.pagination.page,
        total: response.pagination.total,
        totalPages: response.pagination.totalPages,
      }))
    } catch (err) {
      setError('Failed to load requests. Please try again.')
      console.error('TutorRequests error:', err)
    } finally {
      setLoading(false)
    }
  }, [activeFilter, pagination.page, pagination.limit])

  // Load stats
  const loadStats = useCallback(async () => {
    try {
      const requestStats = await getRequestStats()
      // API doesn't return cancelledRequests yet, default to 0
      setStats({
        ...requestStats,
        cancelledRequests: 0,
      })
    } catch (err) {
      console.error('Failed to load stats:', err)
    }
  }, [])

  useEffect(() => {
    loadRequests()
    loadStats()
  }, [loadRequests, loadStats])

  // Scroll selected tab into view
  useEffect(() => {
    if (tabsRef.current) {
      const activeTab = tabsRef.current.querySelector('[aria-selected="true"]')
      if (activeTab) {
        activeTab.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' })
      }
    }
  }, [activeFilter])

  const handleAccept = async (requestId: string) => {
    setAcceptingRequestId(requestId)
    try {
      const { updateRequest } = await import('@/services/requestService')
      const updated = await updateRequest(requestId, { status: RequestStatusBackend.ACCEPTED })
      setRequests(prev => prev.map(r => r.id === requestId ? updated : r))
      toast({
        title: 'Request Accepted',
        description: 'Session has been confirmed. The student has been notified.',
        variant: 'success',

      })
      loadStats()
    } catch (err) {
      toast({
        title: 'Error',
        description: err instanceof Error ? err.message : 'Failed to accept request',
        variant: 'error',

      })
    } finally {
      setAcceptingRequestId(null)
    }
  }

  const handleDecline = (requestId: string) => {
    setDeclineRequestId(requestId)
    setDeclineReason('')
    setDeclineCustomReason('')
    setDeclineModalOpen(true)
  }

  const handleCancel = (requestId: string) => {
    const request = requests.find(r => r.id === requestId)
    if (request) {
      setCancelDialog({ open: true, request })
    }
  }

  const handleConfirmDecline = async () => {
    if (!declineRequestId) return

    if (declineReason === 'Other' && !declineCustomReason.trim()) {
      toast({
        title: 'Reason Required',
        description: 'Please provide a reason when selecting "Other"',
        variant: 'error',

      })
      return
    }

    const finalReason = declineReason === 'Other' ? declineCustomReason.trim() : declineReason

    setDeclineSubmitting(true)
    try {
      const updateData: UpdateRequestRequest = {
        status: RequestStatusBackend.REJECTED,
        rejectionReason: finalReason,
      }
      const updated = await updateRequest(declineRequestId, updateData)
      setRequests(prev => prev.map(r => r.id === declineRequestId ? updated : r))
      toast({
        title: 'Request Declined',
        description: 'The student has been notified with your reason.',
        variant: 'warning',

      })
      loadStats()
      setDeclineModalOpen(false)
      setDeclineRequestId(null)
    } catch (err) {
      toast({
        title: 'Error',
        description: err instanceof Error ? err.message : 'Failed to decline request',
        variant: 'error',

      })
    } finally {
      setDeclineSubmitting(false)
    }
  }

  // Early return for non-tutor users (after all hooks)
  if (!isTutorRole) {
    return (
      <Card className="text-center py-12">
        <CardContent>
          <BookOpen className="w-12 h-12 text-sl-border mx-auto mb-4" />
          <h3 className="text-lg font-medium text-sl-text-primary mb-2">Tutor Access Required</h3>
          <p className="text-sl-text-secondary mb-6">
            This page is only available for tutors. Switch your role to 'Tutor' or 'Both' in Settings to access tutor features.
          </p>
        </CardContent>
      </Card>
    )
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="flex flex-col items-center gap-4">
          <div className="w-8 h-8 border-4 border-sl-accent-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sl-text-secondary">Loading requests...</p>
        </div>
      </div>
    )
  }

  if (error) {
    return (
      <Card className="text-center py-12">
        <CardContent>
          <BookOpen className="w-12 h-12 text-sl-error mx-auto mb-4" />
          <h3 className="text-lg font-medium text-sl-text-primary mb-2">Error</h3>
          <p className="text-sl-text-secondary mb-4">{error}</p>
          <Button onClick={loadRequests}>Retry</Button>
        </CardContent>
      </Card>
    )
  }

  // Calculate total requests for "All" tab
  const totalRequests = stats.pendingRequests + stats.acceptedSessions + stats.completedSessions + stats.declinedRequests + stats.cancelledRequests

  // Filter tabs with counts
  const filterTabs = [
    { id: 'all', label: 'All', count: totalRequests },
    { id: 'pending', label: 'Pending', count: stats.pendingRequests },
    { id: 'accepted', label: 'Accepted', count: stats.acceptedSessions },
    { id: 'declined', label: 'Declined', count: stats.declinedRequests },
    { id: 'completed', label: 'Completed', count: stats.completedSessions },
    { id: 'cancelled', label: 'Cancelled', count: stats.cancelledRequests },
  ] as const

  return (
    <div className="space-y-5 animate-in slide-up max-w-full overflow-x-hidden">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 px-1">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-sl-text-primary truncate">Tutor Requests</h1>
          <p className="text-sl-text-secondary mt-1 text-sm sm:text-base">Manage incoming session requests from students</p>
        </div>
      </div>

      {/* Stats Summary - 3 cards in one row on mobile */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3 px-1">
        <StatCard
          label="Pending"
          count={stats.pendingRequests}
          icon={<BookOpen className="w-5 h-5" />}
          color="bg-sl-warning/20 text-sl-warning"
        />
        <StatCard
          label="Accepted"
          count={stats.acceptedSessions}
          icon={<CheckCircle className="w-5 h-5" />}
          color="bg-sl-success/20 text-sl-success"
        />
        <StatCard
          label="Completed"
          count={stats.completedSessions}
          icon={<CheckCircle className="w-5 h-5" />}
          color="bg-sl-accent-secondary/20 text-sl-accent-secondary"
        />
      </div>

      {/* Filter Tabs - horizontally scrollable on mobile */}
      <Card className="px-1">
        <CardContent className="p-2 sm:p-3">
          <div
            ref={tabsRef}
            className="flex gap-1.5 sm:gap-2 overflow-x-auto scrollbar-hide pb-2 -mb-2"
            role="tablist"
            style={{ scrollSnapType: 'x mandatory' }}
          >
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeFilter === tab.id}
                onClick={() => {
                  setActiveFilter(tab.id as typeof activeFilter)
                  setPagination(prev => ({ ...prev, page: 1 }))
                }}
                className={cn(
                  'flex-shrink-0 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs sm:text-sm font-medium transition-all duration-200 scroll-snap-align-center',
                  'min-w-[72px] sm:min-w-[88px]',
                  activeFilter === tab.id
                    ? 'bg-sl-accent-primary text-white shadow-glow-primary'
                    : 'text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary bg-sl-bg-secondary/50'
                )}
              >
                {tab.label}
                <span className={cn(
                  'px-1.5 py-0.5 text-[10px] sm:text-xs rounded-full font-medium whitespace-nowrap',
                  activeFilter === tab.id
                    ? 'bg-white/20 text-white'
                    : 'bg-sl-bg-input text-sl-text-muted'
                )}>
                  {tab.count}
                </span>
              </button>
            ))}
          </div>
          {/* Fade hint on right edge for mobile */}
          <div className="hidden sm:block absolute right-0 top-0 bottom-0 w-8 bg-gradient-to-r from-transparent to-sl-bg-card pointer-events-none" aria-hidden="true" />
        </CardContent>
      </Card>

      {/* Requests List */}
      {requests.length === 0 ? (
        <Card className="px-1">
          <CardContent className="p-6 sm:p-8 text-center">
            <BookOpen className="w-12 h-12 text-sl-border mx-auto mb-4" />
            <h3 className="text-lg font-medium text-sl-text-primary mb-2">
              {activeFilter === 'all' ? 'No requests found' : `No ${activeFilter} requests`}
            </h3>
            <p className="text-sl-text-secondary text-sm">
              {activeFilter === 'all'
                ? 'You have no incoming session requests at the moment.'
                : `There are no ${activeFilter} requests right now.`}
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="space-y-3 px-1">
            {requests.map((request) => {
              const statusConfig = getStatusConfig(request.status)
              const isHighlighted = highlightedRequestId === request.id
              return (
                <RequestCard
                  key={request.id}
                  request={request}
                  statusConfig={statusConfig}
                  onAccept={handleAccept}
                  onDecline={handleDecline}
                  onCancel={handleCancel}
                  acceptingId={acceptingRequestId}
                  decliningId={declineRequestId}
                  isHighlighted={isHighlighted}
                />
              )
            })}
          </div>

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-4 sm:mt-6 px-1">
              <button
                onClick={() => setPagination(prev => ({ ...prev, page: prev.page - 1 }))}
                disabled={pagination.page === 1}
                className="px-4 py-2 text-sm font-medium text-sl-text-primary bg-sl-bg-secondary border border-sl-border rounded-lg hover:bg-sl-bg-input disabled:opacity-50 disabled:cursor-not-allowed transition-colors min-h-[40px] min-w-[40px]"
              >
                Previous
              </button>
              <span className="px-4 py-2 text-sm text-sl-text-secondary whitespace-nowrap">
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <button
                onClick={() => setPagination(prev => ({ ...prev, page: prev.page + 1 }))}
                disabled={pagination.page === pagination.totalPages}
                className="px-4 py-2 text-sm font-medium text-sl-text-primary bg-sl-bg-secondary border border-sl-border rounded-lg hover:bg-sl-bg-input disabled:opacity-50 disabled:cursor-not-allowed transition-colors min-h-[40px] min-w-[40px]"
              >
                Next
              </button>
            </div>
          )}
        </>
      )}

      {/* Decline Reason Modal */}
      {declineModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 animate-in fade-in">
          <Card className="w-full max-w-md animate-in slide-up">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle>Decline Request</CardTitle>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDeclineModalOpen(false)
                    setDeclineRequestId(null)
                    setDeclineReason('')
                    setDeclineCustomReason('')
                  }}
                >
                  <X className="w-4 h-4" />
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              <p className="text-sl-text-secondary">
                Please select a reason for declining this request. The student will see this reason.
              </p>
              <div>
                <Label htmlFor="decline-reason">Reason</Label>
                <select
                  id="decline-reason"
                  value={declineReason}
                  onChange={(e) => setDeclineReason(e.target.value)}
                  className="input-field mt-1"
                >
                  <option value="">Select a reason</option>
                  {declineReasons.map((reason) => (
                    <option key={reason} value={reason}>
                      {reason}
                    </option>
                  ))}
                </select>
              </div>
              {declineReason === 'Other' && (
                <div>
                  <Label htmlFor="custom-reason">Please specify</Label>
                  <Textarea
                    id="custom-reason"
                    placeholder="Enter your specific reason..."
                    value={declineCustomReason}
                    onChange={(e) => setDeclineCustomReason(e.target.value)}
                    rows={3}
                    className="mt-1"
                  />
                </div>
              )}
              <div className="flex gap-3 pt-2">
                <Button
                  variant="secondary"
                  className="flex-1 min-h-[44px]"
                  onClick={() => {
                    setDeclineModalOpen(false)
                    setDeclineRequestId(null)
                    setDeclineReason('')
                    setDeclineCustomReason('')
                  }}
                  disabled={declineSubmitting}
                >
                  Cancel
                </Button>
                <Button
                  variant="secondary"
                  className="flex-1 bg-sl-error/10 text-sl-error hover:bg-sl-error/20 border-sl-error/30 min-h-[44px]"
                  onClick={handleConfirmDecline}
                  loading={declineSubmitting}
                  disabled={declineSubmitting}
                >
                  Decline Request
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Cancellation Dialog */}
      <CancellationDialog
        request={cancelDialog.request}
        isOpen={cancelDialog.open}
        onClose={() => setCancelDialog({ open: false, request: null })}
        onSuccess={loadRequests}
      />
    </div>
  )
}