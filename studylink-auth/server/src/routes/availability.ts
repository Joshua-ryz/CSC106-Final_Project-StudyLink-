/**
 * Availability Routes
 * Tutor availability management: get, update weekly schedule
 */

import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../middleware/errorHandler'
import { validateBody } from '../middleware/validation'
import { authenticate, authorize } from '../middleware/auth'
import { ApiError } from '../middleware/errorHandler'
import prisma from '../config/database'

const router = Router()

// Type for availability JSON
type DayAvailability = {
  morning?: boolean
  afternoon?: boolean
  evening?: boolean
}

type AvailabilityJson = {
  monday?: DayAvailability
  tuesday?: DayAvailability
  wednesday?: DayAvailability
  thursday?: DayAvailability
  friday?: DayAvailability
  saturday?: DayAvailability
  sunday?: DayAvailability
}

// Validation schemas
const timeSlotSchema = z.object({
  morning: z.boolean().optional(),
  afternoon: z.boolean().optional(),
  evening: z.boolean().optional(),
})

const availabilitySchema = z.object({
  monday: timeSlotSchema.optional(),
  tuesday: timeSlotSchema.optional(),
  wednesday: timeSlotSchema.optional(),
  thursday: timeSlotSchema.optional(),
  friday: timeSlotSchema.optional(),
  saturday: timeSlotSchema.optional(),
  sunday: timeSlotSchema.optional(),
})

const updateAvailabilitySchema = z.object({
  availability: availabilitySchema,
})

// Helper to parse query params that might be arrays
function parseQueryParam(value: string | string[] | undefined): string | undefined {
  if (Array.isArray(value)) return value[0]
  return value
}

/**
 * GET /api/availability
 * Get tutor's availability schedule
 * Tutors can view their own, students can view tutor's availability for booking
 */
router.get('/', authenticate, asyncHandler(async (req, res) => {
  const userId = req.user!.id
  const userRole = req.user!.role
  const tutorId = parseQueryParam(req.query.tutorId as string | string[])

  // Determine whose availability to fetch
  let targetUserId = userId
  if (tutorId) {
    // Students can view tutor availability, tutors can only view their own
    if (userRole === 'seeker' || userRole === 'both') {
      targetUserId = tutorId
    } else if (userRole === 'tutor' && tutorId !== userId) {
      throw ApiError.forbidden('Tutors can only view their own availability')
    } else {
      targetUserId = tutorId
    }
  } else if (userRole === 'seeker') {
    throw ApiError.badRequest('tutorId query parameter required for students')
  }

  // Fetch tutor profile with availability
  const tutorProfile = await prisma.tutorProfile.findUnique({
    where: { userId: targetUserId },
    select: {
      availability: true,
      user: {
        select: { id: true, fullName: true },
      },
    },
  })

  if (!tutorProfile) {
    throw ApiError.notFound('Tutor profile not found')
  }

  // Get booked sessions for the next 2 weeks to show as unavailable
  const startDate = new Date()
  startDate.setHours(0, 0, 0, 0)
  const endDate = new Date()
  endDate.setDate(endDate.getDate() + 14)
  endDate.setHours(23, 59, 59, 999)

  const bookedSessions = await prisma.session.findMany({
    where: {
      tutorId: targetUserId,
      scheduledAt: { gte: startDate, lte: endDate },
      status: { in: ['PENDING', 'ACCEPTED'] },
    },
    select: {
      scheduledAt: true,
      duration: true,
      status: true,
    },
  })

  // Format booked slots by date
  const bookedSlotsByDate: Record<string, string[]> = {}
  bookedSessions.forEach((session) => {
    const dateKey = session.scheduledAt.toISOString().split('T')[0]
    const time = session.scheduledAt.toTimeString().slice(0, 5)
    if (!bookedSlotsByDate[dateKey]) bookedSlotsByDate[dateKey] = []
    bookedSlotsByDate[dateKey].push(time)
  })

  res.json({
    availability: tutorProfile.availability as AvailabilityJson,
    tutorName: tutorProfile.user.fullName,
    bookedSlots: bookedSlotsByDate,
  })
}))

/**
 * PUT /api/availability
 * Update tutor's availability schedule (tutor only)
 */
router.put('/', authenticate, authorize('tutor', 'both'), validateBody(updateAvailabilitySchema), asyncHandler(async (req, res) => {
  const userId = req.user!.id
  const { availability } = req.body

  // Verify tutor profile exists
  const tutorProfile = await prisma.tutorProfile.findUnique({
    where: { userId },
    select: { id: true },
  })

  if (!tutorProfile) {
    throw ApiError.notFound('Tutor profile not found. Complete your tutor profile first.')
  }

  // Validate that at least one time slot is set
  const availabilityValues = Object.values(availability) as (DayAvailability | undefined)[]
  const hasAvailability = availabilityValues.some(
    (day) => day && Object.values(day).some((v) => v === true)
  )

  if (!hasAvailability) {
    throw ApiError.badRequest('At least one availability slot must be selected')
  }

  // Update availability
  const updatedProfile = await prisma.tutorProfile.update({
    where: { userId },
    data: {
      availability: availability as any,
    },
    select: {
      availability: true,
    },
  })

  res.json({
    availability: updatedProfile.availability as AvailabilityJson,
    message: 'Availability updated successfully',
  })
}))

