/**
 * Profile Routes
 * User profile management: get, update, delete account
 */

import { Router } from 'express'
import { z } from 'zod'
import { asyncHandler } from '../middleware/errorHandler'
import { validateBody, validateParams } from '../middleware/validation'
import { authenticate, authorize } from '../middleware/auth'
import { ApiError } from '../middleware/errorHandler'
import prisma from '../config/database'

const router = Router()

// Validation schemas
const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  course: z.string().max(100).optional(),
  yearLevel: z.string().max(20).optional(),
  subjectsNeedHelp: z.string().optional(),
  goal: z.string().max(500).optional(),
})

const updateTutorProfileSchema = z.object({
  subjects: z.array(z.string()).min(1, 'At least one subject is required').optional(),
  expertise: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  expertiseLevels: z.record(z.string(), z.enum(['beginner', 'intermediate', 'advanced'])).optional(),
  about: z.string().max(2000).optional(),
  bio: z.string().max(2000).optional(),
  hourlyRate: z.number().min(0).max(500).optional(),
  isActive: z.boolean().optional(),
}).refine((data) => Object.keys(data).length > 0, {
  message: 'At least one field must be provided',
})

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z.string().min(8, 'Password must be at least 8 characters'),
  confirmPassword: z.string(),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
})

const deleteAccountSchema = z.object({
  password: z.string().min(1, 'Password is required for confirmation'),
  confirmDelete: z.literal(true, {
    errorMap: () => ({ message: 'You must confirm account deletion' }),
  }),
})

const profileParamsSchema = z.object({
  id: z.string().cuid(),
})

/**
 * GET /api/profile
 * Get current user's profile (with tutor profile if applicable)
 */
router.get('/', authenticate, asyncHandler(async (req, res) => {
  const userId = req.user!.id

  const user = await prisma.user.findUnique({
    where: { id: userId },
    include: {
      tutorProfile: {
        select: {
          id: true,
          subjects: true,
          expertise: true,
          expertiseLevels: true,
          about: true,
          bio: true,
          hourlyRate: true,
          rating: true,
          totalReviews: true,
          isActive: true,
          availability: true,
          createdAt: true,
        },
      },
    },
  })

  if (!user) {
    throw ApiError.notFound('User not found')
  }

  // Format response - User model doesn't have bio, only TutorProfile does
  const profile = {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    course: user.course,
    yearLevel: user.yearLevel,
    bio: user.tutorProfile?.bio || null, // bio comes from tutor profile
    subjectsNeedHelp: user.subjectsNeedHelp,
    goal: user.goal,
    isVerified: user.isVerified,
    createdAt: user.createdAt,
    tutorProfile: user.tutorProfile ? {
      ...user.tutorProfile,
      hourlyRate: user.tutorProfile.hourlyRate ? Number(user.tutorProfile.hourlyRate) : null,
    } : null,
  }

  res.json({ profile })
}))

/**
 * GET /api/profile/:id
 * Get public profile of another user (limited info)
 */
router.get('/:id', validateParams(profileParamsSchema), asyncHandler(async (req, res) => {
  const { id } = req.params

  const user = await prisma.user.findUnique({
    where: { id },
    include: {
      tutorProfile: {
        select: {
          subjects: true,
          expertise: true,
          about: true,
          bio: true,
          hourlyRate: true,
          rating: true,
          totalReviews: true,
          isActive: true,
        },
      },
    },
  })

  if (!user) {
    throw ApiError.notFound('User not found')
  }

  // Only return tutor profile if user is tutor/both and profile is active
  const isTutor = user.role === 'tutor' || user.role === 'both'
  const tutorProfile = isTutor && user.tutorProfile?.isActive ? {
    ...user.tutorProfile,
    hourlyRate: user.tutorProfile.hourlyRate ? Number(user.tutorProfile.hourlyRate) : null,
  } : null

  res.json({
    profile: {
      id: user.id,
      fullName: user.fullName,
      role: user.role,
      course: user.course,
      yearLevel: user.yearLevel,
      bio: user.tutorProfile?.bio || null, // bio comes from tutor profile
      createdAt: user.createdAt,
      tutorProfile,
    },
  })
}))

