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
import { day_of_week_enum } from '@prisma/client'

type DayOfWeekEnum = day_of_week_enum

const router = Router()

// Type for availability JSON (frontend format)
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
 * Convert database availability to frontend format
 */
function convertDbToFrontend(dbAvailability: Array<{ time_block_id: number; day_of_week: string | null; time_blocks: { block_name: string; start_time: Date; end_time: Date } }>): AvailabilityJson {
  const result: AvailabilityJson = {
    monday: {}, tuesday: {}, wednesday: {}, thursday: {}, friday: {}, saturday: {}, sunday: {},
  }

  // Map 3-letter day abbreviations to full day names
  const dayMap: Record<string, keyof AvailabilityJson> = {
    'mon': 'monday',
    'tue': 'tuesday',
    'wed': 'wednesday',
    'thu': 'thursday',
    'fri': 'friday',
    'sat': 'saturday',
    'sun': 'sunday',
  }

  for (const avail of dbAvailability) {
    const dayAbbr = avail.day_of_week?.toLowerCase() || 'mon'
    const day = dayMap[dayAbbr] || 'monday'
    const blockName = avail.time_blocks.block_name.toLowerCase()

    if (result[day] && (blockName === 'morning' || blockName === 'afternoon' || blockName === 'evening')) {
      result[day]![blockName as keyof DayAvailability] = true
    }
  }

  return result
}

/**
 * Convert frontend availability to database format
 */
function convertFrontendToDb(availability: AvailabilityJson): Array<{ time_block_id: number; day_of_week: string | null }> {
  // First get all time blocks
  const timeBlocks = {
    morning: 0,
    afternoon: 0,
    evening: 0,
  }

  const entries: Array<{ time_block_id: number; day_of_week: string | null }> = []

  const daysOfWeek = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']

  for (const day of daysOfWeek) {
    const dayAvail = availability[day as keyof AvailabilityJson]
    if (dayAvail) {
      if (dayAvail.morning) entries.push({ time_block_id: 1, day_of_week: day.toUpperCase().slice(0, 3) }) // Will be fixed below
      if (dayAvail.afternoon) entries.push({ time_block_id: 2, day_of_week: day.toUpperCase().slice(0, 3) })
      if (dayAvail.evening) entries.push({ time_block_id: 3, day_of_week: day.toUpperCase().slice(0, 3) })
    }
  }

  return entries
}

/**
 * GET /api/availability
 * Get tutor's availability schedule
 * Tutors can view their own, students can view tutor's availability for booking
 */
router.get('/', authenticate, asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)
  const userRole = req.user!.role
  const tutorId = parseQueryParam(req.query.tutorId as string | string[])

  // Determine whose availability to fetch
  let targetUserId = userId
  if (tutorId) {
    // Students can view tutor availability, tutors can only view their own
    if (userRole === 'seeker' || userRole === 'both') {
      targetUserId = parseInt(tutorId, 10)
    } else if (userRole === 'tutor' && tutorId !== String(userId)) {
      throw ApiError.forbidden('Tutors can only view their own availability')
    } else {
      targetUserId = parseInt(tutorId, 10)
    }
  } else if (userRole === 'seeker') {
    throw ApiError.badRequest('tutorId query parameter required for students')
  }

  // Fetch user availability with time blocks
  const dbAvailability = await prisma.user_availability.findMany({
    where: { user_id: targetUserId, is_active: true },
    include: {
      time_blocks: {
        select: { time_block_id: true, block_name: true, start_time: true, end_time: true },
      },
    },
  })

  // Get tutor profile for name
  const tutorProfile = await prisma.tutorProfile.findUnique({
    where: { user_id: targetUserId },
    select: {
      users: { select: { user_id: true, email: true } },
      tutor_profile_id: true,
    },
  })

  if (!tutorProfile) {
    throw ApiError.notFound('Tutor profile not found')
  }

  // Get user profile for full name
  const userProfile = await prisma.user_profiles.findUnique({
    where: { user_id: targetUserId },
    select: { first_name: true, last_name: true },
  })

  const tutorName = userProfile
    ? `${userProfile.first_name} ${userProfile.last_name}`.trim()
    : tutorProfile.users.email

  // Get booked sessions for the next 2 weeks to show as unavailable
  const startDate = new Date()
  startDate.setHours(0, 0, 0, 0)
  const endDate = new Date()
  endDate.setDate(endDate.getDate() + 14)
  endDate.setHours(23, 59, 59, 999)

  const bookedSessions = await prisma.tutoring_requests.findMany({
    where: {
      tutor_profile_id: tutorProfile.tutor_profile_id,
      preferred_date: { gte: startDate, lte: endDate },
      status: { in: ['Pending', 'Accepted'] },
    },
    select: {
      preferred_date: true,
      preferred_start_time: true,
      status: true,
    },
  })

  // Format booked slots by date
  const bookedSlotsByDate: Record<string, string[]> = {}
  bookedSessions.forEach((session) => {
    const dateKey = session.preferred_date.toISOString().split('T')[0]
    const time = session.preferred_start_time.toTimeString().slice(0, 5)
    if (!bookedSlotsByDate[dateKey]) bookedSlotsByDate[dateKey] = []
    bookedSlotsByDate[dateKey].push(time)
  })

  res.json({
    availability: convertDbToFrontend(dbAvailability),
    tutorName,
    bookedSlots: bookedSlotsByDate,
  })
}))

