/**
 * Session Routes
 * Session management: create, read, update, rate
 */

import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../middleware/errorHandler'
import { validateBody, validateQuery, validateParams } from '../middleware/validation'
import { authenticate, authorize } from '../middleware/auth'
import { ApiError } from '../middleware/errorHandler'
import prisma from '../config/database'

const router = Router()

// Validation schemas
const createSessionSchema = z.object({
  tutorId: z.string().min(1, 'Tutor ID is required'),
  subject: z.string().min(1, 'Subject is required').max(100),
  topic: z.string().max(500).optional(),
  scheduledAt: z.string().datetime('Invalid date format'),
  duration: z.union([z.literal(60), z.literal(90), z.literal(120)]),
  notes: z.string().max(1000).optional(),
})

const updateSessionSchema = z.object({
  subject: z.string().min(1).max(100).optional(),
  topic: z.string().max(500).optional(),
  scheduledAt: z.string().datetime().optional(),
  duration: z.union([z.literal(60), z.literal(90), z.literal(120)]).optional(),
  status: z.enum(['PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'COMPLETED']).optional(),
  notes: z.string().max(1000).optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: 'At least one field must be provided',
})

const rateSessionSchema = z.object({
  score: z.number().int().min(1).max(5),
  comment: z.string().max(1000).optional(),
})

const sessionQuerySchema = z.object({
  status: z.enum(['PENDING', 'ACCEPTED', 'DECLINED', 'CANCELLED', 'COMPLETED', 'all']).optional().default('all'),
  role: z.enum(['student', 'tutor', 'all']).optional().default('all'),
  startDate: z.string().datetime().optional(),
  endDate: z.string().datetime().optional(),
  page: z.coerce.number().min(1).optional().default(1),
  limit: z.coerce.number().min(1).max(50).optional().default(20),
})

const sessionParamsSchema = z.object({
  id: z.string().cuid(),
})

/**
 * GET /api/sessions
 * Get sessions for current user (as student or tutor)
 */
router.get('/', authenticate, validateQuery(sessionQuerySchema), asyncHandler(async (req, res) => {
  const userId = req.user!.id
  const userRole = req.user!.role
  const { status, role, startDate, endDate, page, limit } = req.query

  const skip = (Number(page) - 1) * Number(limit)

  // Build where clause based on user role and query params
  const where: any = {}

  // Role filter: student sees their sessions, tutor sees their sessions
  if (role === 'student' || (role === 'all' && userRole === 'seeker')) {
    where.studentId = userId
  } else if (role === 'tutor' || (role === 'all' && userRole === 'tutor')) {
    where.tutorId = userId
  } else if (role === 'all' && userRole === 'both') {
    where.OR = [
      { studentId: userId },
      { tutorId: userId },
    ]
  }

  // Status filter
  if (status && status !== 'all') {
    where.status = status
  }

  // Date range filter
  if (startDate || endDate) {
    where.scheduledAt = {}
    if (startDate) where.scheduledAt.gte = new Date(startDate as string)
    if (endDate) where.scheduledAt.lte = new Date(endDate as string)
  }

  // Fetch sessions with related data
  const [sessions, total] = await Promise.all([
    prisma.session.findMany({
      where,
      skip,
      take: Number(limit),
      orderBy: { scheduledAt: 'asc' },
      include: {
        student: {
          select: { id: true, fullName: true, email: true, course: true },
        },
        tutor: {
          select: { id: true, fullName: true, email: true, course: true },
        },
        rating: true,
      },
    }),
    prisma.session.count({ where }),
  ])

  // Transform response
  const sessionList = sessions.map((session) => ({
    id: session.id,
    subject: session.subject,
    topic: session.topic,
    scheduledAt: session.scheduledAt,
    duration: session.duration,
    status: session.status,
    notes: session.notes,
    student: session.student,
    tutor: session.tutor,
    rating: session.rating,
    isStudent: session.studentId === userId,
    isTutor: session.tutorId === userId,
    createdAt: session.createdAt,
    updatedAt: session.updatedAt,
  }))

  res.json({
    sessions: sessionList,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      totalPages: Math.ceil(total / Number(limit)),
    },
  })
}))

/**
 * GET /api/sessions/:id
 * Get single session details
 */
router.get('/:id', authenticate, validateParams(sessionParamsSchema), asyncHandler(async (req, res) => {
  const { id } = req.params
  const userId = req.user!.id

  const session = await prisma.session.findUnique({
    where: { id },
    include: {
      student: {
        select: { id: true, fullName: true, email: true, course: true, yearLevel: true },
      },
      tutor: {
        select: { id: true, fullName: true, email: true, course: true },
      },
      rating: true,
    },
  })

  if (!session) {
    throw ApiError.notFound('Session not found')
  }

  // Check authorization - only student or tutor can view
  if (session.studentId !== userId && session.tutorId !== userId) {
    throw ApiError.forbidden('Not authorized to view this session')
  }

  res.json({
    session: {
      id: session.id,
      subject: session.subject,
      topic: session.topic,
      scheduledAt: session.scheduledAt,
      duration: session.duration,
      status: session.status,
      notes: session.notes,
      student: session.student,
      tutor: session.tutor,
      rating: session.rating,
      isStudent: session.studentId === userId,
      isTutor: session.tutorId === userId,
      createdAt: session.createdAt,
      updatedAt: session.updatedAt,
    },
  })
}))

/**
 * POST /api/sessions
 * Create a new session request (student books a tutor)
 */
router.post('/', authenticate, validateBody(createSessionSchema), asyncHandler(async (req, res) => {
  const userId = req.user!.id
  const userRole = req.user!.role

  // Only seekers and both can book sessions
  if (userRole !== 'seeker' && userRole !== 'both') {
    throw ApiError.forbidden('Only students can book sessions')
  }

  const { tutorId, subject, topic, scheduledAt, duration, notes } = req.body

  // Verify tutor exists and is active
  const tutor = await prisma.user.findUnique({
    where: { id: tutorId },
    include: { tutorProfile: true },
  })

  if (!tutor || !tutor.tutorProfile || !tutor.tutorProfile.isActive) {
    throw ApiError.notFound('Tutor not found or not available')
  }

  // Check if tutor is available at the requested time
  const requestedTime = new Date(scheduledAt)
  const dayOfWeek = requestedTime.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()
  const hour = requestedTime.getHours()

  let timeSlot: 'morning' | 'afternoon' | 'evening'
  if (hour >= 8 && hour < 12) timeSlot = 'morning'
  else if (hour >= 12 && hour < 17) timeSlot = 'afternoon'
  else timeSlot = 'evening'

  const tutorAvailability = tutor.tutorProfile.availability as Record<string, Record<string, boolean>>
  if (!tutorAvailability[dayOfWeek]?.[timeSlot]) {
    throw ApiError.badRequest('Tutor is not available at the requested time')
  }

  // Check for conflicting sessions (student or tutor already booked)
  const endTime = new Date(requestedTime.getTime() + duration * 60000)
  const conflictingSession = await prisma.session.findFirst({
    where: {
      OR: [
        { studentId: userId },
        { tutorId: tutorId },
      ],
      status: { in: ['PENDING', 'ACCEPTED'] },
      AND: [
        { scheduledAt: { lt: endTime } },
        { scheduledAt: { gte: requestedTime } },
      ],
    },
  })

  if (conflictingSession) {
    throw ApiError.conflict('Time slot conflicts with an existing session')
  }

  // Create session
  const session = await prisma.session.create({
    data: {
      studentId: userId,
      tutorId,
      subject,
      topic,
      scheduledAt: requestedTime,
      duration,
      status: 'PENDING',
      notes,
    },
    include: {
      student: { select: { id: true, fullName: true, email: true } },
      tutor: { select: { id: true, fullName: true, email: true } },
    },
  })

  // TODO: Send notification to tutor (email/push)

  res.status(201).json({
    session: {
      id: session.id,
      subject: session.subject,
      topic: session.topic,
      scheduledAt: session.scheduledAt,
      duration: session.duration,
      status: session.status,
      notes: session.notes,
      student: session.student,
      tutor: session.tutor,
      createdAt: session.createdAt,
    },
    message: 'Session request sent successfully. Tutor will respond soon.',
  })
}))

/**
 * PATCH /api/sessions/:id
 * Update session (status, details, etc.)
 * Students can cancel, tutors can accept/decline, both can update details before acceptance
 */
router.patch('/:id', authenticate, validateParams(sessionParamsSchema), validateBody(updateSessionSchema), asyncHandler(async (req, res) => {
  const { id } = req.params
  const userId = req.user!.id
  const userRole = req.user!.role
  const data = req.body

  const session = await prisma.session.findUnique({
    where: { id },
    include: {
      student: { select: { id: true, fullName: true, email: true } },
      tutor: { select: { id: true, fullName: true, email: true } },
    },
  })

  if (!session) {
    throw ApiError.notFound('Session not found')
  }

  const isStudent = session.studentId === userId
  const isTutor = session.tutorId === userId

  if (!isStudent && !isTutor) {
    throw ApiError.forbidden('Not authorized to update this session')
  }

  // Validate status transitions
  if (data.status) {
    const validTransitions: Record<string, string[]> = {
      PENDING: ['ACCEPTED', 'DECLINED', 'CANCELLED'],
      ACCEPTED: ['COMPLETED', 'CANCELLED'],
      DECLINED: [],
      CANCELLED: [],
      COMPLETED: [],
    }

    const allowedNext = validTransitions[session.status] || []
    if (!allowedNext.includes(data.status)) {
      throw ApiError.badRequest(`Cannot change status from ${session.status} to ${data.status}`)
    }

    // Only tutor can accept/decline
    if (['ACCEPTED', 'DECLINED'].includes(data.status) && !isTutor) {
      throw ApiError.forbidden('Only the tutor can accept or decline sessions')
    }

    // Only student can cancel pending/accepted sessions
    if (data.status === 'CANCELLED' && !isStudent && session.status !== 'PENDING') {
      throw ApiError.forbidden('Only the student can cancel this session')
    }

    // Tutors can cancel pending sessions too
    if (data.status === 'CANCELLED' && isTutor && session.status === 'PENDING') {
      // Allow tutor to cancel pending
    }
  }

  // Students/tutors can update details only if session is PENDING
  const allowedDetailFields = ['subject', 'topic', 'scheduledAt', 'duration', 'notes']
  const hasDetailChanges = Object.keys(data).some((k) => allowedDetailFields.includes(k))

  if (hasDetailChanges && session.status !== 'PENDING') {
    throw ApiError.badRequest('Cannot update session details after it has been accepted or declined')
  }

  // If rescheduling, check availability and conflicts
  if (data.scheduledAt || data.duration) {
    const newScheduledAt = data.scheduledAt ? new Date(data.scheduledAt) : session.scheduledAt
    const newDuration = data.duration || session.duration
    const newEndTime = new Date(newScheduledAt.getTime() + newDuration * 60000)

    // Check tutor availability for new time
    if (data.scheduledAt) {
      const tutor = await prisma.user.findUnique({
        where: { id: session.tutorId },
        include: { tutorProfile: true },
      })

      if (tutor?.tutorProfile) {
        const dayOfWeek = newScheduledAt.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()
        const hour = newScheduledAt.getHours()
        let timeSlot: 'morning' | 'afternoon' | 'evening'
        if (hour >= 8 && hour < 12) timeSlot = 'morning'
        else if (hour >= 12 && hour < 17) timeSlot = 'afternoon'
        else timeSlot = 'evening'

        const tutorAvailability = tutor.tutorProfile.availability as Record<string, Record<string, boolean>>
        if (!tutorAvailability[dayOfWeek]?.[timeSlot]) {
          throw ApiError.badRequest('Tutor is not available at the requested time')
        }
      }
    }

    // Check conflicts
    const conflictingSession = await prisma.session.findFirst({
      where: {
        id: { not: id },
        OR: [
          { studentId: session.studentId },
          { tutorId: session.tutorId },
        ],
        status: { in: ['PENDING', 'ACCEPTED'] },
        AND: [
          { scheduledAt: { lt: newEndTime } },
          { scheduledAt: { gte: newScheduledAt } },
        ],
      },
    })

    if (conflictingSession) {
      throw ApiError.conflict('Time slot conflicts with another session')
    }
  }

  // Update session
  const updatedSession = await prisma.session.update({
    where: { id },
    data,
    include: {
      student: { select: { id: true, fullName: true, email: true } },
      tutor: { select: { id: true, fullName: true, email: true } },
      rating: true,
    },
  })

  // TODO: Send notifications based on status change

  res.json({
    session: {
      id: updatedSession.id,
      subject: updatedSession.subject,
      topic: updatedSession.topic,
      scheduledAt: updatedSession.scheduledAt,
      duration: updatedSession.duration,
      status: updatedSession.status,
      notes: updatedSession.notes,
      student: updatedSession.student,
      tutor: updatedSession.tutor,
      rating: updatedSession.rating,
      isStudent: updatedSession.studentId === userId,
      isTutor: updatedSession.tutorId === userId,
      createdAt: updatedSession.createdAt,
      updatedAt: updatedSession.updatedAt,
    },
  })
}))

/**
 * POST /api/sessions/:id/rate
 * Rate a completed session (student rates tutor)
 */
router.post('/:id/rate', authenticate, validateParams(sessionParamsSchema), validateBody(rateSessionSchema), asyncHandler(async (req, res) => {
  const { id } = req.params
  const userId = req.user!.id
  const { score, comment } = req.body

  const session = await prisma.session.findUnique({
    where: { id },
    include: { rating: true },
  })

  if (!session) {
    throw ApiError.notFound('Session not found')
  }

  // Only student can rate
  if (session.studentId !== userId) {
    throw ApiError.forbidden('Only the student can rate this session')
  }

  // Session must be completed
  if (session.status !== 'COMPLETED') {
    throw ApiError.badRequest('Can only rate completed sessions')
  }

  // Check if already rated
  if (session.rating) {
    throw ApiError.conflict('Session already rated')
  }

  // Create rating
  const rating = await prisma.rating.create({
    data: {
      sessionId: id,
      studentId: userId,
      tutorId: session.tutorId,
      score,
      comment,
    },
  })

  // Update tutor's average rating
  const tutorRatings = await prisma.rating.findMany({
    where: { tutorId: session.tutorId },
    select: { score: true },
  })

  const avgRating = tutorRatings.reduce((sum, r) => sum + r.score, 0) / tutorRatings.length

  await prisma.tutorProfile.update({
    where: { userId: session.tutorId },
    data: {
      rating: avgRating,
      totalReviews: tutorRatings.length,
    },
  })

  res.status(201).json({
    rating: {
      id: rating.id,
      sessionId: rating.sessionId,
      score: rating.score,
      comment: rating.comment,
      createdAt: rating.createdAt,
    },
    message: 'Rating submitted successfully',
  })
}))

/**
 * DELETE /api/sessions/:id
 * Cancel/delete a session (only if PENDING)
 */
router.delete('/:id', authenticate, validateParams(sessionParamsSchema), asyncHandler(async (req, res) => {
  const { id } = req.params
  const userId = req.user!.id

  const session = await prisma.session.findUnique({
    where: { id },
  })

  if (!session) {
    throw ApiError.notFound('Session not found')
  }

  // Only student or tutor can cancel
  if (session.studentId !== userId && session.tutorId !== userId) {
    throw ApiError.forbidden('Not authorized to cancel this session')
  }

  // Can only cancel PENDING sessions
  if (session.status !== 'PENDING') {
    throw ApiError.badRequest('Can only cancel pending sessions')
  }

  await prisma.session.delete({ where: { id } })

  res.json({ message: 'Session cancelled successfully' })
}))

export { router as sessionRoutes }