/**
 * PATCH /api/profile
 * Update current user's profile
 */
router.patch('/', authenticate, validateBody(updateProfileSchema), asyncHandler(async (req, res) => {
  const userId = req.user!.id
  const data = req.body

  const user = await prisma.user.update({
    where: { id: userId },
    data,
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      course: true,
      yearLevel: true,
      subjectsNeedHelp: true,
      goal: true,
      isVerified: true,
      createdAt: true,
    },
  })

  // Also get tutor profile for bio
  const tutorProfile = await prisma.tutorProfile.findUnique({
    where: { userId },
    select: { bio: true },
  })

  res.json({
    profile: {
      ...user,
      bio: tutorProfile?.bio || null,
    },
    message: 'Profile updated successfully',
  })
}))

/**
 * PATCH /api/profile/tutor
 * Update tutor profile (tutor/both only)
 */
router.patch('/tutor', authenticate, authorize('tutor', 'both'), validateBody(updateTutorProfileSchema), asyncHandler(async (req, res) => {
  const userId = req.user!.id
  const data = req.body

  // Check if tutor profile exists
  const existingProfile = await prisma.tutorProfile.findUnique({
    where: { userId },
    select: { id: true },
  })

  if (!existingProfile) {
    throw ApiError.notFound('Tutor profile not found. Complete tutor registration first.')
  }

  // Update tutor profile
  const updatedProfile = await prisma.tutorProfile.update({
    where: { userId },
    data: {
      ...data,
      hourlyRate: data.hourlyRate !== undefined ? data.hourlyRate : undefined,
    },
    select: {
      id: true,
      subjects: true,
      expertise: true,
      expertiseLevels: true,
      about: true,
      bio: true,
      hourlyRate: true,
      rating: true,
      totalReviews: true,
      isActive: true,
      availability: true,
      createdAt: true,
    },
  })

  res.json({
    tutorProfile: {
      ...updatedProfile,
      hourlyRate: updatedProfile.hourlyRate ? Number(updatedProfile.hourlyRate) : null,
    },
    message: 'Tutor profile updated successfully',
  })
}))

/**
 * POST /api/profile/tutor
 * Create tutor profile (for users upgrading to tutor/both)
 */
router.post('/tutor', authenticate, authorize('seeker', 'both'), validateBody(z.object({
  subjects: z.array(z.string()).min(1, 'At least one subject is required'),
  expertise: z.enum(['beginner', 'intermediate', 'advanced']),
  expertiseLevels: z.record(z.string(), z.enum(['beginner', 'intermediate', 'advanced'])).optional(),
  about: z.string().max(2000).optional(),
  bio: z.string().max(2000).optional(),
  hourlyRate: z.number().min(0).max(500),
  isActive: z.boolean().optional(),
})), asyncHandler(async (req, res) => {
  const userId = req.user!.id
  const data = req.body

  // Check if tutor profile already exists
  const existingProfile = await prisma.tutorProfile.findUnique({
    where: { userId },
    select: { id: true },
  })

  if (existingProfile) {
    throw ApiError.conflict('Tutor profile already exists. Use PATCH to update.')
  }

  // Create tutor profile
  const tutorProfile = await prisma.tutorProfile.create({
    data: {
      userId,
      subjects: data.subjects,
      expertise: data.expertise,
      expertiseLevels: data.expertiseLevels || {},
      about: data.about,
      bio: data.bio,
      hourlyRate: data.hourlyRate,
      isActive: data.isActive ?? true,
      availability: {
        monday: { morning: false, afternoon: false, evening: false },
        tuesday: { morning: false, afternoon: false, evening: false },
        wednesday: { morning: false, afternoon: false, evening: false },
        thursday: { morning: false, afternoon: false, evening: false },
        friday: { morning: false, afternoon: false, evening: false },
        saturday: { morning: false, afternoon: false, evening: false },
        sunday: { morning: false, afternoon: false, evening: false },
      },
    },
    select: {
      id: true,
      subjects: true,
      expertise: true,
      expertiseLevels: true,
      about: true,
      bio: true,
      hourlyRate: true,
      rating: true,
      totalReviews: true,
      isActive: true,
      availability: true,
      createdAt: true,
    },
  })

  // Update user role to 'both' if they were 'seeker'
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { role: true },
  })

  if (user?.role === 'seeker') {
    await prisma.user.update({
      where: { id: userId },
      data: { role: 'both' },
    })
  }

  res.status(201).json({
    tutorProfile: {
      ...tutorProfile,
      hourlyRate: tutorProfile.hourlyRate ? Number(tutorProfile.hourlyRate) : null,
    },
    message: 'Tutor profile created successfully',
  })
}))

