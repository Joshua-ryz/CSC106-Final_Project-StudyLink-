/**
 * Session Service
 * Handles session management API calls
 *
 * BACKEND INTEGRATION POINTS:
 * - getSessions() → GET /api/sessions
 * - getSessionById() → GET /api/sessions/:id
 * - createSession() → POST /api/sessions
 * - updateSession() → PATCH /api/sessions/:id
 * - rateSession() → POST /api/sessions/:id/rate
 * - cancelSession() → DELETE /api/sessions/:id
 */

import { api, ApiError } from './api'

export type SessionStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'COMPLETED'

export interface Session {
  id: string
  subject: string
  topic: string | null
  scheduledAt: string
  duration: number
  status: SessionStatus
  notes: string | null
  student: {
    id: string
    fullName: string
    email: string
    course: string
  }
  tutor: {
    id: string
    fullName: string
    email: string
    course: string
  }
  rating: Rating | null
  isStudent: boolean
  isTutor: boolean
  createdAt: string
  updatedAt: string
}

export interface Rating {
  id: string
  sessionId: string
  score: number
  comment: string | null
  createdAt: string
}

export interface SessionFilters {
  status?: SessionStatus | 'all'
  role?: 'student' | 'tutor' | 'all'
  startDate?: string
  endDate?: string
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

export interface CreateSessionRequest {
  tutorId: string
  subject: string
  topic?: string
  scheduledAt: string // ISO datetime string
  duration: 60 | 90 | 120
  notes?: string
}

export interface UpdateSessionRequest {
  subject?: string
  topic?: string
  scheduledAt?: string
  duration?: 60 | 90 | 120
  status?: SessionStatus
  notes?: string
}

export interface RateSessionRequest {
  score: number // 1-5
  comment?: string
}

/**
 * Get sessions for current user (as student or tutor)
 * GET /api/sessions
 */
export async function getSessions(filters: SessionFilters = {}): Promise<PaginatedResponse<Session>> {
  try {
    const params: Record<string, string> = {}
    if (filters.status) params.status = filters.status
    if (filters.role) params.role = filters.role
    if (filters.startDate) params.startDate = filters.startDate
    if (filters.endDate) params.endDate = filters.endDate
    if (filters.page) params.page = String(filters.page)
    if (filters.limit) params.limit = String(filters.limit)

    const response = await api.get<PaginatedResponse<Session>>('/sessions', params)
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch sessions. Please try again.')
  }
}

/**
 * Get single session details
 * GET /api/sessions/:id
 */
export async function getSessionById(id: string): Promise<Session> {
  try {
    const response = await api.get<{ session: Session }>(`/sessions/${id}`)
    return response.session
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch session. Please try again.')
  }
}

/**
 * Create a new session request (student books a tutor)
 * POST /api/sessions
 */
export async function createSession(data: CreateSessionRequest): Promise<Session> {
  try {
    const response = await api.post<{ session: Session }>('/sessions', data)
    return response.session
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.errors) {
        const messages = Object.values(error.errors).flat()
        throw new Error(messages.join(', '))
      }
      throw new Error(error.message)
    }
    throw new Error('Failed to create session. Please try again.')
  }
}

/**
 * Update session (status, details, etc.)
 * PATCH /api/sessions/:id
 */
export async function updateSession(id: string, data: UpdateSessionRequest): Promise<Session> {
  try {
    const response = await api.patch<{ session: Session }>(`/sessions/${id}`, data)
    return response.session
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.errors) {
        const messages = Object.values(error.errors).flat()
        throw new Error(messages.join(', '))
      }
      throw new Error(error.message)
    }
    throw new Error('Failed to update session. Please try again.')
  }
}

/**
 * Rate a completed session (student rates tutor)
 * POST /api/sessions/:id/rate
 */
export async function rateSession(id: string, data: RateSessionRequest): Promise<Rating> {
  try {
    const response = await api.post<{ rating: Rating }>(`/sessions/${id}/rate`, data)
    return response.rating
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.errors) {
        const messages = Object.values(error.errors).flat()
        throw new Error(messages.join(', '))
      }
      throw new Error(error.message)
    }
    throw new Error('Failed to submit rating. Please try again.')
  }
}

/**
 * Cancel/delete a session (only if PENDING)
 * DELETE /api/sessions/:id
 */
export async function cancelSession(id: string): Promise<void> {
  try {
    await api.delete(`/sessions/${id}`)
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to cancel session. Please try again.')
  }
}