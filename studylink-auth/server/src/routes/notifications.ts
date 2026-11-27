/**
 * Notification Routes
 * Fetch and manage user notifications
 */

import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../middleware/errorHandler'
import { validateQuery, validateParams, validateBody } from '../middleware/validation'
import { authenticate } from '../middleware/auth'
import { ApiError } from '../middleware/errorHandler'
import prisma from '../config/database'

const router = Router()

// Validation schemas
const notificationQuerySchema = z.object({
  page: z.coerce.number().min(1).optional().default(1),
  limit: z.coerce.number().min(1).max(50).optional().default(20),
  unreadOnly: z.coerce.boolean().optional().default(false),
})

const notificationParamsSchema = z.object({
  id: z.string().regex(/^\d+$/, 'Invalid notification ID'),
})

const markReadBodySchema = z.object({
  notificationIds: z.array(z.string().regex(/^\d+$/)).optional(),
}).refine((data) => data.notificationIds !== undefined || true, {
  message: 'Either provide notificationIds or omit to mark all as read',
})

/**
 * Format notification for frontend
 */
function formatNotification(notification: any) {
  return {
    id: String(notification.notification_id),
    type: notification.notification_type,
    title: notification.title,
    body: notification.body,
    requestId: notification.request_id ? String(notification.request_id) : null,
    isRead: notification.is_read,
    createdAt: notification.created_at,
    // Relative time will be computed on frontend
  }
}

/**
 * GET /api/notifications
 * Get current user's notifications (paginated, most recent first)
 */
router.get('/', authenticate, validateQuery(notificationQuerySchema), asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)
  const { page, limit, unreadOnly } = req.query

  const skip = (Number(page) - 1) * Number(limit)

  const where: any = { user_id: userId }
  if (unreadOnly) {
    where.is_read = false
  }

  const [notifications, total, unreadCount] = await Promise.all([
    prisma.notifications.findMany({
      where,
      skip,
      take: Number(limit),
      orderBy: { created_at: 'desc' },
    }),
    prisma.notifications.count({ where }),
    prisma.notifications.count({ where: { user_id: userId, is_read: false } }),
  ])

  res.json({
    data: notifications.map(formatNotification),
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      totalPages: Math.ceil(total / Number(limit)),
    },
    unreadCount,
  })
}))

/**
 * GET /api/notifications/unread-count
 * Get just the unread count (for badge)
 * Non-critical endpoint - fails quietly with 0 count
 */
router.get('/unread-count', authenticate, asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)

  try {
    const unreadCount = await prisma.notifications.count({
      where: { user_id: userId, is_read: false },
    })

    res.json({ unreadCount })
  } catch (error) {
    // Log the real error for debugging but return safe default
    console.error('[Notifications] Unread count error:', {
      route: '/api/notifications/unread-count',
      userId,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    })
    // Non-critical widget: return 0 instead of 500
    res.json({ unreadCount: 0 })
  }
}))

/**
 * PATCH /api/notifications/read-all
 * Mark all notifications as read for current user
 */
router.patch('/read-all', authenticate, asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)

  await prisma.notifications.updateMany({
    where: { user_id: userId, is_read: false },
    data: { is_read: true },
  })

  res.json({ message: 'All notifications marked as read' })
}))

/**
 * PATCH /api/notifications/:id/read
 * Mark a single notification as read
 */
router.patch('/:id/read', authenticate, validateParams(notificationParamsSchema), asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)
  const { id } = req.params

  const notification = await prisma.notifications.findFirst({
    where: {
      notification_id: parseInt(id, 10),
      user_id: userId,
    },
  })

  if (!notification) {
    throw ApiError.notFound('Notification not found')
  }

  if (notification.is_read) {
    return res.json({ message: 'Notification already read' })
  }

  await prisma.notifications.update({
    where: { notification_id: parseInt(id, 10) },
    data: { is_read: true },
  })

  res.json({ message: 'Notification marked as read' })
}))

/**
 * PATCH /api/notifications/mark-read
 * Mark multiple specific notifications as read
 */
router.patch('/mark-read', authenticate, validateBody(markReadBodySchema), asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)
  const { notificationIds } = req.body

  const where: any = { user_id: userId, is_read: false }
  if (notificationIds && notificationIds.length > 0) {
    where.notification_id = { in: notificationIds.map((id: string) => parseInt(id, 10)) }
  }

  const result = await prisma.notifications.updateMany({
    where,
    data: { is_read: true },
  })

  res.json({
    message: 'Notifications marked as read',
    count: result.count,
  })
}))

export { router as notificationRoutes }