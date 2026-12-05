/**
 * Profile Service
 * Handles user profile management API calls
 *
 * BACKEND INTEGRATION POINTS:
 * - getProfile() → GET /api/profile
 * - updateProfile() → PATCH /api/profile
 * - getTutorProfile() → GET /api/profile/tutor (part of getProfile)
 * - updateTutorProfile() → PATCH /api/profile/tutor
 * - createTutorProfile() → POST /api/profile/tutor
 * - changePassword() → POST /api/profile/change-password
 * - deleteAccount() → DELETE /api/profile
 * - getStats() → GET /api/profile/stats/summary
 */

import { api, ApiError } from './api'

export interface UserProfile {
  id: string
  email: string
  fullName: string
  role: 'seeker' | 'tutor' | 'both'
  course: string | null
  yearLevel: string | null
  bio: string | null
  subjectsNeedHelp: string | null
  goal: string | null
  isVerified: boolean
  createdAt: string
  profilePicture: string | null
  tutorProfile: TutorProfile | null
}

export interface TutorProfile {
  id: string
  subjects: string[]
  expertise: 'beginner' | 'intermediate' | 'advanced'
  expertiseLevels: Record<string, 'beginner' | 'intermediate' | 'advanced'>
  about: string | null
  bio: string | null
  hourlyRate: number | null
  rating: number
  totalReviews: number
  isActive: boolean
  availability: Availability
  createdAt: string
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

export interface UpdateProfileRequest {
  fullName?: string
  course?: string
  yearLevel?: string
  subjectsNeedHelp?: string
  goal?: string
}

export interface UpdateTutorProfileRequest {
  subjects?: string[]
  expertise?: 'beginner' | 'intermediate' | 'advanced'
  expertiseLevels?: Record<string, 'beginner' | 'intermediate' | 'advanced'>
  about?: string
  bio?: string
  hourlyRate?: number
  isActive?: boolean
}

export interface CreateTutorProfileRequest {
  subjects: string[]
  expertise: 'beginner' | 'intermediate' | 'advanced'
  expertiseLevels?: Record<string, 'beginner' | 'intermediate' | 'advanced'>
  about?: string
  bio?: string
  hourlyRate: number
  isActive?: boolean
}

export interface ChangePasswordRequest {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

export interface DeleteAccountRequest {
  password: string
  confirmDelete: boolean
}

export interface ProfileStats {
  student?: {
    totalSessions: number
    upcomingSessions: number
    completedSessions: number
    pendingRequests: number
  }
  tutor?: {
    totalSessions: number
    pendingRequests: number
    acceptedSessions: number
    completedSessions: number
    totalEarnings: number
    avgRating: number
    totalReviews: number
    hasRatings: boolean
  }
}

/**
 * Get current user's profile (with tutor profile if applicable)
 * GET /api/profile
 */
export async function getProfile(): Promise<UserProfile> {
  try {
    const response = await api.get<{ profile: UserProfile }>('/profile')
    return response.profile
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch profile. Please try again.')
  }
}

/**
 * Get public profile of another user (limited info)
 * GET /api/profile/:id
 */
export async function getPublicProfile(id: string): Promise<UserProfile> {
  try {
    const response = await api.get<{ profile: UserProfile }>(`/profile/${id}`)
    return response.profile
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch profile. Please try again.')
  }
}

/**
 * Update current user's profile
 * PATCH /api/profile
 */
export async function updateProfile(data: UpdateProfileRequest): Promise<UserProfile> {
  try {
    const response = await api.patch<{ profile: UserProfile }>('/profile', data)
    return response.profile
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.errors) {
        const messages = Object.values(error.errors).flat()
        throw new Error(messages.join(', '))
      }
      throw new Error(error.message)
    }
    throw new Error('Failed to update profile. Please try again.')
  }
}

/**
 * Update tutor profile (tutor/both only)
 * PATCH /api/profile/tutor
 */
export async function updateTutorProfile(data: UpdateTutorProfileRequest): Promise<TutorProfile> {
  try {
    const response = await api.patch<{ tutorProfile: TutorProfile }>('/profile/tutor', data)
    return response.tutorProfile
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.errors) {
        const messages = Object.values(error.errors).flat()
        throw new Error(messages.join(', '))
      }
      throw new Error(error.message)
    }
    throw new Error('Failed to update tutor profile. Please try again.')
  }
}

/**
 * Create tutor profile (for users upgrading to tutor/both)
 * POST /api/profile/tutor
 */
export async function createTutorProfile(data: CreateTutorProfileRequest): Promise<TutorProfile> {
  try {
    const response = await api.post<{ tutorProfile: TutorProfile }>('/profile/tutor', data)
    return response.tutorProfile
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.errors) {
        const messages = Object.values(error.errors).flat()
        throw new Error(messages.join(', '))
      }
      throw new Error(error.message)
    }
    throw new Error('Failed to create tutor profile. Please try again.')
  }
}

/**
 * Change user password
 * POST /api/profile/change-password
 */
export async function changePassword(data: ChangePasswordRequest): Promise<void> {
  try {
    await api.post('/profile/change-password', data)
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.errors) {
        const messages = Object.values(error.errors).flat()
        throw new Error(messages.join(', '))
      }
      throw new Error(error.message)
    }
    throw new Error('Failed to change password. Please try again.')
  }
}

/**
 * Delete user account (with password confirmation)
 * DELETE /api/profile
 */
export async function deleteAccount(data: DeleteAccountRequest): Promise<void> {
  try {
    await api.deleteWithBody('/profile', data)
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to delete account. Please try again.')
  }
}

/**
 * Get user dashboard statistics
 * GET /api/profile/stats/summary
 */
export async function getStats(): Promise<ProfileStats> {
  try {
    const response = await api.get<{ stats: ProfileStats }>('/profile/stats/summary')
    return response.stats
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch stats. Please try again.')
  }
}

/**
 * Upload profile picture
 * POST /api/profile/upload-photo
 */
export async function uploadProfilePhoto(file: File): Promise<{ profilePicture: string; message: string }> {
  try {
    const formData = new FormData()
    formData.append('photo', file)

    const response = await api.upload<{ profilePicture: string; message: string }>('/profile/upload-photo', formData)
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.errors) {
        const messages = Object.values(error.errors).flat()
        throw new Error(messages.join(', '))
      }
      throw new Error(error.message)
    }
    throw new Error('Failed to upload profile picture. Please try again.')
  }
}

/**
 * Remove profile picture
 * DELETE /api/profile/photo
 */
export async function removeProfilePhoto(): Promise<{ profilePicture: string | null; message: string }> {
  try {
    const response = await api.delete<{ profilePicture: string | null; message: string }>('/profile/photo')
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to remove profile picture. Please try again.')
  }
}