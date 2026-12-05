/**
 * Notifications Page
 * Full-page view of all notifications with pagination
 */

import { useState, useEffect, useCallback } from 'react'
import { Bell, Check, ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/utils'
import { useAuth } from '@/hooks/useAuth'
import { SectionCard } from '@/components/ui/section-card'
import { Button } from '@/components/ui/button'
import { getNotifications, getUnreadCount, markAllRead, markAsRead, formatRelativeTime, getNotificationIcon, type Notification } from '@/services/notificationService'
import { useToast } from '@/components/ui/toaster'

export function Notifications() {
  const { user } = useAuth()
  const { toast } = useToast()

  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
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

  const handleNotificationClick = (notification: Notification) => {
    // Mark as read if unread
    if (!notification.isRead) {
      handleMarkAsRead(notification.id)
    }
    // Navigate to relevant page if there's a requestId
    if (notification.requestId) {
      window.location.href = `/tutor-requests/${notification.requestId}`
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

  return (
    <div className="max-w-3xl mx-auto space-y-4 sm:space-y-6 animate-in slide-up px-3 sm:px-4 lg:px-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold text-sl-text-primary truncate">Notifications</h1>
          <p className="text-sl-text-secondary">All your notifications in one place</p>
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
            <div className="divide-y divide-sl-border/50">
              {notifications.map((notification) => (
                <button
                  key={notification.id}
                  onClick={() => handleNotificationClick(notification)}
                  className={cn(
                    'w-full p-4 sm:p-5 text-left hover:bg-sl-bg-secondary transition-colors',
                    !notification.isRead && 'bg-sl-accent-primary/5',
                    'min-h-[72px]'
                  )}
                  style={{ textAlign: 'left' }}
                >
                  <div className="flex items-start gap-3 sm:gap-4">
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
                  </div>
                </button>
              ))}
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