/**
 * PUT /api/availability
 * Update tutor's availability schedule (tutor only)
 */
router.put('/', authenticate, authorize('tutor', 'both'), validateBody(updateAvailabilitySchema), asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)
  const { availability } = req.body

  // Verify tutor profile exists
  const tutorProfile = await prisma.tutorProfile.findUnique({
    where: { user_id: userId },
    select: { tutor_profile_id: true },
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

  // Get time block IDs (case-insensitive match since DB stores "Morning", "Afternoon", "Evening")
  const timeBlocks = await prisma.time_blocks.findMany({
    where: { block_name: { in: ['Morning', 'Afternoon', 'Evening'] } },
    select: { time_block_id: true, block_name: true },
  })
  const timeBlockMap = Object.fromEntries(timeBlocks.map(tb => [tb.block_name.toLowerCase(), tb.time_block_id]))

  // Delete existing availability for this user
  await prisma.user_availability.deleteMany({
    where: { user_id: userId },
  })

  // Create new availability entries
  const daysOfWeek = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'] as const
  type DayOfWeek = typeof daysOfWeek[number]
  const dayToEnum: Record<DayOfWeek, 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun'> = {
    monday: 'Mon', tuesday: 'Tue', wednesday: 'Wed', thursday: 'Thu', friday: 'Fri', saturday: 'Sat', sunday: 'Sun'
  }
  const entries: Array<{ user_id: number; time_block_id: number; day_of_week: 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun'; is_active: boolean }> = []

  for (const day of daysOfWeek) {
    const dayAvail = availability[day as keyof AvailabilityJson]
    if (dayAvail) {
      const enumDay = dayToEnum[day]
      if (dayAvail.morning && timeBlockMap.morning) {
        entries.push({ user_id: userId, time_block_id: timeBlockMap.morning, day_of_week: enumDay, is_active: true })
      }
      if (dayAvail.afternoon && timeBlockMap.afternoon) {
        entries.push({ user_id: userId, time_block_id: timeBlockMap.afternoon, day_of_week: enumDay, is_active: true })
      }
      if (dayAvail.evening && timeBlockMap.evening) {
        entries.push({ user_id: userId, time_block_id: timeBlockMap.evening, day_of_week: enumDay, is_active: true })
      }
    }
  }

  if (entries.length > 0) {
    await prisma.user_availability.createMany({ data: entries })
  }

  // Fetch updated availability
  const dbAvailability = await prisma.user_availability.findMany({
    where: { user_id: userId, is_active: true },
    include: {
      time_blocks: { select: { block_name: true, start_time: true, end_time: true } },
    },
  })

  res.json({
    availability: convertDbToFrontend(dbAvailability),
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

  const targetUserId = parseInt(tutorId, 10)

  // Verify tutor exists and is active
  const tutorProfile = await prisma.tutorProfile.findUnique({
    where: { user_id: targetUserId },
    select: { is_visible: true, tutor_profile_id: true },
  })

  if (!tutorProfile || !tutorProfile.is_visible) {
    throw ApiError.notFound('Tutor not found')
  }

  const requestedDate = new Date(date as string)
  // Get day of week in enum format: "Mon", "Tue", etc.
  const dayOfWeek = requestedDate.toLocaleDateString('en-US', { weekday: 'short' }) // e.g., "Mon"

  // Get tutor's availability for this day
  const dbAvailability = await prisma.user_availability.findMany({
    where: {
      user_id: targetUserId,
      is_active: true,
      day_of_week: dayOfWeek as DayOfWeekEnum,
    },
    include: {
      time_blocks: { select: { block_name: true, start_time: true, end_time: true } },
    },
  })

  // Convert to day availability
  const dayAvailability: DayAvailability = { morning: false, afternoon: false, evening: false }
  for (const avail of dbAvailability) {
    const blockName = avail.time_blocks.block_name.toLowerCase()
    if (blockName === 'morning' || blockName === 'afternoon' || blockName === 'evening') {
      dayAvailability[blockName as keyof DayAvailability] = true
    }
  }

  // Get booked sessions for that date
  const startOfDay = new Date(requestedDate)
  startOfDay.setHours(0, 0, 0, 0)
  const endOfDay = new Date(requestedDate)
  endOfDay.setHours(23, 59, 59, 999)

  const sessions = await prisma.tutoring_requests.findMany({
    where: {
      tutor_profile_id: tutorProfile.tutor_profile_id,
      preferred_date: { gte: startOfDay, lte: endOfDay },
      status: { in: ['Pending', 'Accepted'] },
    },
    select: { preferred_start_time: true },
  })

  const bookedSlots = sessions.map((s) => s.preferred_start_time.toTimeString().slice(0, 5))

  // Generate available slots based on availability (30-minute increments to match frontend)
  const availableSlots: string[] = []
  const timeSlotMap: Record<string, { start: string; end: string }> = {
    morning: { start: '08:00', end: '12:00' },
    afternoon: { start: '12:00', end: '17:00' },
    evening: { start: '17:00', end: '21:00' },
  }

  Object.entries(dayAvailability).forEach(([slot, isAvailable]) => {
    if (isAvailable && timeSlotMap[slot]) {
      const { start, end } = timeSlotMap[slot]
      // Generate 30-minute slots
      const startMinutes = parseInt(start.split(':')[0]) * 60 + parseInt(start.split(':')[1])
      const endMinutes = parseInt(end.split(':')[0]) * 60 + parseInt(end.split(':')[1])
      for (let m = startMinutes; m < endMinutes; m += 30) {
        const hours = Math.floor(m / 60)
        const minutes = m % 60
        const timeStr = `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`
        if (!bookedSlots.includes(timeStr)) {
          availableSlots.push(timeStr)
        }
      }
    }
  })

  res.json({
    date: date,
    dayOfWeek: dayOfWeek.toLowerCase(),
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

  const targetUserId = parseInt(tutorId, 10)

  const tutorProfile = await prisma.tutorProfile.findUnique({
    where: { user_id: targetUserId },
    select: { is_visible: true },
  })

  if (!tutorProfile || !tutorProfile.is_visible) {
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

  // Get all availability for the week
  const dbAvailability = await prisma.user_availability.findMany({
    where: {
      user_id: targetUserId,
      is_active: true,
    },
    include: {
      time_blocks: { select: { block_name: true, start_time: true, end_time: true } },
    },
  })

  // Get tutor profile ID for sessions
  const tp = await prisma.tutorProfile.findUnique({
    where: { user_id: targetUserId },
    select: { tutor_profile_id: true },
  })

  let sessionsByDate: Record<string, any[]> = {}
  if (tp) {
    const sessions = await prisma.tutoring_requests.findMany({
      where: {
        tutor_profile_id: tp.tutor_profile_id,
        preferred_date: { gte: weekStart, lte: weekEnd },
        status: { in: ['Pending', 'Accepted'] },
      },
      select: { preferred_date: true, preferred_start_time: true, status: true, subject_id: true },
    })

    sessionsByDate = {}
    sessions.forEach((session) => {
      const dateKey = session.preferred_date.toISOString().split('T')[0]
      if (!sessionsByDate[dateKey]) sessionsByDate[dateKey] = []
      sessionsByDate[dateKey].push({
        time: session.preferred_start_time.toTimeString().slice(0, 5),
        status: session.status,
        subject: session.subject_id,
      })
    })
  }

  // Build week schedule
  const weekSchedule = []
  const daysOfWeek = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
  const dayOfWeekShortMap: Record<string, string> = {
    monday: 'Mon', tuesday: 'Tue', wednesday: 'Wed',
    thursday: 'Thu', friday: 'Fri', saturday: 'Sat', sunday: 'Sun'
  }

  for (let i = 0; i < 7; i++) {
    const date = new Date(weekStart)
    date.setDate(date.getDate() + i)
    const dateKey = date.toISOString().split('T')[0]
    const dayOfWeek = daysOfWeek[i]
    const dayOfWeekShort = dayOfWeekShortMap[dayOfWeek]

    // Get availability for this day
    const dayAvailability: DayAvailability = { morning: false, afternoon: false, evening: false }
    for (const avail of dbAvailability) {
      if (avail.day_of_week === dayOfWeekShort) {
        const blockName = avail.time_blocks.block_name.toLowerCase()
        if (blockName === 'morning' || blockName === 'afternoon' || blockName === 'evening') {
          dayAvailability[blockName as keyof DayAvailability] = true
        }
      }
    }

    const isAvailable = Object.values(dayAvailability).some((v) => v)

    weekSchedule.push({
      date: dateKey,
      dayOfWeek,
      isAvailable,
      availability: dayAvailability,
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