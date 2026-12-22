/**
 * Shared Profile Types
 * Used by both frontend and backend for type consistency
 */

export interface UserProfile {
  id: string
  email: string
  fullName: string
  role: 'seeker' | 'tutor' | 'both'
  course: string | null
  college: string | null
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
  description: string | null // backend returns description field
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

/**
 * UpdateProfileRequest - matches PATCH /api/profile
 */
export interface UpdateProfileRequest {
  fullName?: string
  course?: string
  yearLevel?: string
  learningGoal?: string
  bio?: string
  college?: string
}

/**
 * UpdateTutorProfileRequest - matches PATCH /api/profile/tutor
 * Frontend sends: bio (alias for description), expertise (overall for new subjects), subjects, expertiseLevels
 * Backend accepts: bio, description, isVisible, subjects, expertise, expertiseLevels
 */
export interface UpdateTutorProfileRequest {
  bio?: string // mapped to description on backend
  description?: string // backward compatibility
  isVisible?: boolean
  subjects?: string[]
  expertise?: 'beginner' | 'intermediate' | 'advanced' // overall level for new subjects
  expertiseLevels?: Record<string, 'beginner' | 'intermediate' | 'advanced'>
}

/**
 * CreateTutorProfileRequest - matches POST /api/profile/tutor
 */
export interface CreateTutorProfileRequest {
  description?: string
  isVisible?: boolean
  subjects?: string[]
  expertise?: 'beginner' | 'intermediate' | 'advanced'
  expertiseLevels?: Record<string, 'beginner' | 'intermediate' | 'advanced'>
}

/**
 * ChangePasswordRequest - matches POST /api/profile/change-password
 */
export interface ChangePasswordRequest {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

/**
 * DeleteAccountRequest - matches DELETE /api/profile
 */
export interface DeleteAccountRequest {
  password: string
  confirmDelete: boolean
}

/**
 * ProfileStats - matches GET /api/profile/stats/summary
 */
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
 * TutorProfileResponse - response from PATCH /api/profile/tutor
 */
export interface TutorProfileResponse {
  tutorProfile: {
    id: string
    description: string
    isVisible: boolean
    subjects: string[]
    expertise: 'beginner' | 'intermediate' | 'advanced'
    expertiseLevels: Record<string, 'beginner' | 'intermediate' | 'advanced'>
  }
  message: string
}