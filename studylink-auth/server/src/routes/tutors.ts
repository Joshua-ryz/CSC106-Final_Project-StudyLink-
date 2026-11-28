/**
 * Tutor Routes (using Prisma ORM with tutor_profiles and relations)
 * Tutor discovery: search, filter, view profiles
 */

import { Router } from 'express'
import { z } from 'zod'
import { Prisma } from '@prisma/client'
import { asyncHandler } from '../middleware/errorHandler'
import { validateQuery, validateParams } from '../middleware/validation'
import { authenticate, optionalAuth } from '../middleware/auth'
import { ApiError } from '../middleware/errorHandler'
import prisma from '../config/database'

const router = Router()

// Validation schemas
const tutorQuerySchema = z.object({
  subject: z.string().optional(),
  college: z.string().optional(),
  yearLevel: z.string().optional(),
  minRating: z.coerce.number().min(1).max(5).optional(),
  maxRate: z.coerce.number().min(0).optional(),
  sessionMode: z.enum(['Online', 'In_person', 'Both']).optional(),
  search: z.string().max(100).optional(),
  // Accept comma-separated expertise levels (e.g., "beginner,intermediate")
  expertise: z.string().optional(),
  sortBy: z.enum(['rating', 'reviews', 'newest', 'price_low', 'price_high']).optional().default('rating'),
  page: z.coerce.number().min(1).optional().default(1),
  limit: z.coerce.number().min(1).max(50).optional().default(20),
})

const tutorParamsSchema = z.object({
  id: z.string().regex(/^\d+$/, 'Invalid tutor ID'),
})

const dayOfWeekOrder = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
const dayOfWeekMap: Record<string, string> = {
  mon: 'monday', tue: 'tuesday', wed: 'wednesday', thu: 'thursday',
  fri: 'friday', sat: 'saturday', sun: 'sunday',
  MON: 'monday', TUE: 'tuesday', WED: 'wednesday', THU: 'thursday',
  FRI: 'friday', SAT: 'saturday', SUN: 'sunday',
}

/**
 * Convert tutor data to frontend format
 */
function convertTutorToFrontend(tutor: any, availability: any[], ratingSummary?: any, sessionsCount?: number, profilePicture?: string | null) {
  // Parse subjects from tutor_subjects with per-subject expertise
  const subjectsData = tutor.tutor_subjects
    ? tutor.tutor_subjects.map((ts: any) => ({
        subject: ts.subjects.subject_name,
        teachesBeginner: ts.teaches_beginner,
        teachesIntermediate: ts.teaches_intermediate,
        teachesAdvanced: ts.teaches_advanced,
        expertiseNotes: ts.expertise_notes,
      })).filter((s: any) => s.subject)
    : []

  const subjects = subjectsData.map((s: any) => s.subject)

  // Build per-subject expertise levels object for frontend
  // Format: { "Subject Name": "beginner" | "intermediate" | "advanced" }
  // For display, we'll use the highest level the tutor teaches for that subject
  const expertiseLevels: Record<string, 'beginner' | 'intermediate' | 'advanced'> = {}
  subjectsData.forEach((s: any) => {
    if (s.teachesAdvanced) expertiseLevels[s.subject] = 'advanced'
    else if (s.teachesIntermediate) expertiseLevels[s.subject] = 'intermediate'
    else if (s.teachesBeginner) expertiseLevels[s.subject] = 'beginner'
  })

  // Determine overall expertise for backward compatibility (highest across all subjects)
  let overallExpertise: 'beginner' | 'intermediate' | 'advanced' = 'intermediate'
  if (subjectsData.some((s: any) => s.teachesAdvanced)) overallExpertise = 'advanced'
  else if (subjectsData.some((s: any) => s.teachesIntermediate)) overallExpertise = 'intermediate'
  else if (subjectsData.some((s: any) => s.teachesBeginner)) overallExpertise = 'beginner'

  // Session modes - placeholder since not in schema
  const sessionModes = ['Online', 'In_person']

  // Format availability - frontend expects lowercase full day names (monday, tuesday, etc.)
  const formattedAvailability: Record<string, { morning: boolean; afternoon: boolean; evening: boolean }> = {
    monday: { morning: false, afternoon: false, evening: false },
    tuesday: { morning: false, afternoon: false, evening: false },
    wednesday: { morning: false, afternoon: false, evening: false },
    thursday: { morning: false, afternoon: false, evening: false },
    friday: { morning: false, afternoon: false, evening: false },
    saturday: { morning: false, afternoon: false, evening: false },
    sunday: { morning: false, afternoon: false, evening: false },
  }

  for (const avail of availability) {
    const dayAbbr = avail.day_of_week?.toLowerCase()
    const day = dayOfWeekMap[dayAbbr || '']
    const block = avail.time_blocks?.block_name?.toLowerCase()
    if (day && formattedAvailability[day] && (block === 'morning' || block === 'afternoon' || block === 'evening')) {
      formattedAvailability[day][block as keyof typeof formattedAvailability.monday] = true
    }
  }

  // Get college info
  let college = ''
  if (tutor.users.user_profiles?.colleges) {
    college = `${tutor.users.user_profiles.colleges.college_code} - ${tutor.users.user_profiles.colleges.college_name}`
  } else if (tutor.users.user_profiles?.college_id) {
    college = `College ID: ${tutor.users.user_profiles.college_id}`
  }

  return {
    id: String(tutor.tutor_profile_id),
    userId: String(tutor.user_id),
    name: `${tutor.users.user_profiles?.first_name || ''} ${tutor.users.user_profiles?.last_name || ''}`.trim(),
    email: tutor.users.email,
    course: tutor.users.user_profiles?.program || '',
    role: 'tutor' as 'tutor' | 'both',
    subjects,
    expertise: overallExpertise,
    expertiseLevels,
    availability: formattedAvailability,
    about: tutor.description,
    bio: tutor.description,
    hourlyRate: 0, // Not in current schema, placeholder
    rating: ratingSummary ? parseFloat(ratingSummary.average_rating) : 0,
    reviewCount: ratingSummary ? parseInt(ratingSummary.total_reviews) : 0,
    isActive: tutor.is_visible,
    createdAt: tutor.created_at,
    sessionsCount: sessionsCount ?? 0,
    profilePicture: profilePicture ?? tutor.users.user_profiles?.profile_picture ?? null,
  }
}

