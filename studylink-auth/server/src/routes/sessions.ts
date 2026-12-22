/**
 * Session Routes (mapped to tutoring_requests)
 * Session management: create, read, update, rate
 * Uses tutoring_requests table with reviews for ratings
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
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Invalid date format (YYYY-MM-DD)'),
  preferredStartTime: z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time format (HH:MM)'),
  preferredEndTime: z.string().regex(/^\d{2}:\d{2}$/, 'Invalid time format (HH:MM)'),
  sessionMode: z.enum(['Online', 'In_person']).optional().default('Online'),
  locationOrLink: z.string().max(255).optional(),
  details: z.string().max(1000).optional(),
})

const updateSessionSchema = z.object({
  topic: z.string().max(500).optional(),
  preferredDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  preferredStartTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  preferredEndTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  sessionMode: z.enum(['Online', 'In_person']).optional(),
  locationOrLink: z.string().max(255).optional(),
  details: z.string().max(1000).optional(),
  status: z.enum(['Pending', 'Accepted', 'Rejected', 'Completed', 'Cancelled']).optional(),
  rejectionReason: z.string().max(255).optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: 'At least one field must be provided',
})

const rateSessionSchema = z.object({
  score: z.number().int().min(1).max(5),
  comment: z.string().max(500).optional(),
})

const sessionQuerySchema = z.object({
  status: z.enum(['Pending', 'Accepted', 'Rejected', 'Completed', 'Cancelled', 'all']).optional().default('all'),
  role: z.enum(['student', 'tutor', 'all']).optional().default('all'),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  page: z.coerce.number().min(1).optional().default(1),
  limit: z.coerce.number().min(1).max(50).optional().default(20),
})

const sessionParamsSchema = z.object({
  id: z.string().regex(/^\d+$/, 'Invalid request ID'),
})

// Helper to parse query params that might be arrays
function parseQueryParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0]
  return value
}

/**
 * Format a user_profiles row's college as a display string
 * e.g., "CCIS - College of Computing and Information Sciences"
 */
function formatCollege(profile: any): string {
  return profile?.colleges
    ? `${profile.colleges.college_code} - ${profile.colleges.college_name}`
    : ''
}

/**
 * Convert tutoring_request to frontend session format
 */
