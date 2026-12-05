/**
 * Notifications Page
 * Full-page view of all notifications with expand/collapse
 */

import { useState, useEffect, useCallback } from 'react'
import { Bell, Check, ChevronLeft, ChevronRight, MessageSquare, ExternalLink, CheckCircle, XCircle, Loader2, ChevronDown } from 'lucide-react'
import { cn } from '@/utils'
import { useAuth } from '@/hooks/useAuth'
import { SectionCard } from '@/components/ui/section-card'
import { Button } from '@/components/ui/button'
import {
  getNotifications,
  getUnreadCount,
  getNotificationDetails,
  markAllRead,
  markAsRead,
  formatRelativeTime,
  getNotificationIcon,
  type Notification,
  type Participant,
} from '@/services/notificationService'
import { useToast } from '@/components/ui/toaster'
import { useNavigate } from 'react-router-dom'

export function Notifications() {
  const { user } = useAuth()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [openId, setOpenId] = useState<string | null>(null)
  const [loadingDetailsId, setLoadingDetailsId] = useState<string | null>(null)
  const limit = 20

  const fetchNotifications = useCallback(async () => {
    if (!user) return
    try {
      setIsLoading(true)
      const [notifsRes, unreadRes] = await Promise.all([
        getNotifications({ page, limit }),
        getUnreadCount(),
      ])
      setNotifications(notifsRes.data)
      setUnreadCount(unreadRes.unreadCount)
      setTotalPages(notifsRes.pagination.totalPages)
    } catch (error) {
      console.error('Failed to fetch notifications:', error)
      toast({
        title: 'Failed to load notifications',
        variant: 'error',
      })
    } finally {
      setIsLoading(false)
    }
  }, [user, page, limit, toast])

  useEffect(() => {
    fetchNotifications()
  }, [fetchNotifications])

  const handleMarkAllRead = async () => {
    try {
      await markAllRead()
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })))
      setUnreadCount(0)
      toast({
        title: 'All notifications marked as read',
        variant: 'success',
      })
    } catch (error) {
      toast({
        title: 'Failed to mark all as read',
        variant: 'error',
      })
    }
  }

  const handleMarkAsRead = async (notificationId: string) => {
    try {
      await markAsRead(notificationId)
      setNotifications(prev => prev.map(n =>
        n.id === notificationId ? { ...n, isRead: true } : n
      ))
      setUnreadCount(prev => Math.max(0, prev - 1))
    } catch (error) {
      toast({
        title: 'Failed to mark as read',
        variant: 'error',
      })
    }
  }

  const handleToggle = async (notification: Notification) => {
    const isOpening = openId !== notification.id

    // Toggle open state
    setOpenId(isOpening ? notification.id : null)

    // If opening and not read, mark as read
    if (isOpening && !notification.isRead) {
      await handleMarkAsRead(notification.id)
    }

    // If opening and no details loaded yet, fetch them
    if (isOpening && notification.requestId && !notification.sessionDetails && !notification.sessionDetailsError) {
      setLoadingDetailsId(notification.id)
      try {
        const { sessionDetails, error } = await getNotificationDetails(notification.id)
        setNotifications(prev => prev.map(n =>
          n.id === notification.id
            ? { ...n, sessionDetails, sessionDetailsError: error }
            : n
        ))
      } catch (error) {
        console.error('Failed to fetch notification details:', error)
        setNotifications(prev => prev.map(n =>
          n.id === notification.id
            ? { ...n, sessionDetailsError: 'Failed to load details' }
            : n
        ))
      } finally {
        setLoadingDetailsId(null)
      }
    }
  }

  const handleViewSession = (requestId: string) => {
    navigate(`/tutor-requests/${requestId}`)
  }

  const handleMessage = async (notification: Notification) => {
    if (!notification.requestId) return
    navigate(`/messages?requestId=${notification.requestId}`)
  }

  const handleAccept = async (notification: Notification) => {
    if (!notification.requestId) return
    try {
      const { updateRequest } = await import('@/services/requestService')
      const { RequestStatusBackend } = await import('@/constants/status')
      await updateRequest(notification.requestId, { status: RequestStatusBackend.ACCEPTED })
      toast({ title: 'Request accepted', variant: 'success' })
      fetchNotifications()
    } catch (error) {
      toast({ title: 'Failed to accept request', variant: 'error' })
    }
  }

  const handleReject = async (notification: Notification) => {
    if (!notification.requestId) return
    try {
      const { updateRequest } = await import('@/services/requestService')
      const { RequestStatusBackend } = await import('@/constants/status')
      const reason = prompt('Reason for rejection (optional):')
      await updateRequest(notification.requestId, {
        status: RequestStatusBackend.REJECTED,
        rejectionReason: reason || 'No reason provided',
      })
      toast({ title: 'Request declined', variant: 'warning' })
      fetchNotifications()
    } catch (error) {
      toast({ title: 'Failed to decline request', variant: 'error' })
    }
  }

  const formatDateTime = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const renderParticipantRow = (label: string, participant: Participant | null | undefined) => {
    if (!participant) return null
    return (
      <div className="flex items-start gap-2 py-1">
        <span className="text-xs font-medium text-sl-text-secondary w-28 flex-shrink-0">{label}</span>
        <span className="text-xs text-sl-text-primary break-words flex-1">
          {participant.fullName}
          {participant.isCurrentUser && <span className="ml-1.5 text-sl-accent-primary font-medium">(You)</span>}
          {participant.program && <span className="ml-1.5 text-sl-text-muted">· {participant.program}</span>}
        </span>
      </div>
    )
  }

  const renderDetailRow = (label: string, value: string | null | undefined) => {
    return (
      <div className="flex items-start gap-2 py-1">
        <span className="text-xs font-medium text-sl-text-secondary w-28 flex-shrink-0">{label}</span>
        <span className="text-xs text-sl-text-primary break-words flex-1">
          {value ?? 'Not available'}
        </span>
      </div>
    )
  }

  const isOpen = (id: string) => openId === id

  return (
    <div className="max-w-3xl mx-auto space-y-4 sm:space-y-6 animate-in slide-up px-3 sm:px-4 lg:px-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-sl-text-primary truncate">Notifications</h1>
          <p className="text-sl-text-secondary">All your notifications in one place</p>
          <span className="inline-block mt-1 text-xs text-sl-accent-primary font-medium">v2</span>
        </div>
        {unreadCount > 0 && (
          <Button
            variant="outline"
            size="sm"
            onClick={handleMarkAllRead}
            disabled={isLoading}
            className="flex items-center gap-2 min-h-[40px] min-w-[40px] flex-shrink-0 whitespace-nowrap"
          >
            <Check className="w-4 h-4" />
            <span>Mark all read</span>
          </Button>
        )}
      </div>

      {/* Notifications List */}
      <SectionCard
        title="All Notifications"
        icon={<Bell className="w-5 h-5" />}
        className="p-4 sm:p-5 lg:p-6"
        headerClassName="pb-3 sm:pb-4"
      >
        {isLoading ? (
          <div className="p-8 text-center text-sl-text-secondary">
            <div className="animate-spin rounded-full h-8 w-8 border-4 border-sl-accent-primary border-t-transparent mx-auto" />
            <p className="mt-3 text-sm">Loading notifications...</p>
          </div>
        ) : notifications.length === 0 ? (
          <div className="p-12 text-center text-sl-text-secondary">
            <Bell className="w-14 h-14 mx-auto opacity-50" />
            <p className="mt-3 text-sm">No notifications yet</p>
            <p className="text-xs text-sl-text-muted mt-1">You'll see session requests, messages, and updates here</p>
          </div>
        ) : (
          <>
            <div className="space-y-2">
              {notifications.map((notification) => {
                const open = isOpen(notification.id)
                return (
                  <div key={notification.id} className="border border-sl-border/50 rounded-xl overflow-hidden">
                    {/* Header - clickable button */}
                    <button
                      type="button"
                      onClick={() => handleToggle(notification)}
                      className={cn(
                        'w-full p-4 sm:p-5 text-left hover:bg-sl-bg-secondary transition-colors',
                        !notification.isRead && 'bg-sl-accent-primary/5',
                        'min-h-[72px] flex items-start gap-3 sm:gap-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card'
                      )}
                      style={{ textAlign: 'left' }}
                    >
                      <span className="text-xl flex-shrink-0 mt-0.5" role="img" aria-label={getNotificationIcon(notification.type)}>
                        {getNotificationIcon(notification.type)}
                      </span>
                      <div className="flex-1 min-w-0">
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                          <div className="flex items-baseline gap-1.5 flex-wrap">
                            <p className={cn(
                              'font-medium text-sl-text-primary break-words whitespace-normal',
                              !notification.isRead && 'font-semibold'
                            )}>
                              {notification.title}
                            </p>
                            {!notification.isRead && (
                              <span className="inline-flex items-center justify-center w-2 h-2 rounded-full bg-sl-accent-primary flex-shrink-0" aria-label="Unread" />
                            )}
                          </div>
                          <ChevronDown
                            className={cn(
                              'w-5 h-5 text-sl-text-muted flex-shrink-0 transition-transform duration-200',
                              open && 'rotate-180'
                            )}
                            aria-hidden="true"
                          />
                        </div>
                        <p className="text-sm text-sl-text-secondary mt-2 break-words whitespace-normal leading-relaxed">
                          {notification.body}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 mt-3 text-xs text-sl-text-muted">
                          <span>{formatRelativeTime(notification.createdAt)}</span>
                          <span className="text-sl-border">·</span>
                          <span>{formatDateTime(notification.createdAt)}</span>
                        </div>
                      </div>
                    </button>

                    {/* Expandable content */}
                    {open && (
                      <div className="border-t border-sl-border/50 animate-in slide-down fade-in-0 duration-200">
                        <div className="pt-4 pb-4 px-4">
                          {loadingDetailsId === notification.id ? (
                            <div className="flex items-center justify-center gap-2 p-4 text-sl-text-secondary">
                              <Loader2 className="w-4 h-4 animate-spin" />
                              <span>Loading details...</span>
                            </div>
                          ) : notification.sessionDetailsError ? (
                            <div className="p-4 bg-sl-error/5 border border-sl-error/20 rounded-xl text-sm text-sl-error">
                              <p className="font-medium">Session details unavailable</p>
                              <p className="mt-1 text-sl-text-secondary">{notification.body}</p>
                            </div>
                          ) : notification.sessionDetails ? (
                            <div className="space-y-3">
                              {/* Participant rows */}
                              <div className="space-y-2">
                                {renderParticipantRow('Tutor:', notification.sessionDetails.tutor)}
                                {renderParticipantRow('Needs tutoring:', notification.sessionDetails.student)}
                              </div>

                              {/* Session details */}
                              <div className="border-t border-sl-border/50 pt-3 space-y-2">
                                {renderDetailRow('When:', notification.sessionDetails.when)}
                                {renderDetailRow('Type:', notification.sessionDetails.type)}
                                {renderDetailRow('Subject:', notification.sessionDetails.subject)}
                                {renderDetailRow('Topic:', notification.sessionDetails.topic)}
                                {renderDetailRow('Details:', notification.sessionDetails.details)}
                                {renderDetailRow('Status:', notification.sessionDetails.status)}
                              </div>

                              {/* Actions - 2 column grid */}
                              <div className="grid grid-cols-2 gap-2 mt-4 pt-3 border-t border-sl-border/50">
                                {notification.requestId && (
                                  <Button
                                    variant="primary"
                                    size="sm"
                                    onClick={() => handleViewSession(notification.requestId!)}
                                    className="flex items-center gap-1.5 min-h-[40px] justify-center"
                                  >
                                    <ExternalLink className="w-3.5 h-3.5" />
                                    <span>View Session</span>
                                  </Button>
                                )}
                                {notification.requestId && (
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => handleMessage(notification)}
                                    className="flex items-center gap-1.5 min-h-[40px] justify-center"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                    <span>Message</span>
                                  </Button>
                                )}
                                {/* Accept/Reject for tutors with pending requests */}
                                {notification.sessionDetails.status === 'Pending' &&
                                  notification.sessionDetails.tutor.isCurrentUser && (
                                    <>
                                      <Button
                                        variant="primary"
                                        size="sm"
                                        onClick={() => handleAccept(notification)}
                                        className="flex items-center gap-1.5 min-h-[40px] justify-center"
                                      >
                                        <CheckCircle className="w-3.5 h-3.5" />
                                        <span>Accept</span>
                                      </Button>
                                      <Button
                                        variant="secondary"
                                        size="sm"
                                        onClick={() => handleReject(notification)}
                                        className="flex items-center gap-1.5 min-h-[40px] justify-center bg-sl-error/10 text-sl-error hover:bg-sl-error/20 border-sl-error/30"
                                      >
                                        <XCircle className="w-3.5 h-3.5" />
                                        <span>Reject</span>
                                      </Button>
                                    </>
                                  )}
                              </div>
                            </div>
                          ) : (
                            <div className="p-4 text-center text-sl-text-secondary text-sm">
                              No session details available
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="p-4 border-t border-sl-border flex items-center justify-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  disabled={page === 1 || isLoading}
                  className="min-h-[40px] min-w-[40px]"
                  aria-label="Previous page"
                >
                  <ChevronLeft className="w-4 h-4" />
                </Button>
                <span className="text-sm text-sl-text-secondary px-4 whitespace-nowrap">
                  Page {page} of {totalPages}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages || isLoading}
                  className="min-h-[40px] min-w-[40px]"
                  aria-label="Next page"
                >
                  <ChevronRight className="w-4 h-4" />
                </Button>
              </div>
            )}
          </>
        )}
      </SectionCard>
    </div>
  )
}