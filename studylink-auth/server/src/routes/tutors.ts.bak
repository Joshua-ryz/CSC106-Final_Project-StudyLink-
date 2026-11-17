/**
 * Tutor Routes
 * Tutor discovery, profiles, and search
 */

import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../middleware/errorHandler'
import { validateQuery } from '../middleware/validation'
import { authenticate, optionalAuth, authorize } from '../middleware/auth'
import { ApiError } from '../middleware/errorHandler'
import prisma from '../config/database'

const router = Router()

// Validation schemas
const tutorQuerySchema = z.object({
  subject: z.string().optional(),
  expertise: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  minRating: z.coerce.number().min(0).max(5).optional(),
  maxRate: z.coerce.number().min(0).optional(),
  availability: z.string().optional(), // morning, afternoon, evening
  search: z.string().optional(),
  sortBy: z.enum(['rating', 'rate', 'reviews', 'name']).optional().default('rating'),
  sortOrder: z.enum(['asc', 'desc']).optional().default('desc'),
  page: z.coerce.number().min(1).optional().default(1),
  limit: z.coerce.number().min(1).max(50).optional().default(12),
})

/**
 * GET /api/tutors
 * Search and filter tutors
 * Public endpoint with optional auth for personalized results
 */
router.get('/', optionalAuth, validateQuery(tutorQuerySchema), asyncHandler(async (req, res) => {
  const {
    subject,
    expertise,
    minRating,
    maxRate,
    availability,
    search,
    sortBy,
    sortOrder,
    page,
    limit,
  } = req.query

  const skip = (Number(page) - 1) * Number(limit)

  // Build where clause for tutor profiles
  const where: any = {
    isActive: true,
    user: {
      role: { in: ['tutor', 'both'] },
    },
  }

  // Subject filter
  if (subject) {
    where.subjects = { has: subject }
  }

  // Expertise filter
  if (expertise) {
    where.expertise = expertise
  }

  // Rating filter
  if (minRating) {
    where.rating = { gte: Number(minRating) }
  }

  // Hourly rate filter
  if (maxRate) {
    where.hourlyRate = { lte: Number(maxRate) }
  }

  // Availability filter
  if (availability) {
    where.availability = {
      path: [availability],
      equals: true,
    }
  }

  // Search filter (name, subjects, bio)
  if (search) {
    where.OR = [
      { user: { fullName: { contains: search, mode: 'insensitive' } } },
      { subjects: { has: search } },
      { about: { contains: search, mode: 'insensitive' } },
      { bio: { contains: search, mode: 'insensitive' } },
    ]
  }

  // Build orderBy
  const orderBy: any = {}
  switch (sortBy) {
    case 'rating':
      orderBy.rating = sortOrder
      break
    case 'rate':
      orderBy.hourlyRate = sortOrder
      break
    case 'reviews':
      orderBy.totalReviews = sortOrder
      break
    case 'name':
      orderBy.user = { fullName: sortOrder }
      break
    default:
      orderBy.rating = 'desc'
  }

  // Fetch tutors with user info
  const [tutors, total] = await Promise.all([
    prisma.tutorProfile.findMany({
      where,
      skip,
      take: Number(limit),
      orderBy,
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            email: true,
            course: true,
            role: true,
            createdAt: true,
          },
        },
      },
    }),
    prisma.tutorProfile.count({ where }),
  ])

  // Transform response
  const tutorList = tutors.map((tutor) => ({
    id: tutor.id,
    userId: tutor.userId,
    name: tutor.user.fullName,
    email: tutor.user.email,
    course: tutor.user.course,
    role: tutor.user.role,
    subjects: tutor.subjects,
    expertise: tutor.expertise,
    expertiseLevels: tutor.expertiseLevels,
    availability: tutor.availability,
    about: tutor.about,
    bio: tutor.bio,
    hourlyRate: tutor.hourlyRate ? Number(tutor.hourlyRate) : null,
    rating: tutor.rating,
    reviewCount: tutor.totalReviews,
    isActive: tutor.isActive,
    createdAt: tutor.createdAt,
  }))

  res.json({
    tutors: tutorList,
    pagination: {
      page: Number(page),
      limit: Number(limit),
      total,
      totalPages: Math.ceil(total / Number(limit)),
    },
  })
}))

