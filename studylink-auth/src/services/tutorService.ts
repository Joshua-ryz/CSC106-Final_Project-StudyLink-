/**
 * Tutor Service
 * Handles tutor discovery and profile API calls
 *
 * BACKEND INTEGRATION POINTS:
 * - getTutors() → GET /api/tutors (with query params for filters)
 * - getTutorById() → GET /api/tutors/:id
 * - getSubjects() → GET /api/tutors/subjects/list
 * - getAvailabilitySlots() → GET /api/availability/slots/:tutorId
 */

import { api, ApiError } from './api'

export interface Tutor {
  id: string
  userId: string
  name: string
  email: string
  course: string
  college: string | null
  role: 'tutor' | 'both'
  subjects: string[]
  expertise: 'beginner' | 'intermediate' | 'advanced' // Overall expertise (highest across subjects)
  expertiseLevels: Record<string, 'beginner' | 'intermediate' | 'advanced'> // Per-subject expertise
  availability: Availability
  about: string | null
  bio: string | null
  hourlyRate: number | null
  rating: number
  reviewCount: number
  isActive: boolean
  createdAt: string
  sessionsCount: number
  profilePicture: string | null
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

export interface TimeSlot {
  morning?: boolean
  afternoon?: boolean
  evening?: boolean
}

export interface TutorFilters {
  subject?: string
  subjectId?: string
  expertise?: ('beginner' | 'intermediate' | 'advanced')[]
  minRating?: number
  maxRate?: number
  availability?: 'morning' | 'afternoon' | 'evening'
  search?: string
  sortBy?: 'rating' | 'rate' | 'reviews' | 'name' | 'soonest_available' | 'price_low' | 'price_high'
  sortOrder?: 'asc' | 'desc'
  availableOnly?: boolean
  page?: number
  limit?: number
}

export interface PaginatedResponse<T> {
  data: T[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export interface TutorDetail extends Tutor {
  user: {
    id: string
    fullName: string
    email: string
    course: string
    role: string
    createdAt: string
    yearLevel: string | null
    subjectsNeedHelp: string | null
    goal: string | null
  }
  ratingDistribution: Record<number, number>
  recentReviews: Array<{
    id: string
    score: number
    comment: string | null
    studentName: string
    createdAt: string
  }>
}

export interface AvailabilitySlotsResponse {
  date: string
  dayOfWeek: string
  availableSlots: string[]
  bookedSlots: string[]
  tutorAvailability: TimeSlot
}

/**
 * Get tutors with filters and pagination
 * GET /api/tutors
 */
export async function getTutors(filters: TutorFilters = {}): Promise<PaginatedResponse<Tutor>> {
  try {
    const params: Record<string, string> = {}
    if (filters.subject) params.subject = filters.subject
    if (filters.subjectId) params.subjectId = filters.subjectId
    if (filters.expertise && filters.expertise.length > 0) params.expertise = filters.expertise.join(',')
    if (filters.minRating !== undefined) params.minRating = String(filters.minRating)
    if (filters.maxRate !== undefined) params.maxRate = String(filters.maxRate)
    if (filters.availability) params.availability = filters.availability
    if (filters.search) params.search = filters.search
    if (filters.sortBy) params.sortBy = filters.sortBy
    if (filters.sortOrder) params.sortOrder = filters.sortOrder
    if (filters.availableOnly) params.availableOnly = String(filters.availableOnly)
    if (filters.page) params.page = String(filters.page)
    if (filters.limit) params.limit = String(filters.limit)

    const response = await api.get<PaginatedResponse<Tutor>>('/tutors', params)
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch tutors. Please try again.')
  }
}

/**
 * Get single tutor profile with full details
 * GET /api/tutors/:id
 */
export async function getTutorById(id: string): Promise<TutorDetail> {
  try {
    const response = await api.get<{ tutor: TutorDetail }>(`/tutors/${id}`)
    return response.tutor
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch tutor. Please try again.')
  }
}

/**
 * Get all unique subjects offered by tutors
 * GET /api/tutors/subjects/list
 */
export async function getSubjects(): Promise<string[]> {
  try {
    const response = await api.get<{ subjects: string[] }>('/tutors/subjects/list')
    return response.subjects
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch subjects. Please try again.')
  }
}

/**
 * Get available time slots for a tutor on a specific date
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
    throw new Error('Failed to fetch availability. Please try again.')
  }
}

/**
 * Get tutors the current user has recently booked sessions with
 * GET /api/tutors/recent
 */
export async function getRecentTutors(): Promise<Tutor[]> {
  try {
    const response = await api.get<{ data: Tutor[] }>('/tutors/recent')
    return response.data
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch recent tutors. Please try again.')
  }
}