/**
 * Notification Service
 * Handles all notification-related API calls
 *
 * BACKEND INTEGRATION POINTS:
 * - getNotifications() → GET /api/notifications
 * - getUnreadCount() → GET /api/notifications/unread-count
 * - markAllRead() → PATCH /api/notifications/read-all
 * - markAsRead() → PATCH /api/notifications/:id/read
 * - markMultipleAsRead() → PATCH /api/notifications/mark-read
 * - getNotificationDetails() → GET /api/notifications/:id/details
 */

import { api, ApiError } from './api'

export interface Participant {
  id: string
  fullName: string
  program: string | null
  isCurrentUser: boolean
}

export interface SessionDetails {
  when: string // formatted date/time in Asia/Manila
  type: 'Online' | 'In-person'
  subject: string
  topic: string | null
  details: string | null
  status: string
  tutor: Participant
  student: Participant
}

export interface Notification {
  id: string
  type: string
  title: string
  body: string
  requestId: string | null
  isRead: boolean
  createdAt: string
  // Expanded details (loaded on demand)
  sessionDetails?: SessionDetails | null
  sessionDetailsError?: string | null
}

export interface NotificationsResponse {
  data: Notification[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
  unreadCount: number
}

export interface UnreadCountResponse {
  unreadCount: number
}

interface MarkReadResponse {
  message: string
  count?: number
}

/**
 * Get current user's notifications (paginated)
 */
export async function getNotifications(params?: {
  page?: number
  limit?: number
  unreadOnly?: boolean
}): Promise<NotificationsResponse> {
  try {
    const searchParams = new URLSearchParams()
    if (params?.page) searchParams.set('page', String(params.page))
    if (params?.limit) searchParams.set('limit', String(params.limit))
    if (params?.unreadOnly) searchParams.set('unreadOnly', 'true')

    const response = await api.get<NotificationsResponse>(
      `/notifications${searchParams.toString() ? `?${searchParams.toString()}` : ''}`
    )
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch notifications')
  }
}

/**
 * Get just the unread count (for badge)
 */
export async function getUnreadCount(): Promise<UnreadCountResponse> {
  try {
    const response = await api.get<UnreadCountResponse>('/notifications/unread-count')
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch unread count')
  }
}

/**
 * Mark all notifications as read
 */
export async function markAllRead(): Promise<MarkReadResponse> {
  try {
    const response = await api.patch<MarkReadResponse>('/notifications/read-all', {})
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to mark all as read')
  }
}

/**
 * Mark a single notification as read
 */
export async function markAsRead(notificationId: string): Promise<MarkReadResponse> {
  try {
    const response = await api.patch<MarkReadResponse>(`/notifications/${notificationId}/read`, {})
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to mark as read')
  }
}

/**
 * Mark multiple specific notifications as read
 */
export async function markMultipleAsRead(notificationIds: string[]): Promise<MarkReadResponse> {
  try {
    const response = await api.patch<MarkReadResponse>('/notifications/mark-read', {
      notificationIds,
    })
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to mark as read')
  }
}

/**
 * Get expanded notification details (tutoring request data)
 * GET /api/notifications/:id/details
 */
export async function getNotificationDetails(notificationId: string): Promise<{
  sessionDetails: SessionDetails | null
  error: string | null
}> {
  try {
    const response = await api.get<{
      sessionDetails: SessionDetails | null
      error: string | null
    }>(`/notifications/${notificationId}/details`)
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch notification details')
  }
}

/**
 * Format timestamp to relative time string (e.g., "5 min ago", "2 hours ago", "3 days ago")
 */
export function formatRelativeTime(dateString: string): string {
  const date = new Date(dateString)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()

  const minutes = Math.floor(diffMs / 60000)
  const hours = Math.floor(diffMs / 3600000)
  const days = Math.floor(diffMs / 86400000)

  if (minutes < 1) return 'Just now'
  if (minutes < 60) return `${minutes} min ago`
  if (hours < 24) return `${hours} hour${hours > 1 ? 's' : ''} ago`
  if (days < 7) return `${days} day${days > 1 ? 's' : ''} ago`

  // For older dates, show the actual date
  return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
}

/**
 * Get notification icon based on type
 */
export function getNotificationIcon(type: string): string {
  switch (type) {
    case 'SESSION_REQUEST':
      return '📝'
    case 'SESSION_ACCEPTED':
      return '✅'
    case 'SESSION_REJECTED':
      return '❌'
    case 'SESSION_CANCELLED':
      return '🚫'
    case 'SESSION_REMINDER':
      return '⏰'
    case 'NEW_TUTOR_AVAILABLE':
      return '👨‍🏫'
    case 'REVIEW_RECEIVED':
      return '⭐'
    default:
      return '🔔'
  }
}