/**
 * Tutor Request Routes
 * Tutor-only: manage incoming requests, view dashboard stats
 * Uses tutoring_requests table
 */

import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../middleware/errorHandler'
import { validateQuery, validateParams, validateBody } from '../middleware/validation'
import { authenticate, authorize } from '../middleware/auth'
import { ApiError } from '../middleware/errorHandler'
import prisma from '../config/database'

const router = Router()

// Validation schemas
const requestQuerySchema = z.object({
  status: z.enum(['Pending', 'Accepted', 'Rejected', 'Completed', 'Cancelled', 'all']).optional().default('all'),
  subject: z.string().optional(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().min(1).optional().default(1),
  limit: z.coerce.number().min(1).max(50).optional().default(20),
})

const requestParamsSchema = z.object({
  id: z.string().regex(/^\d+$/, 'Invalid request ID'),
})

const updateRequestSchema = z.object({
  status: z.enum(['Accepted', 'Rejected', 'Cancelled', 'Completed']),
  rejectionReason: z.string().max(255).optional(),
}).refine((data) => {
  if (data.status === 'Rejected' && !data.rejectionReason) {
    return false
  }
  return true
}, {
  message: 'Rejection reason is required when rejecting a request',
  path: ['rejectionReason'],
})

// Helper to parse query params
function parseQueryParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0]
  return value
}

/**
 * Convert tutoring_request to frontend tutor request format
 */
function convertRequestToTutorRequest(request: any) {
  // Map backend status (capitalized) to frontend status (uppercase)
  const statusMap: Record<string, string> = {
    Pending: 'PENDING',
    Accepted: 'ACCEPTED',
    Rejected: 'DECLINED',
    Cancelled: 'CANCELLED',
    Completed: 'COMPLETED',
  }

  // Calculate duration
  let duration = 60
  if (request.preferred_start_time && request.preferred_end_time) {
    const start = new Date(`2000-01-01T${request.preferred_start_time.toTimeString().slice(0, 5)}`)
    const end = new Date(`2000-01-01T${request.preferred_end_time.toTimeString().slice(0, 5)}`)
    duration = Math.round((end.getTime() - start.getTime()) / 60000)
  }

  // Format scheduledAt
  const scheduledAt = request.preferred_date
    ? new Date(`${request.preferred_date.toISOString().split('T')[0]}T${request.preferred_start_time.toTimeString().slice(0, 5)}`)
    : null

  const studentProfile = request.users?.user_profiles

  return {
    id: String(request.request_id),
    student: {
      id: String(request.users.user_id),
      fullName: studentProfile ? `${studentProfile.first_name} ${studentProfile.last_name}`.trim() : '',
      email: request.users.email,
      course: studentProfile?.program || '',
      yearLevel: studentProfile?.year_level?.toString() || '',
    },
    subject: request.subjects?.subject_name || '',
    topic: request.topic,
    scheduledAt,
    duration,
    sessionMode: request.session_mode,
    locationOrLink: request.location_or_link,
    status: statusMap[request.status] || request.status,
    notes: request.details,
    rejectionReason: request.rejection_reason,
    cancellationReason: request.cancellation_reason,
    createdAt: request.created_at,
    updatedAt: request.updated_at,
    respondedAt: request.responded_at,
    completedAt: request.completed_at,
    cancelledAt: request.cancelled_at,
  }
}

/**
 * GET /api/tutor-requests
 * Get incoming tutoring requests for the authenticated tutor
 */