/**
 * GET /api/availability/slots/:tutorId
 * Get available time slots for a specific tutor on a specific date (for booking)
 * Public endpoint with optional auth
 */
router.get('/slots/:tutorId', asyncHandler(async (req, res) => {
  const { tutorId } = req.params
  const { date } = req.query

  if (!date) {
    throw ApiError.badRequest('Date query parameter is required')
  }

  const tutorProfile = await prisma.tutorProfile.findUnique({
    where: { userId: tutorId },
    select: { availability: true, isActive: true },
  })

  if (!tutorProfile || !tutorProfile.isActive) {
    throw ApiError.notFound('Tutor not found')
  }

  const requestedDate = new Date(date as string)
  const dayOfWeek = requestedDate.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()
  const dayAvailability = (tutorProfile.availability as AvailabilityJson)[dayOfWeek as keyof AvailabilityJson]

  if (!dayAvailability) {
    return res.json({ slots: [], bookedSlots: [] })
  }

  // Get booked sessions for that date
  const startOfDay = new Date(requestedDate)
  startOfDay.setHours(0, 0, 0, 0)
  const endOfDay = new Date(requestedDate)
  endOfDay.setHours(23, 59, 59, 999)

  const sessions = await prisma.session.findMany({
    where: {
      tutorId,
      scheduledAt: { gte: startOfDay, lte: endOfDay },
      status: { in: ['PENDING', 'ACCEPTED'] },
    },
    select: { scheduledAt: true, duration: true },
  })

  const bookedSlots = sessions.map((s) => s.scheduledAt.toTimeString().slice(0, 5))

  // Generate available slots based on availability
  const availableSlots: string[] = []
  const timeSlotMap: Record<string, { start: string; end: string }> = {
    morning: { start: '08:00', end: '12:00' },
    afternoon: { start: '12:00', end: '17:00' },
    evening: { start: '17:00', end: '21:00' },
  }

  Object.entries(dayAvailability).forEach(([slot, isAvailable]) => {
    if (isAvailable && timeSlotMap[slot]) {
      const { start, end } = timeSlotMap[slot]
      // Generate hourly slots
      const startHour = parseInt(start.split(':')[0])
      const endHour = parseInt(end.split(':')[0])
      for (let h = startHour; h < endHour; h++) {
        const timeStr = `${h.toString().padStart(2, '0')}:00`
        if (!bookedSlots.includes(timeStr)) {
          availableSlots.push(timeStr)
        }
      }
    }
  })

  res.json({
    date: date,
    dayOfWeek,
    availableSlots,
    bookedSlots,
    tutorAvailability: dayAvailability,
  })
}))

/**
 * GET /api/availability/week/:tutorId
 * Get tutor's availability for a week (for calendar view)
 */
router.get('/week/:tutorId', asyncHandler(async (req, res) => {
  const { tutorId } = req.params
  const { startDate } = req.query

  const tutorProfile = await prisma.tutorProfile.findUnique({
    where: { userId: tutorId },
    select: { availability: true, isActive: true },
  })

  if (!tutorProfile || !tutorProfile.isActive) {
    throw ApiError.notFound('Tutor not found')
  }

  // Default to current week
  const weekStart = startDate ? new Date(startDate as string) : new Date()
  weekStart.setHours(0, 0, 0, 0)
  // Start from Monday
  const day = weekStart.getDay()
  const diff = weekStart.getDate() - day + (day === 0 ? -6 : 1)
  weekStart.setDate(diff)

  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekEnd.getDate() + 6)
  weekEnd.setHours(23, 59, 59, 999)

  // Get all sessions for the week
  const sessions = await prisma.session.findMany({
    where: {
      tutorId,
      scheduledAt: { gte: weekStart, lte: weekEnd },
      status: { in: ['PENDING', 'ACCEPTED'] },
    },
    select: { scheduledAt: true, duration: true, status: true, subject: true },
  })

  // Group by date
  const sessionsByDate: Record<string, any[]> = {}
  sessions.forEach((session) => {
    const dateKey = session.scheduledAt.toISOString().split('T')[0]
    if (!sessionsByDate[dateKey]) sessionsByDate[dateKey] = []
    sessionsByDate[dateKey].push({
      time: session.scheduledAt.toTimeString().slice(0, 5),
      duration: session.duration,
      status: session.status,
      subject: session.subject,
    })
  })

  const availabilityJson = tutorProfile.availability as AvailabilityJson

  // Build week schedule
  const weekSchedule = []
  for (let i = 0; i < 7; i++) {
    const date = new Date(weekStart)
    date.setDate(date.getDate() + i)
    const dateKey = date.toISOString().split('T')[0]
    const dayOfWeek = date.toLocaleDateString('en-US', { weekday: 'long' }).toLowerCase()
    const dayAvailability = availabilityJson[dayOfWeek as keyof AvailabilityJson]

    weekSchedule.push({
      date: dateKey,
      dayOfWeek,
      isAvailable: !!dayAvailability && Object.values(dayAvailability).some((v) => v),
      availability: dayAvailability || { morning: false, afternoon: false, evening: false },
      sessions: sessionsByDate[dateKey] || [],
    })
  }

  res.json({
    weekStart: weekStart.toISOString().split('T')[0],
    weekEnd: weekEnd.toISOString().split('T')[0],
    schedule: weekSchedule,
  })
}))

export { router as availabilityRoutes }