/**
 * POST /api/profile/change-password
 * Change user password
 */
router.post('/change-password', authenticate, validateBody(changePasswordSchema), asyncHandler(async (req, res) => {
  const userId = req.user!.id
  const { currentPassword, newPassword } = req.body

  // Get user with password hash
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true },
  })

  if (!user) {
    throw ApiError.notFound('User not found')
  }

  // Verify current password
  const bcrypt = await import('bcryptjs')
  const isValid = await bcrypt.compare(currentPassword, user.passwordHash)

  if (!isValid) {
    throw ApiError.badRequest('Current password is incorrect')
  }

  // Hash new password
  const passwordHash = await bcrypt.hash(newPassword, 12)

  // Update password
  await prisma.user.update({
    where: { id: userId },
    data: { passwordHash },
  })

  // TODO: Invalidate all refresh tokens for security

  res.json({ message: 'Password changed successfully. Please log in again.' })
}))

/**
 * DELETE /api/profile
 * Delete user account (with password confirmation)
 */
router.delete('/', authenticate, validateBody(deleteAccountSchema), asyncHandler(async (req, res) => {
  const userId = req.user!.id
  const { password } = req.body

  // Get user with password hash
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, passwordHash: true, email: true },
  })

  if (!user) {
    throw ApiError.notFound('User not found')
  }

  // Verify password
  const bcrypt = await import('bcryptjs')
  const isValid = await bcrypt.compare(password, user.passwordHash)

  if (!isValid) {
    throw ApiError.badRequest('Password is incorrect')
  }

  // Delete user (cascade will handle related records)
  await prisma.user.delete({ where: { id: userId } })

  // TODO: Invalidate refresh tokens

  res.json({ message: 'Account deleted successfully' })
}))

/**
 * GET /api/profile/stats/summary
 * Get user dashboard statistics
 */
router.get('/stats/summary', authenticate, asyncHandler(async (req, res) => {
  const userId = req.user!.id
  const userRole = req.user!.role

  const stats: any = {}

  if (userRole === 'seeker' || userRole === 'both') {
    const [
      totalSessions,
      upcomingSessions,
      completedSessions,
      pendingRequests,
    ] = await Promise.all([
      prisma.session.count({ where: { studentId: userId } }),
      prisma.session.count({ where: { studentId: userId, status: { in: ['PENDING', 'ACCEPTED'] }, scheduledAt: { gte: new Date() } } }),
      prisma.session.count({ where: { studentId: userId, status: 'COMPLETED' } }),
      prisma.session.count({ where: { studentId: userId, status: 'PENDING' } }),
    ])

    stats.student = {
      totalSessions,
      upcomingSessions,
      completedSessions,
      pendingRequests,
    }
  }

  if (userRole === 'tutor' || userRole === 'both') {
    const [
      totalSessions,
      pendingRequests,
      acceptedSessions,
      completedSessions,
      avgRating,
    ] = await Promise.all([
      prisma.session.count({ where: { tutorId: userId } }),
      prisma.session.count({ where: { tutorId: userId, status: 'PENDING' } }),
      prisma.session.count({ where: { tutorId: userId, status: 'ACCEPTED' } }),
      prisma.session.count({ where: { tutorId: userId, status: 'COMPLETED' } }),
      prisma.tutorProfile.findUnique({
        where: { userId },
        select: { rating: true, totalReviews: true },
      }),
    ])

    stats.tutor = {
      totalSessions,
      pendingRequests,
      acceptedSessions,
      completedSessions,
      totalEarnings: 0,
      avgRating: avgRating?.rating || 0,
      totalReviews: avgRating?.totalReviews || 0,
    }
  }

  res.json({ stats })
}))

export { router as profileRoutes }