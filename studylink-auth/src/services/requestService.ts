/**
 * Request Service
 * Handles tutor request management API calls (accept/decline)
 *
 * BACKEND INTEGRATION POINTS:
 * - getRequests() → GET /api/tutor-requests
 * - getRequestById() → GET /api/tutor-requests/:id
 * - updateRequest() → PATCH /api/tutor-requests/:id (accept/decline)
 * - getRequestStats() → GET /api/tutor-requests/stats/summary
 */

import { api, ApiError } from './api'
import { toBackendRequestStatus } from '@/constants/status'

export type RequestStatus = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'COMPLETED'

export interface TutorRequest {
  id: string
  subject: string
  topic: string | null
  scheduledAt: string
  duration: number
  status: RequestStatus
  notes: string | null
  rejectionReason: string | null
  createdAt: string
  updatedAt: string
  respondedAt: string | null
  completedAt: string | null
  cancelledAt: string | null
  cancellationReason: string | null
  student: {
    id: string
    fullName: string
    email: string
    course: string
    college: string
    yearLevel: string | null
    subjectsNeedHelp: string | null
    goal: string | null
  }
  tutor: {
    id: string
    fullName: string
    email: string
  }
}

export interface RequestFilters {
  status?: RequestStatus | 'all'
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

export interface UpdateRequestRequest {
  // Backend expects capitalized: 'Accepted' | 'Rejected' | 'Cancelled' | 'Completed'
  status: 'Accepted' | 'Rejected' | 'Cancelled' | 'Completed'
  rejectionReason?: string
}

export interface RequestStats {
  pendingRequests: number
  acceptedSessions: number
  completedSessions: number
  declinedRequests: number
}

/**
 * Get incoming session requests for the authenticated tutor
 * GET /api/tutor-requests
 */
export async function getRequests(filters: RequestFilters = {}): Promise<PaginatedResponse<TutorRequest>> {
  try {
    const params: Record<string, string> = {}
    // Convert frontend status to backend status
    if (filters.status && filters.status !== 'all') {
      params.status = toBackendRequestStatus(filters.status)
    }
    if (filters.page) params.page = String(filters.page)
    if (filters.limit) params.limit = String(filters.limit)

    const response = await api.get<PaginatedResponse<TutorRequest>>('/tutor-requests', params)
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch requests. Please try again.')
  }
}

/**
 * Get single request details
 * GET /api/tutor-requests/:id
 */
export async function getRequestById(id: string): Promise<TutorRequest> {
  try {
    const response = await api.get<{ request: TutorRequest }>(`/tutor-requests/${id}`)
    return response.request
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch request. Please try again.')
  }
}

/**
 * Accept or decline a session request
 * PATCH /api/tutor-requests/:id
 */
export async function updateRequest(id: string, data: UpdateRequestRequest): Promise<TutorRequest> {
  try {
    const response = await api.patch<{ request: TutorRequest }>(`/tutor-requests/${id}`, data)
    return response.request
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.errors) {
        const messages = Object.values(error.errors).flat()
        throw new Error(messages.join(', '))
      }
      throw new Error(error.message)
    }
    throw new Error('Failed to update request. Please try again.')
  }
}

/**
 * Get summary statistics for tutor dashboard
 * GET /api/tutor-requests/stats/summary
 */
export async function getRequestStats(): Promise<RequestStats> {
  try {
    const response = await api.get<{ stats: RequestStats }>('/tutor-requests/stats/summary')
    return response.stats
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch stats. Please try again.')
  }
}