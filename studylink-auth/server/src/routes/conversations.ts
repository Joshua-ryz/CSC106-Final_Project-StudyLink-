/**
 * Conversation Routes
 * Messaging between users with existing connections (confirmed sessions/requests)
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
const conversationQuerySchema = z.object({
  page: z.coerce.number().min(1).optional().default(1),
  limit: z.coerce.number().min(1).max(50).optional().default(20),
})

const conversationParamsSchema = z.object({
  id: z.string().regex(/^\d+$/, 'Invalid conversation ID'),
})

const createConversationSchema = z.object({
  participantId: z.string().regex(/^\d+$/, 'Invalid participant ID'),
  requestId: z.string().regex(/^\d+$/, 'Invalid request ID').optional(),
})

const sendMessageSchema = z.object({
  content: z.string().min(1, 'Message cannot be empty').max(5000),
})

const messageQuerySchema = z.object({
  page: z.coerce.number().min(1).optional().default(1),
  limit: z.coerce.number().min(1).max(100).optional().default(50),
  before: z.string().regex(/^\d+$/, 'Invalid message ID').optional(), // for pagination
})

/**
 * Check if two users have a valid connection (confirmed session or accepted request)
 */
async function haveValidConnection(userId1: number, userId2: number): Promise<{ hasConnection: boolean; requestId?: number }> {
  // Check for accepted/confirmed tutoring requests between them
  const request = await prisma.tutoring_requests.findFirst({
    where: {
      OR: [
        { student_id: userId1, tutor_profiles: { user_id: userId2 } },
        { student_id: userId2, tutor_profiles: { user_id: userId1 } },
      ],
      status: 'Accepted',
    },
    select: { request_id: true },
  })

  if (request) {
    return { hasConnection: true, requestId: request.request_id }
  }

  // Also check for completed sessions (requests with Completed status)
  const completedRequest = await prisma.tutoring_requests.findFirst({
    where: {
      OR: [
        { student_id: userId1, tutor_profiles: { user_id: userId2 } },
        { student_id: userId2, tutor_profiles: { user_id: userId1 } },
      ],
      status: 'Completed',
    },
    select: { request_id: true },
  })

  if (completedRequest) {
    return { hasConnection: true, requestId: completedRequest.request_id }
  }

  return { hasConnection: false }
}

/**
 * Format conversation for frontend
 */
async function formatConversation(conversation: any, currentUserId: number) {
  // Determine the other participant
  const otherParticipant = conversation.participants.find(
    (p: any) => p.user_id !== currentUserId
  )

  // Get unread count for this conversation
  const unreadCount = await prisma.messages.count({
    where: {
      conversation_id: conversation.conversation_id,
      sender_id: { not: currentUserId },
      is_read: false,
    },
  })

  // Get last message
  const lastMessage = conversation.messages[0] // Already ordered by sent_at desc

  // Get tutor profile ID if participant is a tutor
  let tutorProfileId: string | null = null
  if (otherParticipant?.is_tutor) {
    const tutorProfile = await prisma.tutorProfile.findUnique({
      where: { user_id: otherParticipant.user_id },
      select: { tutor_profile_id: true },
    })
    if (tutorProfile) {
      tutorProfileId = String(tutorProfile.tutor_profile_id)
    }
  }

  return {
    id: String(conversation.conversation_id),
    participant: otherParticipant ? {
      id: String(otherParticipant.user_id),
      fullName: otherParticipant.user_profiles
        ? `${otherParticipant.user_profiles.first_name} ${otherParticipant.user_profiles.last_name}`.trim()
        : 'Unknown User',
      avatar: otherParticipant.user_profiles?.profile_picture || null,
      role: otherParticipant.is_tutor && otherParticipant.is_tutee ? 'both' :
            otherParticipant.is_tutor ? 'tutor' : 'seeker',
      tutorProfileId,
    } : null,
    lastMessage: lastMessage ? {
      id: String(lastMessage.message_id),
      content: lastMessage.message_text,
      senderId: String(lastMessage.sender_id),
      sentAt: lastMessage.sent_at,
      isRead: lastMessage.is_read,
    } : null,
    unreadCount,
    updatedAt: conversation.last_message_at,
    requestId: conversation.request_id ? String(conversation.request_id) : null,
  }
}

