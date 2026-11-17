/**
 * Tutor Request Routes
 * Manage incoming session requests for tutors: list, accept, decline
 */

import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../middleware/errorHandler'
import { validateBody, validateParams } from '../middleware/validation'
import { authenticate, authorize } from '../middleware/auth'
import { ApiError } from '../middleware/errorHandler'
import prisma from '../config/database'

const router = Router()

// Validation schemas
const updateRequestSchema = z.object({
  status: z.enum(['ACCEPTED', 'DECLINED']),
})

const requestParamsSchema = z.object({
  id: z.string().cuid(),
})

// Helper to parse query params that might be arrays
function parseQueryParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0]
  return value
}

/**
 * GET /api/tutor-requests
 * Get incoming session requests for the authenticated tutor
 */
router.get('/', authenticate, authorize('tutor', 'both'), asyncHandler(async (req, res) => {
  const userId = req.user!.id
  const status = parseQueryParam(req.query.status as string | string[]) || 'PENDING'
  const page = Math.max(1, parseInt(parseQueryParam(req.query.page as string | string[]) || '1', 10))
  const limit = Math.min(50, Math.max(1, parseInt(parseQueryParam(req.query.limit as string | string[]) || '20', 10)))

  const skip = (page - 1) * limit

  const where: any = {
    tutorId: userId,
  }

  if (status && status !== 'all') {
    where.status = status
  }

  const [requests, total] = await Promise.all([
    prisma.session.findMany({
      where,
      skip,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        student: {
          select: {
            id: true,
            fullName: true,
            email: true,
            course: true,
            yearLevel: true,
            subjectsNeedHelp: true,
            goal: true,
          },
        },
        tutor: {
          select: {
            id: true,
            fullName: true,
            email: true,
          },
        },
      },
    }),
    prisma.session.count({ where }),
  ])

  const requestList = requests.map((request) => ({
    id: request.id,
    subject: request.subject,
    topic: request.topic,
    scheduledAt: request.scheduledAt,
    duration: request.duration,
    status: request.status,
    notes: request.notes,
    student: request.student,
    tutor: request.tutor,
    createdAt: request.createdAt,
    updatedAt: request.updatedAt,
  }))

  res.json({
    requests: requestList,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
    },
  })
}))

/**
 * GET /api/tutor-requests/:id
 * Get single request details
 */
router.get('/:id', authenticate, authorize('tutor', 'both'), validateParams(requestParamsSchema), asyncHandler(async (req, res) => {
  const { id } = req.params
  const userId = req.user!.id

  const request = await prisma.session.findUnique({
    where: { id },
    include: {
      student: {
        select: {
          id: true,
          fullName: true,
          email: true,
          course: true,
          yearLevel: true,
          subjectsNeedHelp: true,
          goal: true,
        },
      },
      tutor: {
        select: {
          id: true,
          fullName: true,
          email: true,
        },
      },
    },
  })

  if (!request) {
    throw ApiError.notFound('Request not found')
  }

  // Ensure the tutor owns this request
  if (request.tutorId !== userId) {
    throw ApiError.forbidden('Not authorized to view this request')
  }

  res.json({
    request: {
      id: request.id,
      subject: request.subject,
      topic: request.topic,
      scheduledAt: request.scheduledAt,
      duration: request.duration,
      status: request.status,
      notes: request.notes,
      student: request.student,
      tutor: request.tutor,
      createdAt: request.createdAt,
      updatedAt: request.updatedAt,
    },
  })
}))

/**
 * PATCH /api/tutor-requests/:id
 * Accept or decline a session request
 */
router.patch('/:id', authenticate, authorize('tutor', 'both'), validateParams(requestParamsSchema), validateBody(updateRequestSchema), asyncHandler(async (req, res) => {
  const { id } = req.params
  const userId = req.user!.id
  const { status } = req.body

  const request = await prisma.session.findUnique({
    where: { id },
    include: {
      student: { select: { id: true, fullName: true, email: true } },
      tutor: { select: { id: true, fullName: true, email: true } },
    },
  })

  if (!request) {
    throw ApiError.notFound('Request not found')
  }

  // Ensure the tutor owns this request
  if (request.tutorId !== userId) {
    throw ApiError.forbidden('Not authorized to update this request')
  }

  // Can only update PENDING requests
  if (request.status !== 'PENDING') {
    throw ApiError.badRequest('Can only update pending requests')
  }

  // Validate status transition
  if (!['ACCEPTED', 'DECLINED'].includes(status)) {
    throw ApiError.badRequest('Invalid status. Must be ACCEPTED or DECLINED')
  }

  // Check for scheduling conflicts if accepting
  if (status === 'ACCEPTED') {
    const requestedTime = request.scheduledAt
    const endTime = new Date(requestedTime.getTime() + request.duration * 60000)

    const conflictingSession = await prisma.session.findFirst({
      where: {
        id: { not: id },
        tutorId: userId,
        status: { in: ['PENDING', 'ACCEPTED'] },
        AND: [
          { scheduledAt: { lt: endTime } },
          { scheduledAt: { gte: requestedTime } },
        ],
      },
    })

    if (conflictingSession) {
      throw ApiError.conflict('Accepting this request would conflict with another session')
    }
  }

  // Update the request
  const updatedRequest = await prisma.session.update({
    where: { id },
    data: {
      status,
    },
    include: {
      student: { select: { id: true, fullName: true, email: true } },
      tutor: { select: { id: true, fullName: true, email: true } },
    },
  })

  // TODO: Send notification to student about acceptance/declination

  res.json({
    request: {
      id: updatedRequest.id,
      subject: updatedRequest.subject,
      topic: updatedRequest.topic,
      scheduledAt: updatedRequest.scheduledAt,
      duration: updatedRequest.duration,
      status: updatedRequest.status,
      notes: updatedRequest.notes,
      student: updatedRequest.student,
      tutor: updatedRequest.tutor,
      createdAt: updatedRequest.createdAt,
      updatedAt: updatedRequest.updatedAt,
    },
    message: status === 'ACCEPTED' ? 'Request accepted successfully' : 'Request declined',
  })
}))

/**
 * GET /api/tutor-requests/stats/summary
 * Get summary statistics for tutor dashboard
 */
router.get('/stats/summary', authenticate, authorize('tutor', 'both'), asyncHandler(async (req, res) => {
  const userId = req.user!.id

  const [
    pendingCount,
    acceptedCount,
    completedCount,
  ] = await Promise.all([
    prisma.session.count({
      where: { tutorId: userId, status: 'PENDING' },
    }),
    prisma.session.count({
      where: { tutorId: userId, status: 'ACCEPTED' },
    }),
    prisma.session.count({
      where: { tutorId: userId, status: 'COMPLETED' },
    }),
  ])

  res.json({
    stats: {
      pendingRequests: pendingCount,
      acceptedSessions: acceptedCount,
      completedSessions: completedCount,
    },
  })
}))

export { router as requestRoutes }