router.get('/', authenticate, authorize('tutor', 'both'), validateQuery(requestQuerySchema), asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)
  const { status, subject, startDate, endDate, page, limit } = req.query

  const skip = (Number(page) - 1) * Number(limit)

  try {
    // Get tutor profile ID
    const tutorProfile = await prisma.tutorProfile.findUnique({
      where: { user_id: userId },
      select: { tutor_profile_id: true },
    })

    if (!tutorProfile) {
      throw ApiError.notFound('Tutor profile not found')
    }

    // Build where clause
    const where: any = {
      tutor_profile_id: tutorProfile.tutor_profile_id,
    }

    if (status && status !== 'all') {
      where.status = status
    }

    if (subject) {
      where.subjects = {
        subject_name: { equals: subject, mode: 'insensitive' },
      }
    }

    if (startDate || endDate) {
      where.preferred_date = {}
      if (startDate) where.preferred_date.gte = new Date(startDate as string)
      if (endDate) where.preferred_date.lte = new Date(endDate as string)
    }

    const [requests, total] = await Promise.all([
      prisma.tutoring_requests.findMany({
        where,
        skip,
        take: Number(limit),
        orderBy: [
          { status: 'asc' }, // Pending first
          { preferred_date: 'asc' },
          { preferred_start_time: 'asc' },
        ],
        include: {
          users: {
            select: {
              user_id: true,
              email: true,
              user_profiles: { select: { first_name: true, last_name: true, program: true, year_level: true } }
            }
          },
          subjects: { select: { subject_name: true } },
        },
      }),
      prisma.tutoring_requests.count({ where }),
    ])

    const requestList = requests.map(convertRequestToTutorRequest)

    res.json({
      data: requestList,
      pagination: {
        page: Number(page),
        limit: Number(limit),
        total,
        totalPages: Math.ceil(total / Number(limit)),
      },
    })
  } catch (error) {
    // Log the real error for debugging
    console.error('[TutorRequests] List error:', {
      route: '/api/tutor-requests',
      userId,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    })
    // Non-critical widget (Dashboard only fetches 5 pending): return empty array
    if (status === 'Pending' && Number(limit) <= 5) {
      res.json({
        data: [],
        pagination: { page: Number(page), limit: Number(limit), total: 0, totalPages: 0 },
      })
    } else {
      // For other uses, propagate the error
      throw error
    }
  }
}))

/**
 * GET /api/tutor-requests/stats/summary
 * Get dashboard stats for tutor
 */
router.get('/stats/summary', authenticate, authorize('tutor', 'both'), asyncHandler(async (req, res) => {
  const startTime = Date.now()
  const userId = parseInt(req.user!.id, 10)
  const userRole = req.user!.role

  console.log(`[TutorRequestStats] User ${userId} (${userRole}) requesting tutor request stats`)

  const tutorProfile = await prisma.tutorProfile.findUnique({
    where: { user_id: userId },
    select: { tutor_profile_id: true },
  })

  if (!tutorProfile) {
    console.warn(`[TutorRequestStats] User ${userId} has no tutor profile`)
    throw ApiError.notFound('Tutor profile not found')
  }

  const tutorProfileId = tutorProfile.tutor_profile_id

  const [
    pendingRequests,
    acceptedRequests,
    completedRequests,
    declinedRequests,
  ] = await Promise.all([
    prisma.tutoring_requests.count({ where: { tutor_profile_id: tutorProfileId, status: 'Pending' } }),
    prisma.tutoring_requests.count({ where: { tutor_profile_id: tutorProfileId, status: 'Accepted' } }),
    prisma.tutoring_requests.count({ where: { tutor_profile_id: tutorProfileId, status: 'Completed' } }),
    prisma.tutoring_requests.count({ where: { tutor_profile_id: tutorProfileId, status: 'Rejected' } }),
  ])

  // Get upcoming sessions (accepted, future date)
  const upcomingSessions = await prisma.tutoring_requests.count({
    where: {
      tutor_profile_id: tutorProfileId,
      status: 'Accepted',
      preferred_date: { gte: new Date() },
    },
  })

  const duration = Date.now() - startTime
  console.log(`[TutorRequestStats] User ${userId} tutor request stats completed in ${duration}ms`, {
    pendingRequests,
    acceptedSessions: upcomingSessions,
    completedSessions: completedRequests,
    declinedRequests,
  })

  res.json({
    stats: {
      pendingRequests,
      acceptedSessions: upcomingSessions,
      completedSessions: completedRequests,
      declinedRequests,
    },
  })
}))

