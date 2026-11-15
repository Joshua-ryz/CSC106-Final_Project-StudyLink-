/**
 * Availability Service
 * Handles tutor availability management API calls
 *
 * BACKEND INTEGRATION POINTS:
 * - getAvailability() → GET /api/availability
 * - updateAvailability() → PUT /api/availability
 * - getAvailabilitySlots() → GET /api/availability/slots/:tutorId
 * - getWeekAvailability() → GET /api/availability/week/:tutorId
 */

import { api, ApiError } from './api'

export interface TimeSlot {
  morning?: boolean
  afternoon?: boolean
  evening?: boolean
}

export interface Availability {
  monday?: TimeSlot
  tuesday?: TimeSlot
  wednesday?: TimeSlot
  thursday?: TimeSlot
  friday?: TimeSlot
  saturday?: TimeSlot
  sunday?: TimeSlot
}

export interface AvailabilityResponse {
  availability: Availability
  tutorName: string
  bookedSlots: Record<string, string[]>
}

export interface UpdateAvailabilityRequest {
  availability: Availability
}

export interface AvailabilitySlotsResponse {
  date: string
  dayOfWeek: string
  availableSlots: string[]
  bookedSlots: string[]
  tutorAvailability: TimeSlot
}

export interface WeekScheduleItem {
  date: string
  dayOfWeek: string
  isAvailable: boolean
  availability: TimeSlot
  sessions: Array<{
    time: string
    duration: number
    status: string
    subject: string
  }>
}

export interface WeekAvailabilityResponse {
  weekStart: string
  weekEnd: string
  schedule: WeekScheduleItem[]
}

/**
 * Get tutor's availability schedule
 * GET /api/availability
 * Tutors can view their own, students can view tutor's availability for booking
 */
export async function getAvailability(tutorId?: string): Promise<AvailabilityResponse> {
  try {
    const params: Record<string, string> = {}
    if (tutorId) params.tutorId = tutorId

    const response = await api.get<AvailabilityResponse>('/availability', params)
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch availability. Please try again.')
  }
}

/**
 * Update tutor's availability schedule (tutor only)
 * PUT /api/availability
 */
export async function updateAvailability(data: UpdateAvailabilityRequest): Promise<{ availability: Availability; message: string }> {
  try {
    const response = await api.put<{ availability: Availability; message: string }>('/availability', data)
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.errors) {
        const messages = Object.values(error.errors).flat()
        throw new Error(messages.join(', '))
      }
      throw new Error(error.message)
    }
    throw new Error('Failed to update availability. Please try again.')
  }
}

/**
 * Get available time slots for a specific tutor on a specific date (for booking)
 * GET /api/availability/slots/:tutorId
 */
export async function getAvailabilitySlots(tutorId: string, date: string): Promise<AvailabilitySlotsResponse> {
  try {
    const response = await api.get<AvailabilitySlotsResponse>(`/availability/slots/${tutorId}`, { date })
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch availability slots. Please try again.')
  }
}

/**
 * Get tutor's availability for a week (for calendar view)
 * GET /api/availability/week/:tutorId
 */
export async function getWeekAvailability(tutorId: string, startDate?: string): Promise<WeekAvailabilityResponse> {
  try {
    const params: Record<string, string> = {}
    if (startDate) params.startDate = startDate

    const response = await api.get<WeekAvailabilityResponse>(`/availability/week/${tutorId}`, params)
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch week availability. Please try again.')
  }
}