/**
 * GET /api/tutors/:id
 * Get single tutor profile with full details
 */
router.get('/:id', optionalAuth, asyncHandler(async (req, res) => {
  const { id } = req.params

  const tutor = await prisma.tutorProfile.findUnique({
    where: { id },
    include: {
      user: {
        select: {
          id: true,
          fullName: true,
          email: true,
          course: true,
          role: true,
          createdAt: true,
          yearLevel: true,
          subjectsNeedHelp: true,
          goal: true,
        },
      },
    },
  })

  if (!tutor || !tutor.isActive) {
    throw ApiError.notFound('Tutor not found')
  }

  // Calculate rating distribution
  const ratingDistribution = await prisma.rating.groupBy({
    by: ['score'],
    where: { tutorId: tutor.userId },
    _count: { score: true },
  })

  const distribution = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
  ratingDistribution.forEach((r) => {
    distribution[r.score as keyof typeof distribution] = r._count.score
  })

  // Get recent reviews
  const recentReviews = await prisma.rating.findMany({
    where: { tutorId: tutor.userId },
    take: 10,
    orderBy: { createdAt: 'desc' },
    include: {
      student: {
        select: { fullName: true },
      },
    },
  })

  res.json({
    tutor: {
      id: tutor.id,
      userId: tutor.userId,
      name: tutor.user.fullName,
      email: tutor.user.email,
      course: tutor.user.course,
      role: tutor.user.role,
      yearLevel: tutor.user.yearLevel,
      subjectsNeedHelp: tutor.user.subjectsNeedHelp,
      goal: tutor.user.goal,
      subjects: tutor.subjects,
      expertise: tutor.expertise,
      expertiseLevels: tutor.expertiseLevels,
      availability: tutor.availability,
      about: tutor.about,
      bio: tutor.bio,
      hourlyRate: tutor.hourlyRate ? Number(tutor.hourlyRate) : null,
      rating: tutor.rating,
      reviewCount: tutor.totalReviews,
      ratingDistribution: distribution,
      recentReviews: recentReviews.map((r) => ({
        id: r.id,
        score: r.score,
        comment: r.comment,
        studentName: r.student.fullName,
        createdAt: r.createdAt,
      })),
      isActive: tutor.isActive,
      createdAt: tutor.createdAt,
    },
  })
}))

/**
 * GET /api/tutors/subjects/list
 * Get all unique subjects offered by tutors
 */
router.get('/subjects/list', asyncHandler(async (_req, res) => {
  const tutors = await prisma.tutorProfile.findMany({
    where: { isActive: true },
    select: { subjects: true },
  })

  const allSubjects = tutors.flatMap((t) => t.subjects)
  const uniqueSubjects = [...new Set(allSubjects)].sort()

  res.json({ subjects: uniqueSubjects })
}))

/**
 * GET /api/tutors/availability/slots
 * Get available time slots for a tutor (for booking)
 */
router.get('/:id/availability/slots', optionalAuth, asyncHandler(async (req, res) => {
  const { id } = req.params
  const { date } = req.query

  const tutor = await prisma.tutorProfile.findUnique({
    where: { id },
    select: { availability: true, isActive: true, userId: true },
  })

  if (!tutor || !tutor.isActive) {
    throw ApiError.notFound('Tutor not found')
  }

  // Get existing sessions for the date to show booked slots
  let bookedSlots: string[] = []
  if (date) {
    const startOfDay = new Date(date as string)
    startOfDay.setHours(0, 0, 0, 0)
    const endOfDay = new Date(date as string)
    endOfDay.setHours(23, 59, 59, 999)

    const sessions = await prisma.session.findMany({
      where: {
        tutorId: tutor.userId,
        scheduledAt: { gte: startOfDay, lte: endOfDay },
        status: { in: ['PENDING', 'ACCEPTED'] },
      },
      select: { scheduledAt: true, duration: true },
    })

    bookedSlots = sessions.map((s) => {
      const time = s.scheduledAt.toTimeString().slice(0, 5)
      return time
    })
  }

  res.json({
    availability: tutor.availability,
    bookedSlots,
  })
}))

export { router as tutorRoutes }