/**
 * GET /api/tutor-requests/:id
 * Get single request details
 */
router.get('/:id', authenticate, authorize('tutor', 'both'), validateParams(requestParamsSchema), asyncHandler(async (req, res) => {
  const { id } = req.params
  const userId = parseInt(req.user!.id, 10)

  const tutorProfile = await prisma.tutorProfile.findUnique({
    where: { user_id: userId },
    select: { tutor_profile_id: true },
  })

  if (!tutorProfile) {
    throw ApiError.notFound('Tutor profile not found')
  }

  const request = await prisma.tutoring_requests.findFirst({
    where: {
      request_id: parseInt(id, 10),
      tutor_profile_id: tutorProfile.tutor_profile_id,
    },
    include: {
      users: {
        select: {
          user_id: true,
          email: true,
          user_profiles: { select: { first_name: true, last_name: true, program: true, year_level: true, bio: true } }
        }
      },
      subjects: { select: { subject_name: true } },
      reviews: { select: { review_id: true, rating: true, comment: true, created_at: true } },
    },
  })

  if (!request) {
    throw ApiError.notFound('Request not found')
  }

  // Get student's subjects (what they need help with)
  const studentSubjects = await prisma.tutee_subjects.findMany({
    where: { user_id: request.student_id },
    include: { subjects: { select: { subject_name: true } } },
  })

  const studentProfile = request.users?.user_profiles

  res.json({
    request: {
      ...convertRequestToTutorRequest(request),
      student: {
        ...convertRequestToTutorRequest(request).student,
        bio: studentProfile?.bio || null,
        subjectsNeedHelp: studentSubjects.map(ts => ts.subjects.subject_name),
      },
      rating: request.reviews ? {
        id: String(request.reviews.review_id),
        score: request.reviews.rating,
        comment: request.reviews.comment,
        createdAt: request.reviews.created_at,
      } : null,
    },
  })
}))

/**
 * PATCH /api/tutor-requests/:id
 * Update request status (accept/reject/cancel)
 */