/**
 * GET /api/tutors
 * Search and filter tutors
 * Public endpoint (no auth required) - but can accept auth for personalized results
 * Response shape: { data: Tutor[], pagination: { page, limit, total, totalPages } }
 */
router.get('/', optionalAuth, validateQuery(tutorQuerySchema), asyncHandler(async (req, res) => {
  const {
    subject,
    college,
    yearLevel,
    minRating,
    maxRate,
    sessionMode,
    search,
    expertise,
    sortBy,
    page,
    limit,
  } = req.query

  const skip = (Number(page) - 1) * Number(limit)

  // Build where clause for tutor_profiles
  const where: any = {
    is_visible: true,
    users: {
      is_tutor: true,
      account_status: 'Active',
    },
  }

  // Exclude logged-in user from results
  if (req.user) {
    const currentUserId = parseInt(req.user.id, 10)
    where.users = {
      ...where.users,
      user_id: { not: currentUserId },
    }
  }

  // Add subject filter
  if (subject) {
    where.tutor_subjects = {
      some: {
        subjects: {
          subject_name: { contains: subject, mode: 'insensitive' },
          is_active: true,
        },
      },
    }
  }

  // Add expertise filter (filter by per-subject expertise levels)
  // Accept comma-separated values (e.g., "beginner,intermediate") for multi-level filtering
  // Uses OR logic: tutor teaches ANY of the selected levels
  if (expertise) {
    // Handle both string and array from query params (Express can parse repeated params as arrays)
    const expertiseStr = Array.isArray(expertise) ? String(expertise[0]) : String(expertise)
    const expertiseLevels = expertiseStr.split(',').map((e: string) => e.trim()).filter(Boolean) as ('beginner' | 'intermediate' | 'advanced')[]
    if (expertiseLevels.length > 0) {
      const expertiseConditions = expertiseLevels.map(level => ({
        [ `teaches_${level}` ]: true,
        subjects: { is_active: true },
      }))
      if (where.tutor_subjects) {
        // Combine with existing subject filter using OR
        where.tutor_subjects = {
          some: {
            OR: expertiseConditions,
          },
        }
      } else {
        where.tutor_subjects = {
          some: {
            OR: expertiseConditions,
          },
        }
      }
    }
  }

  // Add college filter
  if (college) {
    where.users = {
      ...where.users,
      user_profiles: {
        colleges: {
          college_code: college,
        },
      },
    }
  }

  // Add year level filter
  if (yearLevel) {
    where.users = {
      ...where.users,
      user_profiles: {
        year_level: parseInt(yearLevel as string, 10),
      },
    }
  }

  // Add session mode filter - skip since not in schema
  // if (sessionMode && sessionMode !== 'Both') {
  //   where.session_modes = { contains: sessionMode }
  // }

  // Add search filter (name, program, bio)
  if (search) {
    where.OR = [
      { users: { user_profiles: { first_name: { contains: search, mode: 'insensitive' } } } },
      { users: { user_profiles: { last_name: { contains: search, mode: 'insensitive' } } } },
      { users: { user_profiles: { program: { contains: search, mode: 'insensitive' } } } },
      { description: { contains: search, mode: 'insensitive' } },
    ]
  }

  // Build orderBy - map frontend sortBy to backend fields
  // Frontend expects: 'rating' | 'rate' | 'reviews' | 'name'
  let orderBy: any = { created_at: 'desc' }
  switch (sortBy) {
    case 'rating':
      // Sort by average rating (from view) - we'll handle this after fetching
      orderBy = { created_at: 'desc' } // placeholder, will re-sort after
      break
    case 'rate':
      // Sort by hourly rate - not in schema yet, use created_at
      orderBy = { created_at: 'desc' }
      break
    case 'reviews':
      // Sort by review count
      orderBy = { created_at: 'desc' }
      break
    case 'name':
      // Sort by name
      orderBy = { users: { user_profiles: { first_name: 'asc' } } }
      break
    default:
      orderBy = { created_at: 'desc' }
      break
  }

  // Get total count
  const total = await prisma.tutorProfile.count({ where })

  // Get paginated tutors with relations
  const tutors = await prisma.tutorProfile.findMany({
    where,
    skip,
    take: Number(limit),
    orderBy,
    include: {
      users: {
        select: {
          user_id: true,
          email: true,
          user_profiles: {
            select: {
              first_name: true,
              last_name: true,
              program: true,
              year_level: true,
              college_id: true,
              profile_picture: true,
              colleges: { select: { college_code: true, college_name: true } },
            },
          },
        },
      },
      tutor_subjects: {
        include: { subjects: { select: { subject_id: true, subject_name: true, is_custom: true } } },
      },
    },
  })

  // Get tutor IDs for availability lookup
  const tutorIds = tutors.map(t => t.users.user_id)

  // Get availability for all tutors
  const availabilities = await prisma.user_availability.findMany({
    where: { user_id: { in: tutorIds }, is_active: true },
    include: { time_blocks: { select: { block_name: true } } },
    orderBy: [{ day_of_week: 'asc' }, { time_blocks: { block_name: 'asc' } }],
  })

  // Group availability by user_id
  const availabilityMap: Record<number, any[]> = {}
  for (const avail of availabilities) {
    if (!availabilityMap[avail.user_id]) availabilityMap[avail.user_id] = []
    availabilityMap[avail.user_id].push(avail)
  }

  // Get rating summaries for these tutors
  const tutorProfileIds = tutors.map(t => t.tutor_profile_id)
  let ratingSummaries: any[] = []
  if (tutorProfileIds.length > 0) {
    ratingSummaries = await prisma.$queryRaw(
      Prisma.sql`SELECT * FROM tutor_rating_summary WHERE tutor_profile_id IN (${Prisma.join(tutorProfileIds)})`
    ) as any[]
  }

  const ratingMap: Record<number, any> = {}
  for (const rs of ratingSummaries) {
    ratingMap[Number(rs.tutor_profile_id)] = rs
  }

  // Get completed session counts for these tutors
  const sessionsCountResult = await prisma.tutoring_requests.groupBy({
    by: ['tutor_profile_id'],
    where: {
      tutor_profile_id: { in: tutorProfileIds },
      status: 'Completed',
    },
    _count: { tutor_profile_id: true },
  })

  const sessionsCountMap: Record<number, number> = {}
  for (const sc of sessionsCountResult) {
    sessionsCountMap[sc.tutor_profile_id] = sc._count.tutor_profile_id
  }

  // Transform response
  let tutorList = tutors.map(tutor => convertTutorToFrontend(
    tutor,
    availabilityMap[tutor.users.user_id] || [],
    ratingMap[tutor.tutor_profile_id],
    sessionsCountMap[tutor.tutor_profile_id] || 0,
    tutor.users.user_profiles?.profile_picture ?? null
  ))

  // Post-process sorting for fields that need rating data
  if (sortBy === 'rating') {
    tutorList.sort((a, b) => b.rating - a.rating)
  } else if (sortBy === 'reviews') {
    tutorList.sort((a, b) => b.reviewCount - a.reviewCount)
  } else if (sortBy === 'rate') {
    tutorList.sort((a, b) => (a.hourlyRate || 0) - (b.hourlyRate || 0))
  }

  res.json({
    data: tutorList,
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
 * Get detailed tutor profile
 */
router.get('/:id', validateParams(tutorParamsSchema), asyncHandler(async (req, res) => {
  const { id } = req.params
  const tutorProfileId = parseInt(id, 10)

  // Get tutor with all relations
  const tutor = await prisma.tutorProfile.findUnique({
    where: { tutor_profile_id: tutorProfileId },
    include: {
      users: {
        select: {
          user_id: true,
          email: true,
          created_at: true,
          user_profiles: {
            select: {
              first_name: true,
              last_name: true,
              program: true,
              year_level: true,
              bio: true,
              learning_goal: true,
              college_id: true,
              profile_picture: true,
              colleges: { select: { college_code: true, college_name: true } },
            },
          },
        },
      },
      tutor_subjects: {
        include: { subjects: { select: { subject_id: true, subject_name: true, is_custom: true } } },
        orderBy: { subjects: { subject_name: 'asc' } },
      },
    },
  })

  if (!tutor || !tutor.is_visible) {
    throw ApiError.notFound('Tutor not found')
  }

  // Get availability with time blocks
  const availability = await prisma.user_availability.findMany({
    where: { user_id: tutor.user_id, is_active: true },
    include: { time_blocks: { select: { block_name: true, start_time: true, end_time: true } } },
    orderBy: [{ day_of_week: 'asc' }, { time_blocks: { block_name: 'asc' } }],
  })

  // Get recent reviews with student profiles
  const reviews = await prisma.reviews.findMany({
    where: { tutor_profile_id: tutorProfileId, is_hidden: false },
    include: {
      users: {
        select: {
          user_id: true,
          user_profiles: { select: { first_name: true, last_name: true } },
        },
      },
    },
    orderBy: { created_at: 'desc' },
    take: 10,
  })

  // Get rating summary from view
  const ratingSummaryResult = await prisma.$queryRaw(
    Prisma.sql`SELECT * FROM tutor_rating_summary WHERE tutor_profile_id = ${tutorProfileId}`
  ) as any[]
  const ratingSummary = ratingSummaryResult[0] || null

  // Get completed sessions count
  const sessionsCount = await prisma.tutoring_requests.count({
    where: { tutor_profile_id: tutorProfileId, status: 'Completed' },
  })

  // Format response
  const sessionModes = ['Online', 'In_person'] // Placeholder since not in schema

  const formattedAvailability: Record<string, { morning: boolean; afternoon: boolean; evening: boolean }> = {}
  dayOfWeekOrder.forEach(day => {
    formattedAvailability[day] = { morning: false, afternoon: false, evening: false }
  })

  for (const avail of availability) {
    const dayAbbr = avail.day_of_week?.toLowerCase()
    const day = dayOfWeekMap[dayAbbr || '']
    const block = avail.time_blocks?.block_name?.toLowerCase()
    if (day && formattedAvailability[day] && (block === 'morning' || block === 'afternoon' || block === 'evening')) {
      formattedAvailability[day][block as keyof typeof formattedAvailability.monday] = true
    }
  }

  // College info
  let college = ''
  if (tutor.users.user_profiles?.colleges) {
    college = `${tutor.users.user_profiles.colleges.college_code} - ${tutor.users.user_profiles.colleges.college_name}`
  }

  // Build per-subject expertise data
  const subjectsData = tutor.tutor_subjects.map((ts: any) => ({
    subject: ts.subjects.subject_name,
    teachesBeginner: ts.teaches_beginner,
    teachesIntermediate: ts.teaches_intermediate,
    teachesAdvanced: ts.teaches_advanced,
    expertiseNotes: ts.expertise_notes,
  })).filter((s: any) => s.subject)

  const subjects = subjectsData.map((s: any) => s.subject)

  const expertiseLevels: Record<string, 'beginner' | 'intermediate' | 'advanced'> = {}
  subjectsData.forEach((s: any) => {
    if (s.teachesAdvanced) expertiseLevels[s.subject] = 'advanced'
    else if (s.teachesIntermediate) expertiseLevels[s.subject] = 'intermediate'
    else if (s.teachesBeginner) expertiseLevels[s.subject] = 'beginner'
  })

  let overallExpertise: 'beginner' | 'intermediate' | 'advanced' = 'intermediate'
  if (subjectsData.some((s: any) => s.teachesAdvanced)) overallExpertise = 'advanced'
  else if (subjectsData.some((s: any) => s.teachesIntermediate)) overallExpertise = 'intermediate'
  else if (subjectsData.some((s: any) => s.teachesBeginner)) overallExpertise = 'beginner'

  res.json({
    tutor: {
      // Base Tutor fields
      id: String(tutor.tutor_profile_id),
      userId: String(tutor.user_id),
      name: `${tutor.users.user_profiles?.first_name || ''} ${tutor.users.user_profiles?.last_name || ''}`.trim(),
      email: tutor.users.email,
      course: tutor.users.user_profiles?.program || '',
      role: 'tutor' as 'tutor' | 'both',
      subjects,
      expertise: overallExpertise,
      expertiseLevels,
      availability: formattedAvailability,
      about: tutor.description,
      bio: tutor.description,
      hourlyRate: 0,
      rating: ratingSummary ? parseFloat(ratingSummary.average_rating) : 0,
      reviewCount: ratingSummary ? parseInt(ratingSummary.total_reviews) : 0,
      isActive: tutor.is_visible,
      createdAt: tutor.created_at,
      sessionsCount,
      profilePicture: tutor.users.user_profiles?.profile_picture ?? null,
      // TutorDetail additional fields
      user: {
        id: String(tutor.user_id),
        fullName: `${tutor.users.user_profiles?.first_name || ''} ${tutor.users.user_profiles?.last_name || ''}`.trim(),
        email: tutor.users.email,
        course: tutor.users.user_profiles?.program || '',
        role: 'tutor',
        createdAt: tutor.users.created_at,
        yearLevel: tutor.users.user_profiles?.year_level?.toString() || null,
        subjectsNeedHelp: null,
        goal: tutor.users.user_profiles?.learning_goal || null,
      },
      ratingDistribution: {},
      recentReviews: reviews.map(r => ({
        id: String(r.review_id),
        score: r.rating,
        comment: r.comment,
        studentName: r.users?.user_profiles
          ? `${r.users.user_profiles.first_name} ${r.users.user_profiles.last_name}`.trim()
          : 'Anonymous',
        createdAt: r.created_at,
      })),
    },
  })
}))

/**
 * GET /api/tutors/subjects/list
 * Get all unique subjects offered by active tutors
 * Expected response shape: { subjects: string[] }
 */
router.get('/subjects/list', asyncHandler(async (_req, res) => {
  const subjectResult = await prisma.subjects.findMany({
    where: {
      is_active: true,
      tutor_subjects: {
        some: {
          tutor_profiles: { is_visible: true, users: { is_tutor: true, account_status: 'Active' } },
        },
      },
    },
    select: { subject_name: true },
    orderBy: { subject_name: 'asc' },
  })

  res.json({ subjects: subjectResult.map(r => r.subject_name) })
}))

/**
 * GET /api/tutors/filters/options
 * Get filter options (subjects, colleges, year levels, session modes)
 */
router.get('/filters/options', asyncHandler(async (_req, res) => {
  // Get all subjects from tutor_subjects (only active tutors)
  const subjectResult = await prisma.subjects.findMany({
    where: {
      is_active: true,
      tutor_subjects: {
        some: {
          tutor_profiles: { is_visible: true, users: { is_tutor: true, account_status: 'Active' } },
        },
      },
    },
    select: { subject_name: true },
    orderBy: { subject_name: 'asc' },
  })

  // Get colleges
  const collegeResult = await prisma.colleges.findMany({
    where: {
      is_active: true,
      user_profiles: {
        some: {
          users: {
            tutor_profiles: { is_visible: true, users: { is_tutor: true, account_status: 'Active' } },
          },
        },
      },
    },
    select: { college_code: true, college_name: true },
    orderBy: { college_code: 'asc' },
  })

  // Get year levels
  const yearLevelResult = await prisma.user_profiles.findMany({
    where: {
      year_level: { not: null },
      users: {
        tutor_profiles: { is_visible: true, users: { is_tutor: true, account_status: 'Active' } },
      },
    },
    select: { year_level: true },
    distinct: ['year_level'],
    orderBy: { year_level: 'asc' },
  })

  // Session modes - placeholder since not in schema
  const sessionModes = ['Online', 'In_person']

  res.json({
    subjects: subjectResult.map(r => r.subject_name),
    colleges: collegeResult.map(r => ({ code: r.college_code, name: r.college_name })),
    yearLevels: yearLevelResult.map(r => r.year_level?.toString()).filter(Boolean),
    sessionModes,
  })
}))

export { router as tutorRoutes }