/**
 * GET /api/conversations
 * Get all conversations for the current user
 */
router.get('/', authenticate, validateQuery(conversationQuerySchema), asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)
  const { page, limit } = req.query

  const skip = (Number(page) - 1) * Number(limit)

  try {
    // Find conversations where user is a participant
    const [conversations, total] = await Promise.all([
      prisma.conversations.findMany({
        where: {
          OR: [
            { participant_one: userId },
            { participant_two: userId },
          ],
        },
        include: {
          participants: {
            include: {
              user_profiles: true,
            },
          },
          messages: {
            take: 1,
            orderBy: { sent_at: 'desc' },
            select: {
              message_id: true,
              message_text: true,
              sender_id: true,
              sent_at: true,
              is_read: true,
            },
          },
        },
        orderBy: { last_message_at: 'desc' },
        skip,
        take: Number(limit),
      }),
      prisma.conversations.count({
        where: {
          OR: [
            { participant_one: userId },
            { participant_two: userId },
          ],
        },
      }),
    ])

    // Format conversations
    const formatted = await Promise.all(
      conversations.map(c => formatConversation(c, userId))
    )

    res.json({
      data: formatted,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / Number(limit)),
      },
    })
  } catch (error) {
    // Log the real error for debugging
    console.error('[Conversations] List error:', {
      route: '/api/conversations',
      userId,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    })
    // Return empty list instead of 500 - allows UI to show empty state with retry
    res.json({
      data: [],
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total: 0,
        totalPages: 0,
      },
    })
  }
}))

/**
 * GET /api/conversations/unread-count
 * Get total unread message count across all conversations
 * Non-critical endpoint - fails quietly with 0 count
 */
router.get('/unread-count', authenticate, asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)

  try {
    const unreadCount = await prisma.messages.count({
      where: {
        conversations: {
          OR: [
            { participant_one: userId },
            { participant_two: userId },
          ],
        },
        sender_id: { not: userId },
        is_read: false,
      },
    })

    res.json({ unreadCount })
  } catch (error) {
    // Log the real error for debugging but return safe default
    console.error('[Conversations] Unread count error:', {
      route: '/api/conversations/unread-count',
      userId,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    })
    // Non-critical widget: return 0 instead of 500
    res.json({ unreadCount: 0 })
  }
}))

/**
 * POST /api/conversations
 * Create or get existing conversation with another user
 * Only allowed if users have a valid connection (accepted/completed request)
 */
