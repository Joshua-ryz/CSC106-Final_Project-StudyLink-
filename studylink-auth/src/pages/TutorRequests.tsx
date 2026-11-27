/**
 * Tutor Requests Page
 * View and manage incoming session requests (Tutor/Both only)
 */

import { useState, useEffect, useCallback } from 'react'
import {
  BookOpen,
  User,
  Calendar,
  Clock,
  MessageSquare,
  CheckCircle,
  XCircle,
  ChevronDown,
  ChevronUp,
  X,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { cn, formatDate, formatTime } from '@/utils'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/components/ui/toaster'
import { getRequests, getRequestStats, updateRequest, type TutorRequest, type RequestStatus, type UpdateRequestRequest } from '@/services/requestService'
import { RequestStatusBackend } from '@/constants/status'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'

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

export function TutorRequests() {
  const { user } = useAuth()
  const { toast } = useToast()
  const [requests, setRequests] = useState<TutorRequest[]>([])
  const [stats, setStats] = useState({
    pendingRequests: 0,
    acceptedSessions: 0,
    completedSessions: 0,
    declinedRequests: 0,
  })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  })
  const [activeFilter, setActiveFilter] = useState<'all' | 'pending' | 'accepted' | 'declined'>('all')
  const [expandedId, setExpandedId] = useState<string | null>(null)
  // Decline modal state
  const [declineModalOpen, setDeclineModalOpen] = useState(false)
  const [declineRequestId, setDeclineRequestId] = useState<string | null>(null)
  const [declineReason, setDeclineReason] = useState('')
  const [declineCustomReason, setDeclineCustomReason] = useState('')
  const [declineSubmitting, setDeclineSubmitting] = useState(false)

  // Predefined decline reasons
  const declineReasons = [
    'Schedule conflict',
    'Not my area of expertise',
    'Already fully booked',
    'Prefer a different meeting type',
    'Other',
  ]

  // Check if user has tutor role
  if (user?.role !== 'tutor' && user?.role !== 'both') {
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

  // Load requests
  const loadRequests = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      // Pass frontend filter value directly - getRequests handles backend conversion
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
      setStats(requestStats)
    } catch (err) {
      console.error('Failed to load stats:', err)
    }
  }, [])

  useEffect(() => {
    loadRequests()
    loadStats()
  }, [loadRequests, loadStats])

  const handleAccept = async (requestId: string) => {
    try {
      const { updateRequest } = await import('@/services/requestService')
      // Use backend expected value: 'Accepted' (capitalized)
      const updated = await updateRequest(requestId, { status: RequestStatusBackend.ACCEPTED })
      setRequests(prev => prev.map(r => r.id === requestId ? updated : r))
      toast({
        title: 'Request Accepted',
        description: 'Session has been confirmed. The student has been notified.',
        variant: 'success',
        onClose: () => {},
      })
      loadStats()
    } catch (err) {
      toast({
        title: 'Error',
        description: err instanceof Error ? err.message : 'Failed to accept request',
        variant: 'error',
        onClose: () => {},
      })
    }
  }

  const handleDecline = (requestId: string) => {
    setDeclineRequestId(requestId)
    setDeclineReason('')
    setDeclineCustomReason('')
    setDeclineModalOpen(true)
  }

  const handleConfirmDecline = async () => {
    if (!declineRequestId) return

    // Validate: if "Other" is selected, custom reason is required
    if (declineReason === 'Other' && !declineCustomReason.trim()) {
      toast({
        title: 'Reason Required',
        description: 'Please provide a reason when selecting "Other"',
        variant: 'error',
        onClose: () => {},
      })
      return
    }

    // Determine final reason to send
    const finalReason = declineReason === 'Other' ? declineCustomReason.trim() : declineReason

    setDeclineSubmitting(true)
    try {
      const updateData: UpdateRequestRequest = {
        // Backend expects 'Rejected' (not 'DECLINED' or 'Declined')
        status: RequestStatusBackend.REJECTED,
        rejectionReason: finalReason,
      }
      const updated = await updateRequest(declineRequestId, updateData)
      setRequests(prev => prev.map(r => r.id === declineRequestId ? updated : r))
      toast({
        title: 'Request Declined',
        description: 'The student has been notified with your reason.',
        variant: 'warning',
        onClose: () => {},
      })
      loadStats()
      setDeclineModalOpen(false)
      setDeclineRequestId(null)
    } catch (err) {
      toast({
        title: 'Error',
        description: err instanceof Error ? err.message : 'Failed to decline request',
        variant: 'error',
        onClose: () => {},
      })
    } finally {
      setDeclineSubmitting(false)
    }
  }

  const handleMessage = (email: string) => {
    toast({
      title: 'Opening Chat',
      description: `Starting conversation with ${email}`,
      variant: 'default',
      onClose: () => {},
    })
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

  return (
    <div className="space-y-6 animate-in slide-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-sl-text-primary">Tutor Requests</h1>
          <p className="text-sl-text-secondary mt-1">Manage incoming session requests from students</p>
        </div>
      </div>

      {/* Stats Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
        <Card>
          <CardContent className="p-3 sm:p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-sl-text-secondary">Pending</p>
                <p className="text-2xl font-bold text-sl-text-primary">{stats.pendingRequests}</p>
              </div>
              <div className="p-3 rounded-xl bg-sl-warning/20 text-sl-warning">
                <BookOpen className="w-6 h-6" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3 sm:p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-sl-text-secondary">Accepted</p>
                <p className="text-2xl font-bold text-sl-text-primary">{stats.acceptedSessions}</p>
              </div>
              <div className="p-3 rounded-xl bg-sl-success/20 text-sl-success">
                <CheckCircle className="w-6 h-6" />
              </div>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-3 sm:p-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium text-sl-text-secondary">Completed</p>
                <p className="text-2xl font-bold text-sl-text-primary">{stats.completedSessions}</p>
              </div>
              <div className="p-3 rounded-xl bg-sl-accent-secondary/20 text-sl-accent-secondary">
                <CheckCircle className="w-6 h-6" />
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Tabs */}
      <Card>
        <CardContent className="p-1.5 sm:p-2">
          <div className="flex gap-1" role="tablist">
            {[
              { id: 'all', label: 'All', count: stats.pendingRequests + stats.acceptedSessions + stats.completedSessions + stats.declinedRequests },
              { id: 'pending', label: 'Pending', count: stats.pendingRequests },
              { id: 'accepted', label: 'Accepted', count: stats.acceptedSessions },
              { id: 'declined', label: 'Declined', count: stats.declinedRequests },
            ].map((tab) => (
              <button
                key={tab.id}
                role="tab"
                aria-selected={activeFilter === tab.id}
                onClick={() => {
                  setActiveFilter(tab.id as typeof activeFilter)
                  setPagination(prev => ({ ...prev, page: 1 }))
                }}
                className={cn(
                  'flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium transition-all duration-200',
                  activeFilter === tab.id
                    ? 'bg-sl-accent-primary text-white shadow-glow-primary'
                    : 'text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary'
                )}
              >
                {tab.label}
                <span className={cn(
                  'px-2 py-0.5 text-xs rounded-full font-medium',
                  activeFilter === tab.id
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

      {/* Requests List */}
      {requests.length === 0 ? (
        <Card className="text-center py-8 sm:py-12">
          <CardContent className="p-4 sm:p-6">
            <BookOpen className="w-12 h-12 text-sl-border mx-auto mb-4" />
            <h3 className="text-lg font-medium text-sl-text-primary mb-2">No requests found</h3>
            <p className="text-sl-text-secondary">
              {activeFilter === 'pending' ? 'No pending requests at the moment' : `No ${activeFilter} requests`}
            </p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="space-y-4">
            {requests.map((request) => {
              const statusConfig = getStatusConfig(request.status)
              const isExpanded = expandedId === request.id
              const isPending = request.status === 'PENDING'

              return (
                <Card key={request.id} className="overflow-hidden">
                  <CardContent className="p-0">
                    {/* Main Request Card */}
                    <div className="p-3 sm:p-4">
                      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 sm:gap-4">
                        {/* Student Info */}
                        <div className="flex items-start gap-4 flex-1 min-w-0">
                          <div className="w-12 h-12 rounded-xl bg-sl-accent-primary/20 flex items-center justify-center flex-shrink-0">
                            <User className="w-6 h-6 text-sl-accent-primary" />
                          </div>
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <h3 className="font-semibold text-sl-text-primary truncate">{request.student.fullName}</h3>
                              <Badge variant={statusConfig.variant}>
                                {statusConfig.icon}
                                {statusConfig.label}
                              </Badge>
                            </div>
                            <p className="text-sm text-sl-text-muted mt-1 truncate">{request.student.email}</p>
                            <div className="flex flex-wrap items-center gap-3 mt-2 text-sm text-sl-text-secondary">
                              <span className="flex items-center gap-1">
                                <BookOpen className="w-4 h-4" />
                                {request.subject}
                              </span>
                              <span className="flex items-center gap-1">
                                <Calendar className="w-4 h-4" />
                                {formatDate(request.scheduledAt)}
                              </span>
                              <span className="flex items-center gap-1">
                                <Clock className="w-4 h-4" />
                                {formatTime(request.scheduledAt)} • {request.duration}min
                              </span>
                            </div>
                          </div>
                        </div>

                        {/* Actions - Always visible for pending requests */}
                        <div className="flex items-center gap-2 sm:ml-4 flex-wrap">
                          {isPending ? (
                            <>
                              <Button
                                variant="primary"
                                onClick={() => handleAccept(request.id)}
                                className="flex items-center gap-1.5"
                              >
                                <CheckCircle className="w-4 h-4" />
                                <span className="hidden sm:inline">Accept</span>
                              </Button>
                              <Button
                                variant="secondary"
                                className="flex items-center gap-1.5 bg-sl-error/10 text-sl-error hover:bg-sl-error/20 border-sl-error/30"
                                onClick={() => handleDecline(request.id)}
                              >
                                <XCircle className="w-4 h-4" />
                                <span className="hidden sm:inline">Decline</span>
                              </Button>
                            </>
                          ) : (
                            <>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => handleMessage(request.student.email)}
                                className="hidden sm:flex"
                              >
                                <MessageSquare className="w-4 h-4" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => setExpandedId(isExpanded ? null : request.id)}
                                className="flex items-center gap-1"
                              >
                                {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                              </Button>
                            </>
                          )}
                        </div>
                      </div>

                      {/* Expandable Details - Only for non-pending or when expanded for details */}
                      {(isExpanded || !isPending) && (
                        <div className={`mt-4 pt-4 border-t border-sl-border animate-in slide-down ${isPending && !isExpanded ? 'hidden' : ''}`}>
                          {request.topic && (
                            <div className="mb-4">
                              <p className="text-sm font-medium text-sl-text-secondary mb-1">Topic</p>
                              <p className="text-sl-text-primary">{request.topic}</p>
                            </div>
                          )}
                          {request.notes && (
                            <div className="mb-4 p-3 bg-sl-bg-input/50 rounded-xl">
                              <p className="text-sm font-medium text-sl-text-secondary mb-1">Student Message</p>
                              <p className="text-sl-text-primary">{request.notes}</p>
                            </div>
                          )}

                          {/* Action Buttons for Accepted/Completed/Declined/Cancelled */}
                          {request.status === 'ACCEPTED' && (
                            <Button variant="primary" className="w-full">
                              <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z" />
                              </svg>
                              Join Session
                            </Button>
                          )}

                          {['DECLINED', 'CANCELLED'].includes(request.status) && (
                            <p className="text-sm text-sl-text-muted text-center">
                              This request was {request.status.toLowerCase()}.
                            </p>
                          )}

                          {request.status === 'COMPLETED' && (
                            <p className="text-sm text-sl-text-muted text-center">
                              Session completed.
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
          </div>

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-4 sm:mt-6">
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
                  className="flex-1"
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
                  className="flex-1 bg-sl-error/10 text-sl-error hover:bg-sl-error/20 border-sl-error/30"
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
    </div>
  )
}