function convertRequestToSession(request: any, userId: number) {
  const isStudent = request.student_id === userId
  const isTutor = request.tutor_profiles?.user_id === userId

  // Map backend status (capitalized) to frontend status (uppercase)
  const statusMap: Record<string, string> = {
    Pending: 'PENDING',
    Accepted: 'ACCEPTED',
    Rejected: 'DECLINED',
    Cancelled: 'CANCELLED',
    Completed: 'COMPLETED',
  }

  // Combine date and time for frontend scheduledAt
  // preferred_date is Date, preferred_start_time is Date (stored as 2000-01-01T10:00:00.000Z format)
  let scheduledAt = null
  if (request.preferred_date && request.preferred_start_time) {
    const dateStr = request.preferred_date.toISOString().split('T')[0]
    const timeStr = request.preferred_start_time.toTimeString().slice(0, 5)
    scheduledAt = new Date(`${dateStr}T${timeStr}`)
  }

  // Calculate duration in minutes
  let duration = 60
  if (request.preferred_start_time && request.preferred_end_time) {
    const start = new Date(`2000-01-01T${request.preferred_start_time.toTimeString().slice(0, 5)}`)
    const end = new Date(`2000-01-01T${request.preferred_end_time.toTimeString().slice(0, 5)}`)
    duration = Math.round((end.getTime() - start.getTime()) / 60000)
  }

  // Get review if exists
  let rating = null
  if (request.reviews) {
    const r = request.reviews
    rating = {
      id: String(r.review_id),
      sessionId: String(r.request_id),
      score: r.rating,
      comment: r.comment,
      createdAt: r.created_at,
    }
  }

  // Format cancelled_at to Manila timezone if present
  let cancelledAtManila: string | null = null
  if (request.cancelled_at) {
    cancelledAtManila = new Date(request.cancelled_at).toLocaleString('en-PH', {
      timeZone: 'Asia/Manila',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  return {
    id: String(request.request_id),
    subject: request.subjects?.subject_name || '',
    topic: request.topic,
    scheduledAt,
    duration,
    status: statusMap[request.status] || request.status,
    notes: request.details,
    sessionMode: request.session_mode,
    locationOrLink: request.location_or_link,
    rejectionReason: request.rejection_reason,
    student: request.users ? {
      id: String(request.users.user_id),
      fullName: request.users.user_profiles ? `${request.users.user_profiles.first_name} ${request.users.user_profiles.last_name}`.trim() : '',
      email: request.users.email,
      course: request.users.user_profiles?.program || '',
      college: formatCollege(request.users.user_profiles),
    } : null,
    tutor: request.tutor_profiles?.users ? {
      id: String(request.tutor_profiles.users.user_id),
      fullName: request.tutor_profiles.users.user_profiles ? `${request.tutor_profiles.users.user_profiles.first_name} ${request.tutor_profiles.users.user_profiles.last_name}`.trim() : '',
      email: request.tutor_profiles.users.email,
      course: request.tutor_profiles.users.user_profiles?.program || '',
      college: formatCollege(request.tutor_profiles.users.user_profiles),
    } : null,
    rating,
    isStudent,
    isTutor,
    createdAt: request.created_at,
    updatedAt: request.updated_at,
    cancelledBy: request.cancelled_by ? String(request.cancelled_by) : null,
    cancellationReason: request.cancellation_reason,
    cancelledAt: cancelledAtManila,
  }
}

/**
 * GET /api/sessions
 * Get tutoring requests for current user (as student or tutor)
 */
router.get('/', authenticate, validateQuery(sessionQuerySchema), asyncHandler(async (req, res) => {
  const startTime = Date.now()
  const userId = parseInt(req.user!.id, 10)
  const userRole = req.user!.role
  const { status, role, startDate, endDate, page, limit } = req.query

  console.log(`[Sessions] User ${userId} (${userRole}) fetching sessions`, { status, role, startDate, endDate, page, limit })

  const skip = (Number(page) - 1) * Number(limit)

  // Build where clause based on user role and query params
  const where: any = {}

  // Role filter: student sees their requests, tutor sees requests to them
  if (role === 'student' || (role === 'all' && userRole === 'seeker')) {
    where.student_id = userId
  } else if (role === 'tutor' || (role === 'all' && userRole === 'tutor')) {
    // Need to join through tutor_profiles
    const tutorProfile = await prisma.tutorProfile.findUnique({
      where: { user_id: userId },
      select: { tutor_profile_id: true },
    })
    if (tutorProfile) {
      where.tutor_profile_id = tutorProfile.tutor_profile_id
    } else {
      where.tutor_profile_id = -1 // No tutor profile, return empty
    }
  } else if (role === 'all' && userRole === 'both') {
    const tutorProfile = await prisma.tutorProfile.findUnique({
      where: { user_id: userId },
      select: { tutor_profile_id: true },
    })
    where.OR = [
      { student_id: userId },
      ...(tutorProfile ? [{ tutor_profile_id: tutorProfile.tutor_profile_id }] : []),
    ]
  }

  // Status filter
  if (status && status !== 'all') {
    where.status = status
  }

  // Date range filter
  if (startDate || endDate) {
    where.preferred_date = {}
    if (startDate) where.preferred_date.gte = new Date(startDate as string)
    if (endDate) where.preferred_date.lte = new Date(endDate as string)
  }

  // Fetch requests with related data
  const [requests, total] = await Promise.all([
    prisma.tutoring_requests.findMany({
      where,
      skip,
      take: Number(limit),
      orderBy: { preferred_date: 'asc' },
      include: {
        users: {
          select: {
            user_id: true,
            email: true,
            user_profiles: { select: { first_name: true, last_name: true, program: true, colleges: { select: { college_code: true, college_name: true } } } }
          }
        },
        tutor_profiles: {
          select: {
            tutor_profile_id: true,
            user_id: true,
            users: {
              select: {
                user_id: true,
                email: true,
                user_profiles: { select: { first_name: true, last_name: true, program: true, colleges: { select: { college_code: true, college_name: true } } } }
              }
            },
          },
        },
        subjects: { select: { subject_name: true } },
        reviews: { select: { review_id: true, request_id: true, rating: true, comment: true, created_at: true } },
      },
    }),
    prisma.tutoring_requests.count({ where }),
  ])

  // Transform response
  const sessionList = requests.map((request) => convertRequestToSession(request, userId))

  const duration = Date.now() - startTime
  console.log(`[Sessions] User ${userId} fetched ${sessionList.length} sessions (total: ${total}) in ${duration}ms`)

  res.json({
    data: sessionList,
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
  const userId = parseInt(req.user!.id, 10)

  const request = await prisma.tutoring_requests.findUnique({
    where: { request_id: parseInt(id, 10) },
    include: {
      users: {
        select: {
          user_id: true,
          email: true,
          user_profiles: { select: { first_name: true, last_name: true, program: true, year_level: true, colleges: { select: { college_code: true, college_name: true } } } }
        }
      },
      tutor_profiles: {
        select: {
          tutor_profile_id: true,
          user_id: true,
          users: {
            select: {
              user_id: true,
              email: true,
              user_profiles: { select: { first_name: true, last_name: true, program: true, colleges: { select: { college_code: true, college_name: true } } } }
            }
          },
        },
      },
      subjects: { select: { subject_name: true } },
      reviews: { select: { review_id: true, request_id: true, rating: true, comment: true, created_at: true } },
    },
  })

  if (!request) {
    throw ApiError.notFound('Session request not found')
  }

  // Check authorization - only student or tutor can view
  const isStudent = request.student_id === userId
  const isTutor = request.tutor_profiles?.user_id === userId
  if (!isStudent && !isTutor) {
    throw ApiError.forbidden('Not authorized to view this session request')
  }

  res.json({
    session: convertRequestToSession(request, userId),
  })
}))

/**
 * POST /api/sessions
 * Create a new session request (student books a tutor)
 */
router.post('/', authenticate, authorize('seeker', 'both'), validateBody(createSessionSchema), asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)
  const { tutorId, subject, topic, preferredDate, preferredStartTime, preferredEndTime, sessionMode, locationOrLink, details } = req.body

  // Verify tutor exists and is active
  const tutorProfileId = parseInt(tutorId, 10)
  const tutorProfile = await prisma.tutorProfile.findUnique({
    where: { tutor_profile_id: tutorProfileId },
    include: {
      users: {
        include: { user_availability: { include: { time_blocks: { select: { block_name: true } } } } }
      },
      tutor_subjects: { include: { subjects: { select: { subject_id: true, subject_name: true } } } },
    },
  })

  if (!tutorProfile || !tutorProfile.users.is_tutor || !tutorProfile.is_visible) {
    throw ApiError.notFound('Tutor not found or not available')
  }

  // Prevent self-booking: student cannot book themselves as tutor
  if (tutorProfile.user_id === userId) {
    throw ApiError.badRequest('You cannot book a session with yourself')
  }

  // Verify subject is in tutor's subjects
  const subjectRecord = await prisma.subjects.findFirst({
    where: { subject_name: { equals: subject, mode: 'insensitive' } },
  })
  if (!subjectRecord) {
    throw ApiError.badRequest('Subject not found')
  }

  const tutorSubject = tutorProfile.tutor_subjects.find((ts: any) => ts.subject_id === subjectRecord.subject_id)
  if (!tutorSubject) {
    throw ApiError.badRequest('Tutor does not teach this subject')
  }

  // Check tutor availability for the requested date and time
  const requestedDate = new Date(preferredDate)
  // toLocaleDateString returns capitalized first letter (e.g., "Fri"), matching the enum
  const dayOfWeek = requestedDate.toLocaleDateString('en-US', { weekday: 'short' })
  const hour = parseInt(preferredStartTime.split(':')[0], 10)

  let timeSlot: 'morning' | 'afternoon' | 'evening'
  if (hour >= 8 && hour < 12) timeSlot = 'morning'
  else if (hour >= 12 && hour < 17) timeSlot = 'afternoon'
  else timeSlot = 'evening'

  // user_availability is on User, accessed via tutorProfile.users
  // time_blocks.block_name is capitalized (Morning/Afternoon/Evening), so compare with first letter capitalized
  const timeBlockName = timeSlot.charAt(0).toUpperCase() + timeSlot.slice(1)
  const isAvailable = tutorProfile.users.user_availability.some(
    (avail: any) => avail.is_active &&
             avail.day_of_week === dayOfWeek &&
             avail.time_blocks.block_name === timeBlockName
  )

  if (!isAvailable) {
    throw ApiError.badRequest('Tutor is not available at the requested time')
  }

  // Check for conflicting requests (student or tutor already booked)
  // Time fields are stored as DateTime with dummy date, use same format for comparison
  const startTimeDate = new Date(`2000-01-01T${preferredStartTime}`)
  const endTimeDate = new Date(`2000-01-01T${preferredEndTime}`)
  const conflictingRequest = await prisma.tutoring_requests.findFirst({
    where: {
      OR: [
        { student_id: userId },
        { tutor_profile_id: tutorProfileId },
      ],
      status: { in: ['Pending', 'Accepted'] },
      preferred_date: new Date(preferredDate),
      AND: [
        { preferred_start_time: { lt: endTimeDate } },
        { preferred_end_time: { gt: startTimeDate } },
      ],
    },
  })

  if (conflictingRequest) {
    throw ApiError.conflict('Time slot conflicts with an existing session')
  }

  // Create tutoring request
  const request = await prisma.tutoring_requests.create({
    data: {
      student_id: userId,
      tutor_profile_id: tutorProfileId,
      subject_id: subjectRecord.subject_id,
      topic: topic || '',
      session_mode: sessionMode,
      location_or_link: locationOrLink,
      preferred_date: new Date(preferredDate),
      preferred_start_time: new Date(`2000-01-01T${preferredStartTime}`),
      preferred_end_time: new Date(`2000-01-01T${preferredEndTime}`),
      status: 'Pending',
      details,
    },
    include: {
      users: {
        select: {
          user_id: true,
          email: true,
          user_profiles: { select: { first_name: true, last_name: true, program: true, colleges: { select: { college_code: true, college_name: true } } } }
        }
      },
      tutor_profiles: {
        select: {
          tutor_profile_id: true,
          user_id: true,
          users: {
            select: {
              user_id: true,
              email: true,
              user_profiles: { select: { first_name: true, last_name: true, program: true, colleges: { select: { college_code: true, college_name: true } } } }
            }
          },
        },
      },
      subjects: { select: { subject_name: true } },
    },
  })

  // Create notification for tutor (with deduplication check)
  const studentProfile = request.users?.user_profiles
  const studentName = studentProfile ? `${studentProfile.first_name} ${studentProfile.last_name}`.trim() : 'A student'
  const topicPart = topic ? ` – ${topic}` : ''
  const title = 'New Tutoring Request'
  const body = `${studentName} requested a session for ${subject}${topicPart}`

  // Check if notification already exists for this request to this tutor
  const existingNotification = await prisma.notifications.findFirst({
    where: {
      user_id: tutorProfile.user_id,
      request_id: request.request_id,
      notification_type: 'Request',
      title,
    },
  })

  if (!existingNotification) {
    await prisma.notifications.create({
      data: {
        user_id: tutorProfile.user_id,
        notification_type: 'Request',
        title,
        body,
        request_id: request.request_id,
      },
    })
  }

  res.status(201).json({
    session: convertRequestToSession(request, userId),
    message: 'Session request sent successfully. Tutor will respond soon.',
  })
}))

/**
 * PATCH /api/sessions/:id
 * Update session request (status, details, etc.)
 * Students can cancel, tutors can accept/decline, both can update details before acceptance
 */
router.patch('/:id', authenticate, validateParams(sessionParamsSchema), validateBody(updateSessionSchema), asyncHandler(async (req, res) => {
  const { id } = req.params
  const userId = parseInt(req.user!.id, 10)
  const userRole = req.user!.role
  const data = req.body

  const request = await prisma.tutoring_requests.findUnique({
    where: { request_id: parseInt(id, 10) },
    include: {
      users: { select: { user_id: true } },
      tutor_profiles: { select: { user_id: true, tutor_profile_id: true } },
      reviews: { select: { review_id: true } },
      subjects: { select: { subject_name: true } },
    },
  })

  if (!request) {
    throw ApiError.notFound('Session request not found')
  }

  const isStudent = request.student_id === userId
  const isTutor = request.tutor_profiles?.user_id === userId

  if (!isStudent && !isTutor) {
    throw ApiError.forbidden('Not authorized to update this session request')
  }

  // Idempotency: if status is already the target status, return current state
  if (data.status && data.status === request.status) {
    return res.json({
      session: convertRequestToSession(request, userId),
      message: `Request is already ${data.status.toLowerCase()}`,
    })
  }

  // Validate status transitions
  if (data.status) {
    const validTransitions: Record<string, string[]> = {
      Pending: ['Accepted', 'Rejected', 'Cancelled'],
      Accepted: ['Completed', 'Cancelled'],
      Rejected: [],
      Cancelled: [],
      Completed: [],
    }

    const allowedNext = validTransitions[request.status] || []
    if (!allowedNext.includes(data.status)) {
      throw ApiError.badRequest(`Cannot change status from ${request.status} to ${data.status}`)
    }

    // Only tutor can accept/decline
    if (['Accepted', 'Rejected'].includes(data.status) && !isTutor) {
      throw ApiError.forbidden('Only the tutor can accept or decline requests')
    }

    // Only student can cancel pending/accepted requests
    if (data.status === 'Cancelled' && !isStudent && request.status !== 'Pending') {
      throw ApiError.forbidden('Only the student can cancel this request')
    }

    // Tutors can cancel pending requests too
    if (data.status === 'Cancelled' && isTutor && request.status === 'Pending') {
      // Allow tutor to cancel pending
    }

    // Set responded_at or completed_at timestamps
    const updateData: any = { ...data }
    if (data.status === 'Accepted' || data.status === 'Rejected') {
      updateData.responded_at = new Date()
    }
    if (data.status === 'Completed') {
      // Validate: tutor can only mark complete if current time >= session start time
      if (isTutor) {
        // Construct session start datetime from preferred_date and preferred_start_time
        // preferred_date is Date only, preferred_start_time is Time stored with dummy date
        const sessionDate = request.preferred_date.toISOString().split('T')[0] // YYYY-MM-DD
        const sessionTime = request.preferred_start_time.toTimeString().slice(0, 5) // HH:MM
        const sessionStart = new Date(`${sessionDate}T${sessionTime}Z`) // Treat as UTC
        const now = new Date()
        if (now < sessionStart) {
          throw ApiError.badRequest('Cannot mark session as completed before the scheduled start time')
        }
      }
      updateData.completed_at = new Date()
    }
    if (data.status === 'Cancelled') {
      updateData.cancelled_at = new Date()
    }

    // Helper: create notification with deduplication
    async function createNotificationIfNotExists(
      userId: number,
      type: 'Request' | 'Message' | 'Review' | 'Report' | 'System',
      title: string,
      body: string,
      requestId: number
    ) {
      const existing = await prisma.notifications.findFirst({
        where: { user_id: userId, request_id: requestId, notification_type: type, title },
      })
      if (!existing) {
        await prisma.notifications.create({
          data: { user_id: userId, notification_type: type, title, body, request_id: requestId },
        })
      }
    }

    // Build subject+topic string
    const subjectName = request.subjects?.subject_name || 'a session'
    const topicName = request.topic || ''
    const subjectWithTopic = topicName ? `${subjectName} – ${topicName}` : subjectName

    // Create notification for student
    if (data.status === 'Accepted') {
      const title = `Your session request for ${subjectWithTopic} has been accepted`
      await createNotificationIfNotExists(
        request.student_id,
        'Request',
        title,
        title,
        request.request_id
      )
    } else if (data.status === 'Rejected') {
      const title = `Your session request for ${subjectWithTopic} was declined${data.rejectionReason ? `: ${data.rejectionReason}` : ''}`
      await createNotificationIfNotExists(
        request.student_id,
        'Request',
        title,
        title,
        request.request_id
      )
    } else if (data.status === 'Cancelled') {
      const otherUserId = isStudent ? request.tutor_profiles?.user_id : request.student_id
      const cancelledBy = isStudent ? 'student' : 'tutor'
      const reason = data.rejectionReason ? ` Reason: ${data.rejectionReason}` : ''
      const title = `The session request for ${subjectWithTopic} was cancelled by the ${cancelledBy}.${reason}`
      if (otherUserId) {
        await createNotificationIfNotExists(
          otherUserId,
          'Request',
          title,
          title,
          request.request_id
        )
      }
    } else if (data.status === 'Completed') {
      // Notify student that tutor marked session as completed
      const title = `Your session for ${subjectWithTopic} has been marked as completed by the tutor. You can now leave a review.`
      await createNotificationIfNotExists(
        request.student_id,
        'Request',
        title,
        title,
        request.request_id
      )
    }

    // Create request_status_history row for status changes
    if (data.status && data.status !== request.status) {
      await prisma.request_status_history.create({
        data: {
          request_id: request.request_id,
          old_status: request.status,
          new_status: data.status,
          changed_by: userId,
        },
      })
    }

    // Update with timestamps
    const updatedRequest = await prisma.tutoring_requests.update({
      where: { request_id: parseInt(id, 10) },
      data: updateData,
      include: {
        users: {
          select: {
            user_id: true,
            email: true,
            user_profiles: { select: { first_name: true, last_name: true, program: true, colleges: { select: { college_code: true, college_name: true } } } }
          }
        },
        tutor_profiles: {
          select: {
            tutor_profile_id: true,
            user_id: true,
            users: {
              select: {
                user_id: true,
                email: true,
                user_profiles: { select: { first_name: true, last_name: true, program: true, colleges: { select: { college_code: true, college_name: true } } } }
              }
            },
          },
        },
        subjects: { select: { subject_name: true } },
        reviews: { select: { review_id: true, request_id: true, rating: true, comment: true, created_at: true } },
      },
    })

    res.json({
      session: convertRequestToSession(updatedRequest, userId),
    })
    return
  }

  // Students/tutors can update details only if request is PENDING
  const allowedDetailFields = ['topic', 'preferredDate', 'preferredStartTime', 'preferredEndTime', 'sessionMode', 'locationOrLink', 'details']
  const hasDetailChanges = Object.keys(data).some((k) => allowedDetailFields.includes(k))

  if (hasDetailChanges && request.status !== 'Pending') {
    throw ApiError.badRequest('Cannot update request details after it has been accepted or declined')
  }

  // If rescheduling, check availability and conflicts
  if (data.preferredDate || data.preferredStartTime || data.preferredEndTime) {
    const newPreferredDate = data.preferredDate ? new Date(data.preferredDate) : request.preferred_date
    const newStartTime = data.preferredStartTime || request.preferred_start_time.toTimeString().slice(0, 5)
    const newEndTime = data.preferredEndTime || request.preferred_end_time.toTimeString().slice(0, 5)

    // Check tutor availability for new time
    const tutorProfile = await prisma.tutorProfile.findUnique({
      where: { tutor_profile_id: request.tutor_profile_id },
      include: { users: { include: { user_availability: { include: { time_blocks: { select: { block_name: true } } } } } } },
    })

    if (tutorProfile) {
      const dayOfWeek = newPreferredDate.toLocaleDateString('en-US', { weekday: 'short' }).toUpperCase()
      const hour = parseInt(newStartTime.split(':')[0], 10)

      let timeSlot: 'morning' | 'afternoon' | 'evening'
      if (hour >= 8 && hour < 12) timeSlot = 'morning'
      else if (hour >= 12 && hour < 17) timeSlot = 'afternoon'
      else timeSlot = 'evening'

      const isAvailable = tutorProfile.users.user_availability.some(
        (avail: any) => avail.is_active &&
                 avail.day_of_week === dayOfWeek &&
                 avail.time_blocks.block_name.toLowerCase() === timeSlot
      )

      if (!isAvailable) {
        throw ApiError.badRequest('Tutor is not available at the requested time')
      }
    }

    // Check conflicts
    const conflictingRequest = await prisma.tutoring_requests.findFirst({
      where: {
        request_id: { not: parseInt(id, 10) },
        OR: [
          { student_id: request.student_id },
          { tutor_profile_id: request.tutor_profile_id },
        ],
        status: { in: ['Pending', 'Accepted'] },
        preferred_date: newPreferredDate,
        AND: [
          { preferred_start_time: { lt: newEndTime } },
          { preferred_end_time: { gt: newStartTime } },
        ],
      },
    })

    if (conflictingRequest) {
      throw ApiError.conflict('Time slot conflicts with another session')
    }
  }

  // Update request
  const updateData: any = { ...data }
  if (data.preferredDate) updateData.preferred_date = new Date(data.preferredDate)
  if (data.preferredStartTime) updateData.preferred_start_time = new Date(`2000-01-01T${data.preferredStartTime}`)
  if (data.preferredEndTime) updateData.preferred_end_time = new Date(`2000-01-01T${data.preferredEndTime}`)
  if (data.sessionMode) updateData.session_mode = data.sessionMode
  if (data.locationOrLink) updateData.location_or_link = data.locationOrLink
  if (data.rejectionReason) updateData.rejection_reason = data.rejectionReason

  const updatedRequest = await prisma.tutoring_requests.update({
    where: { request_id: parseInt(id, 10) },
    data: updateData,
    include: {
      users: {
        select: {
          user_id: true,
          email: true,
          user_profiles: { select: { first_name: true, last_name: true, program: true, colleges: { select: { college_code: true, college_name: true } } } }
        }
      },
      tutor_profiles: {
        select: {
          tutor_profile_id: true,
          user_id: true,
          users: {
            select: {
              user_id: true,
              email: true,
              user_profiles: { select: { first_name: true, last_name: true, program: true, colleges: { select: { college_code: true, college_name: true } } } }
            }
          },
        },
      },
      subjects: { select: { subject_name: true } },
      reviews: { select: { review_id: true, request_id: true, rating: true, comment: true, created_at: true } },
    },
  })

  res.json({
    session: convertRequestToSession(updatedRequest, userId),
  })
}))

/**
 * POST /api/sessions/:id/rate
 * Rate a completed session (student rates tutor)
 */
router.post('/:id/rate', authenticate, authorize('seeker', 'both'), validateParams(sessionParamsSchema), validateBody(rateSessionSchema), asyncHandler(async (req, res) => {
  const { id } = req.params
  const userId = parseInt(req.user!.id, 10)
  const { score, comment } = req.body

  const request = await prisma.tutoring_requests.findUnique({
    where: { request_id: parseInt(id, 10) },
    include: {
      reviews: { select: { review_id: true } },
      tutor_profiles: { select: { user_id: true } },
      subjects: { select: { subject_name: true } },
    },
  })

  if (!request) {
    throw ApiError.notFound('Session request not found')
  }

  // Only student can rate
  if (request.student_id !== userId) {
    throw ApiError.forbidden('Only the student can rate this session')
  }

  // Request must be completed
  if (request.status !== 'Completed') {
    throw ApiError.badRequest('Can only rate completed sessions')
  }

  // Check if already rated (idempotency)
  if (request.reviews) {
    throw ApiError.conflict('Session already rated')
  }

  // Create review and notification in a transaction
  const result = await prisma.$transaction(async (tx) => {
    // Create review
    const review = await tx.reviews.create({
      data: {
        request_id: request.request_id,
        student_id: userId,
        tutor_profile_id: request.tutor_profile_id,
        rating: score,
        comment,
      },
      select: {
        review_id: true,
        request_id: true,
        rating: true,
        comment: true,
        created_at: true,
      },
    })

    // Get tutor user_id from tutor_profile
    const tutorUserId = request.tutor_profiles?.user_id

    // Create notification for tutor (with deduplication check)
    const subjectName = request.subjects?.subject_name || 'your session'
    const topicName = request.topic || ''
    const subjectWithTopic = topicName ? `${subjectName} – ${topicName}` : subjectName

    if (tutorUserId) {
      const existingReviewNotification = await tx.notifications.findFirst({
        where: {
          user_id: tutorUserId,
          request_id: request.request_id,
          notification_type: 'Review',
          title: 'New Review Received',
        },
      })

      if (!existingReviewNotification) {
        await tx.notifications.create({
          data: {
            user_id: tutorUserId,
            notification_type: 'Review',
            title: 'New Review Received',
            body: `You received a ${score}-star review for ${subjectWithTopic}`,
            request_id: request.request_id,
          },
        })
      }
    }

    return review
  })

  res.status(201).json({
    rating: {
      id: String(result.review_id),
      sessionId: String(result.request_id),
      score: result.rating,
      comment: result.comment,
      createdAt: result.created_at,
    },
    message: 'Rating submitted successfully',
  })
}))

/**
 * POST /api/sessions/:id/cancel
 * Cancel a session request (student or tutor, for Pending or Accepted)
 * Idempotent: returns current state if already cancelled
 * Creates notification for the OTHER participant
 */
const cancelSessionSchema = z.object({
  reason: z.string().min(1, 'Cancellation reason is required').max(300, 'Reason must be 300 characters or less'),
})

router.post('/:id/cancel', authenticate, authorize('seeker', 'tutor', 'both'), validateParams(sessionParamsSchema), validateBody(cancelSessionSchema), asyncHandler(async (req, res) => {
  const { id } = req.params
  const userId = parseInt(req.user!.id, 10)
  const userRole = req.user!.role
  const { reason } = req.body

  const request = await prisma.tutoring_requests.findUnique({
    where: { request_id: parseInt(id, 10) },
    include: {
      users: { select: { user_id: true, email: true, user_profiles: { select: { first_name: true, last_name: true } } } },
      tutor_profiles: { select: { user_id: true, tutor_profile_id: true, users: { select: { user_id: true, email: true, user_profiles: { select: { first_name: true, last_name: true } } } } } },
      subjects: { select: { subject_name: true } },
    },
  })

  if (!request) {
    throw ApiError.notFound('Session request not found')
  }

  // Verify user is a participant of THIS session
  const isStudent = request.student_id === userId
  const tutorUserId = request.tutor_profiles?.user_id
  const isTutor = tutorUserId === userId

  if (!isStudent && !isTutor) {
    throw ApiError.forbidden('Not authorized to cancel this session')
  }

  // Idempotency: if already cancelled, return current state
  if (request.status === 'Cancelled') {
    return res.json({
      session: convertRequestToSession(request, userId),
      message: 'Session is already cancelled',
    })
  }

  // Validate status: only Pending or Accepted can be cancelled
  if (!['Pending', 'Accepted'].includes(request.status)) {
    throw ApiError.badRequest(`Cannot cancel a ${request.status.toLowerCase()} session`)
  }

  // For Accepted sessions, check if start time has passed
  if (request.status === 'Accepted') {
    const sessionDate = request.preferred_date.toISOString().split('T')[0] // YYYY-MM-DD
    const sessionTime = request.preferred_start_time.toTimeString().slice(0, 5) // HH:MM
    const sessionStart = new Date(`${sessionDate}T${sessionTime}Z`) // Treat as UTC
    const now = new Date()
    if (now >= sessionStart) {
      throw ApiError.badRequest('This session has already started. Ask your tutor to mark it as done.')
    }
  }

  // Validate reason: strip HTML, trim, check length
  const sanitizedReason = reason.trim().replace(/<[^>]*>/g, '')
  if (sanitizedReason.length < 1 || sanitizedReason.length > 300) {
    throw ApiError.badRequest('Reason must be 1-300 characters after trimming')
  }

  // Determine the other participant for notification
  const otherUserId = isStudent ? tutorUserId : request.student_id
  const cancellerName = isStudent
    ? (request.users?.user_profiles ? `${request.users.user_profiles.first_name} ${request.users.user_profiles.last_name}`.trim() : 'A student')
    : (request.tutor_profiles?.users?.user_profiles ? `${request.tutor_profiles.users.user_profiles.first_name} ${request.tutor_profiles.users.user_profiles.last_name}`.trim() : 'The tutor')
  const cancellerRole = isStudent ? 'student' : 'tutor'

  const subjectName = request.subjects?.subject_name || 'a session'
  const topicName = request.topic || ''
  const subjectWithTopic = topicName ? `${subjectName} – ${topicName}` : subjectName

  // Use transaction for atomicity
  const result = await prisma.$transaction(async (tx) => {
    // Update request status
    const updatedRequest = await tx.tutoring_requests.update({
      where: { request_id: parseInt(id, 10) },
      data: {
        status: 'Cancelled',
        cancelled_at: new Date(),
        cancelled_by: userId, // Set from authenticated user, never from client
        cancellation_reason: sanitizedReason,
        rejection_reason: sanitizedReason, // Also store in rejection_reason for backward compatibility
      },
      include: {
        users: { select: { user_id: true, email: true, user_profiles: { select: { first_name: true, last_name: true } } } },
        tutor_profiles: { select: { user_id: true, tutor_profile_id: true, users: { select: { user_id: true, email: true, user_profiles: { select: { first_name: true, last_name: true } } } } } },
        subjects: { select: { subject_name: true } },
      },
    })

    // Create request_status_history row
    await tx.request_status_history.create({
      data: {
        request_id: request.request_id,
        old_status: request.status,
        new_status: 'Cancelled',
        changed_by: userId,
        reason: sanitizedReason,
      },
    })

    // Create notification for the OTHER participant (with deduplication check)
    if (otherUserId) {
      const notificationTitle = 'Session Cancelled'
      const notificationBody = `${cancellerName} cancelled the session for ${subjectWithTopic}. Reason: ${sanitizedReason}`

      const existingNotification = await tx.notifications.findFirst({
        where: {
          user_id: otherUserId,
          request_id: request.request_id,
          notification_type: 'Request',
          title: notificationTitle,
        },
      })

      if (!existingNotification) {
        await tx.notifications.create({
          data: {
            user_id: otherUserId,
            notification_type: 'Request',
            title: notificationTitle,
            body: notificationBody,
            request_id: request.request_id,
          },
        })
      }
    }

    return updatedRequest
  })

  res.json({
    session: convertRequestToSession(result, userId),
    message: request.status === 'Pending' ? 'Request withdrawn successfully' : 'Session cancelled successfully',
  })
}))

/**
 * DELETE /api/sessions/:id
 * Cancel/delete a session request (only if PENDING)
 */
router.delete('/:id', authenticate, validateParams(sessionParamsSchema), asyncHandler(async (req, res) => {
  const { id } = req.params
  const userId = parseInt(req.user!.id, 10)

  const request = await prisma.tutoring_requests.findUnique({
    where: { request_id: parseInt(id, 10) },
  })

  if (!request) {
    throw ApiError.notFound('Session request not found')
  }

  // Only student or tutor can cancel
  if (request.student_id !== userId && request.tutor_profile_id !== userId) {
    // Check if user is tutor via tutor_profile
    const tutorProfile = await prisma.tutorProfile.findUnique({
      where: { user_id: userId },
      select: { tutor_profile_id: true },
    })
    if (!tutorProfile || request.tutor_profile_id !== tutorProfile.tutor_profile_id) {
      throw ApiError.forbidden('Not authorized to cancel this request')
    }
  }

  // Can only cancel PENDING requests
  if (request.status !== 'Pending') {
    throw ApiError.badRequest('Can only cancel pending requests')
  }

  await prisma.tutoring_requests.delete({ where: { request_id: parseInt(id, 10) } })

  res.json({ message: 'Session request cancelled successfully' })
}))

export { router as sessionRoutes }