router.post('/', authenticate, validateBody(createConversationSchema), asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)
  const { participantId, requestId } = req.body
  const otherUserId = parseInt(participantId, 10)

  if (userId === otherUserId) {
    throw ApiError.badRequest('Cannot create conversation with yourself')
  }

  // Check if other user exists
  const otherUser = await prisma.user.findUnique({
    where: { user_id: otherUserId },
    select: { user_id: true },
  })

  if (!otherUser) {
    throw ApiError.notFound('User not found')
  }

  // Verify valid connection
  const { hasConnection, requestId: foundRequestId } = await haveValidConnection(userId, otherUserId)

  if (!hasConnection) {
    throw ApiError.forbidden('You can only message users you have a confirmed session with')
  }

  // Use provided requestId or found one
  const finalRequestId = requestId ? parseInt(requestId, 10) : foundRequestId

  // Check if conversation already exists (participant order doesn't matter)
  let conversation = await prisma.conversations.findFirst({
    where: {
      OR: [
        { participant_one: userId, participant_two: otherUserId },
        { participant_one: otherUserId, participant_two: userId },
      ],
    },
    include: {
      participants: {
        include: { user_profiles: true },
      },
      messages: {
        take: 1,
        orderBy: { sent_at: 'desc' },
      },
    },
  })

  if (!conversation) {
    // Create new conversation with participant connections
    conversation = await prisma.conversations.create({
      data: {
        participant_one: userId,
        participant_two: otherUserId,
        request_id: finalRequestId,
        participants: {
          connect: [{ user_id: userId }, { user_id: otherUserId }],
        },
      },
      include: {
        participants: {
          include: { user_profiles: true },
        },
        messages: {
          take: 1,
          orderBy: { sent_at: 'desc' },
        },
      },
    })
  } else if (finalRequestId && !conversation.request_id) {
    // Update with request_id if not set
    conversation = await prisma.conversations.update({
      where: { conversation_id: conversation.conversation_id },
      data: { request_id: finalRequestId },
      include: {
        participants: {
          include: { user_profiles: true },
        },
        messages: {
          take: 1,
          orderBy: { sent_at: 'desc' },
        },
      },
    })
  } else {
    // Ensure participants are connected (in case they were missing)
    const existingParticipantIds = conversation.participants.map((p: any) => p.user_id)
    const missingParticipants = [userId, otherUserId].filter(id => !existingParticipantIds.includes(id))
    if (missingParticipants.length > 0) {
      await prisma.conversations.update({
        where: { conversation_id: conversation.conversation_id },
        data: {
          participants: {
            connect: missingParticipants.map(id => ({ user_id: id })),
          },
        },
      })
      // Re-fetch with participants
      conversation = await prisma.conversations.findUnique({
        where: { conversation_id: conversation.conversation_id },
        include: {
          participants: { include: { user_profiles: true } },
          messages: { take: 1, orderBy: { sent_at: 'desc' } },
        },
      })
    }
  }

  const formatted = await formatConversation(conversation, userId)
  res.status(201).json({ data: formatted })
}))

/**
 * GET /api/conversations/:id/messages
 * Get messages in a conversation (paginated, newest first)
 */
router.get('/:id/messages', authenticate, validateParams(conversationParamsSchema), validateQuery(messageQuerySchema), asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)
  const { id } = req.params
  const { page, limit, before } = req.query

  const conversationId = parseInt(id, 10)

  // Verify user is participant
  const conversation = await prisma.conversations.findFirst({
    where: {
      conversation_id: conversationId,
      OR: [
        { participant_one: userId },
        { participant_two: userId },
      ],
    },
  })

  if (!conversation) {
    throw ApiError.notFound('Conversation not found')
  }

  const skip = (Number(page) - 1) * Number(limit)

  const where: any = { conversation_id: conversationId }
  if (before && typeof before === 'string') {
    where.message_id = { lt: parseInt(before, 10) }
  }

  try {
    const [messages, total] = await Promise.all([
      prisma.messages.findMany({
        where,
        orderBy: { sent_at: 'desc' },
        skip,
        take: Number(limit),
        include: {
          users: {
            select: {
              user_id: true,
              user_profiles: {
                select: {
                  first_name: true,
                  last_name: true,
                  profile_picture: true,
                },
              },
            },
          },
        },
      }),
      prisma.messages.count({ where }),
    ])

    // Mark messages as read (sent by other user)
    await prisma.messages.updateMany({
      where: {
        conversation_id: conversationId,
        sender_id: { not: userId },
        is_read: false,
      },
      data: { is_read: true },
    })

    // Format messages (reverse to show oldest first in chat)
    const formatted = messages.reverse().map(msg => ({
      id: String(msg.message_id),
      conversationId: String(msg.conversation_id),
      senderId: String(msg.sender_id),
      content: msg.message_text,
      sentAt: msg.sent_at,
      isRead: msg.is_read,
      sender: msg.users ? {
        id: String(msg.users.user_id),
        fullName: msg.users.user_profiles
          ? `${msg.users.user_profiles.first_name} ${msg.users.user_profiles.last_name}`.trim()
          : 'Unknown User',
        avatar: msg.users.user_profiles?.profile_picture || null,
      } : null,
    }))

    res.json({
      data: formatted,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / Number(limit)),
      },
    })
  } catch (error) {
    // Log the real error for debugging
    console.error('[Conversations] Messages list error:', {
      route: `/api/conversations/${conversationId}/messages`,
      userId,
      conversationId,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    })
    // Return empty list instead of 500 - allows UI to show error state with retry
    res.json({
      data: [],
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total: 0,
        totalPages: 0,
      },
    })
  }
}))