router.patch('/:id', authenticate, authorize('tutor', 'both'), validateParams(requestParamsSchema), validateBody(updateRequestSchema), asyncHandler(async (req, res) => {
  const { id } = req.params
  const userId = parseInt(req.user!.id, 10)
  const { status, rejectionReason } = req.body

  const tutorProfile = await prisma.tutorProfile.findUnique({
    where: { user_id: userId },
    select: { tutor_profile_id: true },
  })

  if (!tutorProfile) {
    throw ApiError.notFound('Tutor profile not found')
  }

  const request = await prisma.tutoring_requests.findFirst({
    where: {
      request_id: parseInt(id, 10),
      tutor_profile_id: tutorProfile.tutor_profile_id,
    },
    include: {
      users: {
        select: {
          user_id: true,
          email: true,
          user_profiles: { select: { first_name: true, last_name: true, program: true, year_level: true } }
        }
      },
      subjects: { select: { subject_name: true } },
    },
  })

  if (!request) {
    throw ApiError.notFound('Request not found')
  }

  // Validate status transition
  const validTransitions: Record<string, string[]> = {
    Pending: ['Accepted', 'Rejected', 'Cancelled'],
    Accepted: ['Completed', 'Cancelled'],
    Rejected: [],
    Cancelled: [],
    Completed: [],
  }

  const allowedNext = validTransitions[request.status] || []
  if (!allowedNext.includes(status)) {
    throw ApiError.badRequest(`Cannot change status from ${request.status} to ${status}`)
  }

  // Build update data
  const updateData: any = { status }
  if (status === 'Accepted' || status === 'Rejected') {
    updateData.responded_at = new Date()
  }
  if (status === 'Completed') {
    updateData.completed_at = new Date()
  }
  if (status === 'Cancelled') {
    updateData.cancelled_at = new Date()
  }
  if (rejectionReason) {
    updateData.rejection_reason = rejectionReason
  }

  // Check for scheduling conflicts if accepting
  if (status === 'Accepted') {
    const conflictingRequest = await prisma.tutoring_requests.findFirst({
      where: {
        tutor_profile_id: tutorProfile.tutor_profile_id,
        request_id: { not: request.request_id },
        status: { in: ['Pending', 'Accepted'] },
        preferred_date: request.preferred_date,
        AND: [
          { preferred_start_time: { lt: request.preferred_end_time } },
          { preferred_end_time: { gt: request.preferred_start_time } },
        ],
      },
    })

    if (conflictingRequest) {
      throw ApiError.conflict('Accepting this request would create a scheduling conflict with another session')
    }
  }

  const updatedRequest = await prisma.tutoring_requests.update({
    where: { request_id: parseInt(id, 10) },
    data: updateData,
    include: {
      users: {
        select: {
          user_id: true,
          email: true,
          user_profiles: { select: { first_name: true, last_name: true, program: true, year_level: true } }
        }
      },
      subjects: { select: { subject_name: true } },
    },
  })

  // Create notification for student (with deduplication check)
  const subjectName = request.subjects?.subject_name || 'a session'
  const topicName = request.topic || ''
  const subjectWithTopic = topicName ? `${subjectName} – ${topicName}` : subjectName

  const notificationMessages: Record<string, { title: string; body: string }> = {
    Accepted: {
      title: 'Request Accepted',
      body: `Your session request for ${subjectWithTopic} has been accepted`,
    },
    Rejected: {
      title: 'Request Declined',
      body: `Your session request for ${subjectWithTopic} was declined${rejectionReason ? `: ${rejectionReason}` : ''}`,
    },
    Cancelled: {
      title: 'Request Cancelled',
      body: `The session request for ${subjectWithTopic} was cancelled by the tutor`,
    },
  }

  if (notificationMessages[status]) {
    const existingNotification = await prisma.notifications.findFirst({
      where: {
        user_id: request.student_id,
        request_id: request.request_id,
        notification_type: 'Request',
        title: notificationMessages[status].title,
      },
    })

    if (!existingNotification) {
      await prisma.notifications.create({
        data: {
          user_id: request.student_id,
          notification_type: 'Request',
          title: notificationMessages[status].title,
          body: notificationMessages[status].body,
          request_id: request.request_id,
        },
      })
    }
  }

  res.json({
    request: convertRequestToTutorRequest(updatedRequest),
    message: `Request ${status.toLowerCase()} successfully`,
  })
}))

/**
 * GET /api/tutor-requests/schedule/upcoming
 * Get upcoming sessions for tutor (accepted requests with future dates)
 */
router.get('/schedule/upcoming', authenticate, authorize('tutor', 'both'), asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)

  const tutorProfile = await prisma.tutorProfile.findUnique({
    where: { user_id: userId },
    select: { tutor_profile_id: true },
  })

  if (!tutorProfile) {
    throw ApiError.notFound('Tutor profile not found')
  }

  const requests = await prisma.tutoring_requests.findMany({
    where: {
      tutor_profile_id: tutorProfile.tutor_profile_id,
      status: 'Accepted',
      preferred_date: { gte: new Date() },
    },
    orderBy: [
      { preferred_date: 'asc' },
      { preferred_start_time: 'asc' },
    ],
    include: {
      users: {
        select: {
          user_id: true,
          email: true,
          user_profiles: { select: { first_name: true, last_name: true, program: true } }
        }
      },
      subjects: { select: { subject_name: true } },
    },
  })

  const sessions = requests.map(r => ({
    ...convertRequestToTutorRequest(r),
    student: {
      ...convertRequestToTutorRequest(r).student,
    },
  }))

  res.json({ sessions })
}))

export { router as requestRoutes }