/**
 * POST /api/conversations/:id/messages
 * Send a new message in a conversation
 */
router.post('/:id/messages', authenticate, validateParams(conversationParamsSchema), validateBody(sendMessageSchema), asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)
  const { id } = req.params
  const { content } = req.body

  const conversationId = parseInt(id, 10)

  // Verify user is participant
  const conversation = await prisma.conversations.findFirst({
    where: {
      conversation_id: conversationId,
      OR: [
        { participant_one: userId },
        { participant_two: userId },
      ],
    },
  })

  if (!conversation) {
    throw ApiError.notFound('Conversation not found')
  }

  try {
    // Create message
    const message = await prisma.messages.create({
      data: {
        conversation_id: conversationId,
        request_id: conversation.request_id ?? undefined,
        sender_id: userId,
        message_text: content,
      } as any,
      include: {
        users: {
          select: {
            user_id: true,
            user_profiles: {
              select: {
                first_name: true,
                last_name: true,
                profile_picture: true,
              },
            },
          },
        },
      },
    }) as any

    // Update conversation's last_message_at
    await prisma.conversations.update({
      where: { conversation_id: conversationId },
      data: { last_message_at: new Date() },
    })

    // Create notification for the other participant (with deduplication check)
    const otherParticipantId = conversation.participant_one === userId
      ? conversation.participant_two
      : conversation.participant_one

    const sender = await prisma.user.findUnique({
      where: { user_id: userId },
      include: { user_profiles: true },
    })

    const senderName = sender?.user_profiles
      ? `${sender.user_profiles.first_name} ${sender.user_profiles.last_name}`.trim()
      : 'Someone'

    // Check for existing notification for this conversation to avoid duplicates
    const existingMessageNotification = await prisma.notifications.findFirst({
      where: {
        user_id: otherParticipantId,
        notification_type: 'Message',
        request_id: conversation.request_id ?? null,
        // Only deduplicate if same conversation (within last few seconds)
        created_at: { gte: new Date(Date.now() - 5000) },
      },
    })

    if (!existingMessageNotification) {
      await prisma.notifications.create({
        data: {
          user_id: otherParticipantId,
          notification_type: 'Message',
          title: 'New message',
          body: `${senderName}: ${content.substring(0, 100)}${content.length > 100 ? '...' : ''}`,
          request_id: conversation.request_id ?? null,
          is_read: false,
        },
      })
    }

    const formatted = {
      id: String(message.message_id),
      conversationId: String(message.conversation_id),
      senderId: String(message.sender_id),
      content: message.message_text,
      sentAt: message.sent_at,
      isRead: message.is_read,
      sender: message.users ? {
        id: String(message.users.user_id),
        fullName: message.users.user_profiles
          ? `${message.users.user_profiles.first_name} ${message.users.user_profiles.last_name}`.trim()
          : 'Unknown User',
        avatar: message.users.user_profiles?.profile_picture || null,
      } : null,
    }

    res.status(201).json({ data: formatted })
  } catch (error) {
    // Log the real error for debugging
    console.error('[Conversations] Send message error:', {
      route: `/api/conversations/${conversationId}/messages`,
      userId,
      conversationId,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    })
    throw error
  }
}))

/**
 * PATCH /api/conversations/:id/read
 * Mark all messages in a conversation as read
 */
router.patch('/:id/read', authenticate, validateParams(conversationParamsSchema), asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)
  const { id } = req.params

  const conversationId = parseInt(id, 10)

  // Verify user is participant
  const conversation = await prisma.conversations.findFirst({
    where: {
      conversation_id: conversationId,
      OR: [
        { participant_one: userId },
        { participant_two: userId },
      ],
    },
  })

  if (!conversation) {
    throw ApiError.notFound('Conversation not found')
  }

  await prisma.messages.updateMany({
    where: {
      conversation_id: conversationId,
      sender_id: { not: userId },
      is_read: false,
    },
    data: { is_read: true },
  })

  res.json({ message: 'Messages marked as read' })
}))

export { router as conversationRoutes }