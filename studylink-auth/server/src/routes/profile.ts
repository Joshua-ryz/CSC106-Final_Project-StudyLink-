/**
 * Profile Routes
 * User profile management: get, update, delete account
 */

import { Router } from 'express'
import multer from 'multer'
import { z } from 'zod'
import { asyncHandler } from '../middleware/errorHandler'
import { validateBody, validateParams } from '../middleware/validation'
import { authenticate, authorize } from '../middleware/auth'
import { ApiError } from '../middleware/errorHandler'
import prisma from '../config/database'
import { env, isProduction } from '../config/env'
import path from 'path'
import fs from 'fs'

const router = Router()

/**
 * Storage configuration
 * - Supabase Storage: used in production (requires @supabase/supabase-js)
 * - Local filesystem: development only (ephemeral on Render)
 *
 * Set UPLOAD_STORAGE=supabase and configure SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY
 * to enable Supabase Storage. In production, Supabase is REQUIRED.
 */
const UPLOAD_STORAGE = process.env.UPLOAD_STORAGE || (isProduction ? 'supabase' : 'local')
const SUPABASE_URL = process.env.SUPABASE_URL
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY
const SUPABASE_BUCKET = process.env.SUPABASE_BUCKET || 'avatars'

// Local upload directory (development only) - NOT used in production
const uploadDir = path.join(process.cwd(), 'uploads')
if (!isProduction && !fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true })
}

// Validation schemas
const updateProfileSchema = z.object({
  fullName: z.string().min(2).max(100).optional(),
  course: z.string().max(100).optional(),
  yearLevel: z.string().max(20).optional(),
  learningGoal: z.string().max(500).optional(),
  bio: z.string().max(2000).optional(),
  college: z.string().optional(),
})

const updateTutorProfileSchema = z.object({
  // Frontend sends 'bio' (alias for description) and 'expertise' (overall level for new subjects)
  bio: z.string().max(500).optional(),
  description: z.string().max(2000).optional(), // backward compatibility
  isVisible: z.boolean().optional(),
  subjects: z.array(z.string().max(100)).max(10).optional(), // subject_name is VARCHAR(100) in DB
  expertise: z.enum(['beginner', 'intermediate', 'advanced']).optional(), // overall level for new subjects
  expertiseLevels: z.record(z.enum(['beginner', 'intermediate', 'advanced'])).optional(),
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
  id: z.string().regex(/^\d+$/, 'Invalid user ID'),
})

// Use memory storage for Supabase upload (file buffer available in req.file.buffer)
// Falls back to disk storage only for local development if needed
const storage = multer.memoryStorage()

const fileFilter = (_req: Express.Request, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  const allowedMimes = ['image/jpeg', 'image/png', 'image/webp']
  if (allowedMimes.includes(file.mimetype)) {
    cb(null, true)
  } else {
    cb(new Error('Invalid file type. Only JPG, PNG, and WebP are allowed.'))
  }
}

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB max
  },
})

/**
 * Helper: Split full name into first and last name
 */
function splitFullName(fullName: string): { firstName: string; lastName: string } {
  const trimmed = fullName.trim()
  const parts = trimmed.split(/\s+/)
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: '' }
  }
  return {
    firstName: parts[0],
    lastName: parts.slice(1).join(' '),
  }
}

/**
 * Helper: Extract college code from display string
 * e.g., "CCIS - College of Computing and Information Sciences" -> "CCIS"
 */
function extractCollegeCode(collegeDisplay: string): string | null {
  const match = collegeDisplay.match(/^([A-Z]+)\s*-\s*/)
  return match ? match[1] : null
}

/**
 * GET /api/profile
 * Get current user's profile (with tutor profile if applicable)
 */
router.get('/', authenticate, asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)

  const user = await prisma.user.findUnique({
    where: { user_id: userId },
    include: {
      user_profiles: {
        select: {
          first_name: true,
          last_name: true,
          program: true,
          year_level: true,
          learning_goal: true,
          bio: true,
          profile_picture: true,
          college_id: true,
          colleges: {
            select: { college_code: true, college_name: true },
          },
        },
      },
      tutor_profiles: {
        select: {
          tutor_profile_id: true,
          description: true,
          is_visible: true,
          created_at: true,
          reviews: {
            select: { rating: true },
          },
          tutor_subjects: {
            include: {
              subjects: { select: { subject_name: true } },
            },
          },
        },
      },
      tutee_subjects: {
        include: {
          subjects: { select: { subject_name: true } },
        },
      },
    },
  })

  if (!user) {
    throw ApiError.notFound('User not found')
  }

  // Determine role
  let role: string
  if (user.is_tutor && user.is_tutee) role = 'both'
  else if (user.is_tutor) role = 'tutor'
  else role = 'seeker'

  const profile = user.user_profiles
  const tutorProfile = user.tutor_profiles

  // Get tutor subjects from included data with expertise
  const tutorSubjectsData = tutorProfile?.tutor_subjects.map((ts: any) => ({
    subject: ts.subjects.subject_name,
    teachesBeginner: ts.teaches_beginner,
    teachesIntermediate: ts.teaches_intermediate,
    teachesAdvanced: ts.teaches_advanced,
    expertiseNotes: ts.expertise_notes,
  })) || []

  const tutorSubjects = tutorSubjectsData.map((s: any) => s.subject)

  // Build per-subject expertise levels object
  const expertiseLevels: Record<string, 'beginner' | 'intermediate' | 'advanced'> = {}
  tutorSubjectsData.forEach((s: any) => {
    if (s.teachesAdvanced) expertiseLevels[s.subject] = 'advanced'
    else if (s.teachesIntermediate) expertiseLevels[s.subject] = 'intermediate'
    else if (s.teachesBeginner) expertiseLevels[s.subject] = 'beginner'
  })

  // Determine overall expertise (highest across all subjects)
  let overallExpertise: 'beginner' | 'intermediate' | 'advanced' = 'intermediate'
  if (tutorSubjectsData.some((s: any) => s.teachesAdvanced)) overallExpertise = 'advanced'
  else if (tutorSubjectsData.some((s: any) => s.teachesIntermediate)) overallExpertise = 'intermediate'
  else if (tutorSubjectsData.some((s: any) => s.teachesBeginner)) overallExpertise = 'beginner'

  // Get student subjects
  const studentSubjects = user.tutee_subjects.map(ts => ts.subjects.subject_name)

  // Format response
  const collegeDisplay = profile?.colleges
    ? `${profile.colleges.college_code} - ${profile.colleges.college_name}`
    : ''

  // Calculate rating from reviews
  const reviews = tutorProfile?.reviews || []
  const avgRating = reviews.length > 0
    ? reviews.reduce((sum: number, r: { rating: number }) => sum + r.rating, 0) / reviews.length
    : 0

  res.json({
    profile: {
      id: String(user.user_id),
      email: user.email,
      fullName: profile ? `${profile.first_name} ${profile.last_name}`.trim() : '',
      role,
      course: profile?.program || '',
      yearLevel: profile?.year_level?.toString() || '',
      college: collegeDisplay,
      learningGoal: profile?.learning_goal || '',
      bio: profile?.bio || null,
      subjectsNeedHelp: studentSubjects.join(', '),
      subjectsCanTutor: tutorSubjects.join(', '),
      isVerified: !!user.email_verified_at,
      createdAt: user.created_at,
      profilePicture: profile?.profile_picture || null,
      tutorProfile: tutorProfile ? {
        id: String(tutorProfile.tutor_profile_id),
        description: tutorProfile.description,
        isVisible: tutorProfile.is_visible,
        rating: avgRating,
        totalReviews: reviews.length,
        subjects: tutorSubjects,
        expertise: overallExpertise,
        expertiseLevels,
        about: tutorProfile.description,
        bio: tutorProfile.description,
        hourlyRate: 0,
        isActive: tutorProfile.is_visible,
        availability: {}, // Will be populated separately if needed
        createdAt: tutorProfile.created_at,
      } : null,
    },
  })
}))

/**
 * GET /api/profile/:id
 * Get public profile of another user (limited info)
 */
router.get('/:id', validateParams(profileParamsSchema), asyncHandler(async (req, res) => {
  const { id } = req.params
  const userId = parseInt(id, 10)

  const user = await prisma.user.findUnique({
    where: { user_id: userId },
    include: {
      user_profiles: {
        select: {
          first_name: true,
          last_name: true,
          program: true,
          year_level: true,
          bio: true,
          college_id: true,
          profile_picture: true,
          colleges: {
            select: { college_code: true, college_name: true },
          },
        },
      },
      tutor_profiles: {
        select: {
          tutor_profile_id: true,
          description: true,
          is_visible: true,
          reviews: {
            select: { rating: true },
          },
        },
      },
    },
  })

  if (!user) {
    throw ApiError.notFound('User not found')
  }

  // Determine role
  let role: string
  if (user.is_tutor && user.is_tutee) role = 'both'
  else if (user.is_tutor) role = 'tutor'
  else role = 'seeker'

  const profile = user.user_profiles
  const tutorProfile = user.tutor_profiles

  // Only return tutor profile if user is tutor/both and profile is active
  const isTutor = user.is_tutor || (user.is_tutor && user.is_tutee)
  const collegeDisplay = profile?.colleges
    ? `${profile.colleges.college_code} - ${profile.colleges.college_name}`
    : ''

  const publicTutorProfile = isTutor && tutorProfile?.is_visible ? {
    ...tutorProfile,
    rating: tutorProfile.reviews.length > 0
      ? tutorProfile.reviews.reduce((sum, r) => sum + r.rating, 0) / tutorProfile.reviews.length
      : 0,
    totalReviews: tutorProfile.reviews.length,
  } : null

  res.json({
    profile: {
      id: String(user.user_id),
      fullName: profile ? `${profile.first_name} ${profile.last_name}`.trim() : '',
      role,
      course: profile?.program || '',
      yearLevel: profile?.year_level?.toString() || '',
      college: collegeDisplay,
      bio: profile?.bio || null,
      createdAt: user.created_at,
      profilePicture: profile?.profile_picture || null,
      tutorProfile: publicTutorProfile,
    },
  })
}))

/**
 * PATCH /api/profile
 * Update current user's profile
 * Accepts multipart/form-data for avatar upload (field: 'photo')
 */
router.patch('/', authenticate, upload.single('photo'), validateBody(updateProfileSchema), asyncHandler(async (req, res) => {
  console.log('[PROFILE UPDATE HIT v2]', {
    file: req.file?.originalname,
    fileSize: req.file?.size,
    bodyKeys: Object.keys(req.body),
    hasPhoto: !!req.file,
  })
  const userId = parseInt(req.user!.id, 10)
  const data = req.body

  // Find college_id if college provided
  let collegeId: number | null = null
  if (data.college) {
    const collegeCode = extractCollegeCode(data.college)
    if (collegeCode) {
      const collegeRecord = await prisma.colleges.findUnique({
        where: { college_code: collegeCode },
        select: { college_id: true },
      })
      if (collegeRecord) {
        collegeId = collegeRecord.college_id
      }
    }
  }

  // Split fullName if provided
  let firstName: string | undefined
  let lastName: string | undefined
  if (data.fullName) {
    const split = splitFullName(data.fullName)
    firstName = split.firstName
    lastName = split.lastName
  }

  // Parse yearLevel to number
  const yearLevel = data.yearLevel ? parseInt(data.yearLevel, 10) : undefined

  // Update user profile
  let updatedProfile = await prisma.user_profiles.update({
    where: { user_id: userId },
    data: {
      ...(firstName !== undefined && { first_name: firstName }),
      ...(lastName !== undefined && { last_name: lastName }),
      ...(data.course && { program: data.course }),
      ...(yearLevel !== undefined && { year_level: yearLevel }),
      ...(data.learningGoal !== undefined && { learning_goal: data.learningGoal }),
      ...(data.bio !== undefined && { bio: data.bio }),
      ...(collegeId !== null && { college_id: collegeId }),
    },
    select: {
      first_name: true,
      last_name: true,
      program: true,
      year_level: true,
      learning_goal: true,
      bio: true,
      college_id: true,
      profile_picture: true,
      colleges: {
        select: { college_code: true, college_name: true },
      },
    },
  })

  // If photo uploaded as part of multipart request, upload and update profile picture
  if (req.file) {
    let fileUrl: string

    if (UPLOAD_STORAGE === 'supabase' && SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
      const { createClient } = await import('@supabase/supabase-js')
      const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

      const ext = req.file.mimetype === 'image/png' ? '.png' : '.webp'
      const fileName = `${userId}/${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`
      const filePath = `avatars/${fileName}`

      const { error: uploadError } = await supabase.storage
        .from(SUPABASE_BUCKET)
        .upload(filePath, req.file.buffer, {
          contentType: req.file.mimetype,
          upsert: false,
        })

      if (uploadError) {
        throw ApiError.internal('Failed to upload to Supabase Storage: ' + uploadError.message)
      }

      const { data: { publicUrl } } = supabase.storage
        .from(SUPABASE_BUCKET)
        .getPublicUrl(filePath)

      fileUrl = publicUrl
    } else if (isProduction) {
      // Production requires Supabase Storage - local filesystem is ephemeral on Render
      throw ApiError.internal('Avatar upload requires Supabase Storage. Set UPLOAD_STORAGE=supabase and configure SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.')
    } else {
      // Development only: local filesystem fallback
      const fileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(req.file.originalname).toLowerCase()}`
      const filePath = path.join(uploadDir, fileName)
      fs.writeFileSync(filePath, req.file.buffer)
      fileUrl = `/uploads/${fileName}`
      console.warn('[Profile] Using local filesystem for avatar (development only). Configure Supabase for production.')
    }

    updatedProfile = await prisma.user_profiles.update({
      where: { user_id: userId },
      data: { profile_picture: fileUrl },
      select: {
        first_name: true,
        last_name: true,
        program: true,
        year_level: true,
        learning_goal: true,
        bio: true,
        college_id: true,
        profile_picture: true,
        colleges: {
          select: { college_code: true, college_name: true },
        },
      },
    })
  }

  const collegeDisplay = updatedProfile.colleges
    ? `${updatedProfile.colleges.college_code} - ${updatedProfile.colleges.college_name}`
    : ''

  res.json({
    profile: {
      firstName: updatedProfile.first_name,
      lastName: updatedProfile.last_name,
      fullName: `${updatedProfile.first_name} ${updatedProfile.last_name}`.trim(),
      course: updatedProfile.program,
      yearLevel: updatedProfile.year_level?.toString() || '',
      college: collegeDisplay,
      learningGoal: updatedProfile.learning_goal,
      bio: updatedProfile.bio,
      tutorBio: updatedProfile.bio,
      profilePicture: updatedProfile.profile_picture,
    },
    message: 'Profile updated successfully',
  })
}))

/**
 * PATCH /api/profile/tutor
 * Update tutor profile (tutor/both only)
 * Accepts multipart/form-data for avatar upload (field: 'photo')
 */
router.patch('/tutor', authenticate, authorize('tutor', 'both'), upload.single('photo'), validateBody(updateTutorProfileSchema), asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)
  const data = req.body

  try {
    // Check if tutor profile exists
    const existingProfile = await prisma.tutorProfile.findUnique({
      where: { user_id: userId },
      select: { tutor_profile_id: true },
    })

    if (!existingProfile) {
      throw ApiError.notFound('Tutor profile not found. Complete tutor registration first.')
    }

    // Map bio -> description for Prisma (bio is the frontend field name)
    const description = data.bio !== undefined ? data.bio : data.description

    // Update tutor profile description/visibility
    const updatedProfile = await prisma.tutorProfile.update({
      where: { user_id: userId },
      data: {
        ...(description !== undefined && { description }),
        ...(data.isVisible !== undefined && { is_visible: data.isVisible }),
      },
      select: {
        tutor_profile_id: true,
        description: true,
        is_visible: true,
        created_at: true,
      },
    })

    // Update tutor_subjects if subjects provided
    if (data.subjects && Array.isArray(data.subjects)) {
      const expertiseLevels = data.expertiseLevels || {}
      // Use overall expertise as default for new subjects (if not specified per-subject)
      const defaultExpertise = data.expertise || 'intermediate'

      // Get current tutor_subjects to know which to delete
      const currentSubjects = await prisma.tutor_subjects.findMany({
        where: { tutor_profile_id: existingProfile.tutor_profile_id },
        select: { subject_id: true, tutor_subject_id: true },
      })

      const currentSubjectIds = new Set(currentSubjects.map(s => s.subject_id))

      // Find or create subjects and build new subject IDs
      const newSubjectIds = new Set<number>()
      for (const subjectName of data.subjects) {
        const trimmed = subjectName.trim().slice(0, 50)
        if (!trimmed) continue

        // Find existing subject case-insensitively, create if not found
        let subject = await prisma.subjects.findFirst({
          where: { subject_name: { equals: trimmed, mode: 'insensitive' } },
        })
        if (!subject) {
          subject = await prisma.subjects.create({
            data: { subject_name: trimmed, is_custom: true, is_active: true },
          })
        }
        newSubjectIds.add(subject.subject_id)

        // Upsert tutor_subject with expertise
        // Priority: per-subject expertiseLevels > overall expertise > default 'intermediate'
        // Match expertiseLevels keys case-insensitively
        const expertiseKey = Object.keys(expertiseLevels).find(
          (k) => k.toLowerCase() === trimmed.toLowerCase()
        )
        const expertise = expertiseKey ? expertiseLevels[expertiseKey] : defaultExpertise
        await prisma.tutor_subjects.upsert({
          where: {
            tutor_profile_id_subject_id: {
              tutor_profile_id: existingProfile.tutor_profile_id,
              subject_id: subject.subject_id,
            },
          },
          update: {
            teaches_beginner: expertise === 'beginner' || expertise === 'intermediate' || expertise === 'advanced',
            teaches_intermediate: expertise === 'intermediate' || expertise === 'advanced',
            teaches_advanced: expertise === 'advanced',
          },
          create: {
            tutor_profile_id: existingProfile.tutor_profile_id,
            subject_id: subject.subject_id,
            teaches_beginner: expertise === 'beginner' || expertise === 'intermediate' || expertise === 'advanced',
            teaches_intermediate: expertise === 'intermediate' || expertise === 'advanced',
            teaches_advanced: expertise === 'advanced',
          },
        })
      }

      // Delete tutor_subjects that are no longer in the list
      const subjectsToDelete = currentSubjects.filter(s => !newSubjectIds.has(s.subject_id))
      if (subjectsToDelete.length > 0) {
        await prisma.tutor_subjects.deleteMany({
          where: {
            tutor_subject_id: { in: subjectsToDelete.map(s => s.tutor_subject_id) },
          },
        })
      }
    }

    // Return updated tutor profile with subjects and expertise
    const tutorProfileWithSubjects = await prisma.tutorProfile.findUnique({
      where: { tutor_profile_id: updatedProfile.tutor_profile_id },
      include: {
        tutor_subjects: {
          include: { subjects: { select: { subject_name: true } } },
        },
      },
    })

    const subjectsData = tutorProfileWithSubjects?.tutor_subjects.map((ts: any) => ({
      subject: ts.subjects.subject_name,
      teachesBeginner: ts.teaches_beginner,
      teachesIntermediate: ts.teaches_intermediate,
      teachesAdvanced: ts.teaches_advanced,
    })) || []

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
      tutorProfile: {
        id: String(updatedProfile.tutor_profile_id),
        description: updatedProfile.description,
        isVisible: updatedProfile.is_visible,
        subjects,
        expertise: overallExpertise,
        expertiseLevels,
      },
      message: 'Tutor profile updated successfully',
    })
  } catch (error) {
    console.error('[PATCH /api/profile/tutor] Error:', {
      message: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
      code: (error as any)?.code,
      meta: (error as any)?.meta,
      body: req.body,
      userId,
    })
    throw error
  }
}))

/**
 * POST /api/profile/tutor
 * Create tutor profile (for users upgrading to tutor/both)
 */
router.post('/tutor', authenticate, authorize('seeker', 'both'), validateBody(z.object({
  description: z.string().max(2000).optional(),
  isVisible: z.boolean().optional(),
})), asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)
  const data = req.body

  // Check if tutor profile already exists
  const existingProfile = await prisma.tutorProfile.findUnique({
    where: { user_id: userId },
    select: { tutor_profile_id: true },
  })

  if (existingProfile) {
    throw ApiError.conflict('Tutor profile already exists. Use PATCH to update.')
  }

  // Create tutor profile
  const tutorProfile = await prisma.tutorProfile.create({
    data: {
      user_id: userId,
      description: data.description,
      is_visible: data.isVisible ?? true,
    },
    select: {
      tutor_profile_id: true,
      description: true,
      is_visible: true,
      created_at: true,
    },
  })

  // Update user to have is_tutor = true
  await prisma.user.update({
    where: { user_id: userId },
    data: { is_tutor: true },
  })

  res.status(201).json({
    tutorProfile: {
      id: String(tutorProfile.tutor_profile_id),
      description: tutorProfile.description,
      isVisible: tutorProfile.is_visible,
    },
    message: 'Tutor profile created successfully',
  })
}))

/**
 * POST /api/profile/change-password
 * Change user password
 */
router.post('/change-password', authenticate, validateBody(changePasswordSchema), asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)
  const { currentPassword, newPassword } = req.body

  // Get user with password hash
  const user = await prisma.user.findUnique({
    where: { user_id: userId },
    select: { user_id: true, password_hash: true },
  })

  if (!user) {
    throw ApiError.notFound('User not found')
  }

  // Verify current password
  const bcrypt = await import('bcryptjs')
  const isValid = await bcrypt.compare(currentPassword, user.password_hash)

  if (!isValid) {
    throw ApiError.badRequest('Current password is incorrect')
  }

  // Hash new password
  const passwordHash = await bcrypt.hash(newPassword, 12)

  // Update password
  await prisma.user.update({
    where: { user_id: userId },
    data: { password_hash: passwordHash },
  })

  // Revoke all refresh tokens for security
  await prisma.refreshToken.updateMany({
    where: { user_id: userId },
    data: { revoked_at: new Date() },
  })

  res.json({ message: 'Password changed successfully. Please log in again.' })
}))

/**
 * DELETE /api/profile
 * Delete user account (with password confirmation)
 */
router.delete('/', authenticate, validateBody(deleteAccountSchema), asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)
  const { password } = req.body

  // Get user with password hash
  const user = await prisma.user.findUnique({
    where: { user_id: userId },
    select: { user_id: true, password_hash: true, email: true },
  })

  if (!user) {
    throw ApiError.notFound('User not found')
  }

  // Verify password
  const bcrypt = await import('bcryptjs')
  const isValid = await bcrypt.compare(password, user.password_hash)

  if (!isValid) {
    throw ApiError.badRequest('Password is incorrect')
  }

  // Delete user (cascade will handle related records)
  await prisma.user.delete({ where: { user_id: userId } })

  res.json({ message: 'Account deleted successfully' })
}))

/**
 * GET /api/profile/stats/summary
 * Get user dashboard statistics
 */
router.get('/stats/summary', authenticate, asyncHandler(async (req, res) => {
  const startTime = Date.now()
  const userId = parseInt(req.user!.id, 10)
  const userRole = req.user!.role

  console.log(`[DashboardStats] User ${userId} (${userRole}) requesting dashboard stats`)

  try {
    const user = await prisma.user.findUnique({
      where: { user_id: userId },
      select: { is_tutee: true, is_tutor: true },
    })

    if (!user) {
      console.warn(`[DashboardStats] User ${userId} not found`)
      throw ApiError.notFound('User not found')
    }

    const stats: any = {}

    // Fetch tutor profile if user is tutor
    let tutorProfile = null
    if (user.is_tutor) {
      tutorProfile = await prisma.tutorProfile.findUnique({
        where: { user_id: userId },
        select: { tutor_profile_id: true },
      })
    }

    // Combined completed sessions count (student + tutor)
    let completedSessionsStudent = 0
    let completedSessionsTutor = 0
    let completedSessionsTotal = 0

    if (user.is_tutee) {
      completedSessionsStudent = await prisma.tutoring_requests.count({
        where: { student_id: userId, status: 'Completed' },
      })
    }

    if (user.is_tutor && tutorProfile) {
      completedSessionsTutor = await prisma.tutoring_requests.count({
        where: { tutor_profile_id: tutorProfile.tutor_profile_id, status: 'Completed' },
      })
    }

    completedSessionsTotal = completedSessionsStudent + completedSessionsTutor

    if (user.is_tutee) {
      const [
        totalSessions,
        upcomingSessions,
        pendingRequests,
      ] = await Promise.all([
        prisma.tutoring_requests.count({ where: { student_id: userId } }),
        prisma.tutoring_requests.count({
          where: {
            student_id: userId,
            status: { in: ['Pending', 'Accepted'] },
            preferred_date: { gte: new Date() },
          },
        }),
        prisma.tutoring_requests.count({ where: { student_id: userId, status: 'Pending' } }),
      ])

      stats.student = {
        totalSessions,
        upcomingSessions,
        completedSessions: completedSessionsTotal, // Combined completed sessions
        pendingRequests,
      }
    }

    if (user.is_tutor && tutorProfile) {
      const [
        totalSessions,
        pendingRequests,
        acceptedSessions,
        // Use the already fetched completedSessionsTutor
        avgRatingResult,
      ] = await Promise.all([
        prisma.tutoring_requests.count({ where: { tutor_profile_id: tutorProfile.tutor_profile_id } }),
        prisma.tutoring_requests.count({ where: { tutor_profile_id: tutorProfile.tutor_profile_id, status: 'Pending' } }),
        prisma.tutoring_requests.count({ where: { tutor_profile_id: tutorProfile.tutor_profile_id, status: 'Accepted' } }),
        // Filter out hidden reviews
        prisma.reviews.aggregate({
          where: {
            tutor_profile_id: tutorProfile.tutor_profile_id,
            is_hidden: false,
          },
          _avg: { rating: true },
          _count: { rating: true },
        }),
      ])

      const avgRating = avgRatingResult._avg.rating
      const totalReviews = avgRatingResult._count.rating

      stats.tutor = {
        totalSessions,
        pendingRequests,
        acceptedSessions,
        completedSessions: completedSessionsTotal, // Combined completed sessions
        totalEarnings: 0,
        avgRating: avgRating || 0,
        totalReviews,
        hasRatings: totalReviews > 0,
      }
    } else if (user.is_tutor) {
      console.warn(`[DashboardStats] User ${userId} is tutor but has no tutor profile`)
      stats.tutor = {
        totalSessions: 0,
        pendingRequests: 0,
        acceptedSessions: 0,
        completedSessions: completedSessionsTotal,
        totalEarnings: 0,
        avgRating: 0,
        totalReviews: 0,
        hasRatings: false,
      }
    }

    const duration = Date.now() - startTime
    console.log(`[DashboardStats] User ${userId} dashboard stats completed in ${duration}ms`, {
      hasStudentStats: !!stats.student,
      hasTutorStats: !!stats.tutor,
    })

    res.json({ stats })
  } catch (error) {
    // Log the real error for debugging
    console.error('[DashboardStats] Error:', {
      route: '/api/profile/stats/summary',
      userId,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    })
    // Return safe fallback instead of 500
    res.json({
      stats: {
        student: userRole === 'seeker' || userRole === 'both' ? {
          totalSessions: 0,
          upcomingSessions: 0,
          completedSessions: 0,
          pendingRequests: 0,
        } : undefined,
        tutor: userRole === 'tutor' || userRole === 'both' ? {
          totalSessions: 0,
          pendingRequests: 0,
          acceptedSessions: 0,
          completedSessions: 0,
          totalEarnings: 0,
          avgRating: 0,
          totalReviews: 0,
        } : undefined,
      },
    })
  }
}))

/**
 * POST /api/profile/upload-photo
 * Upload profile picture
 * Supabase Storage required in production; local filesystem dev-only fallback
 */
router.post('/upload-photo', authenticate, upload.single('photo'), asyncHandler(async (req, res) => {
  if (!req.file) {
    throw ApiError.badRequest('No file uploaded')
  }

  const userId = parseInt(req.user!.id, 10)

  let fileUrl: string

  if (UPLOAD_STORAGE === 'supabase' && SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
    // Upload to Supabase Storage
    const { createClient } = await import('@supabase/supabase-js')
    const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

    // Convert to webp for consistency (extension from mimetype)
    const ext = req.file.mimetype === 'image/png' ? '.png' : '.webp'
    const fileName = `${userId}/${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`
    const filePath = `avatars/${fileName}`

    const { error: uploadError } = await supabase.storage
      .from(SUPABASE_BUCKET)
      .upload(filePath, req.file.buffer, {
        contentType: req.file.mimetype,
        upsert: false,
      })

    if (uploadError) {
      throw ApiError.internal('Failed to upload to Supabase Storage: ' + uploadError.message)
    }

    // Get public URL
    const { data: { publicUrl } } = supabase.storage
      .from(SUPABASE_BUCKET)
      .getPublicUrl(filePath)

    fileUrl = publicUrl
  } else if (isProduction) {
    // Production requires Supabase Storage - local filesystem is ephemeral on Render
    throw ApiError.internal('Avatar upload requires Supabase Storage. Set UPLOAD_STORAGE=supabase and configure SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY.')
  } else {
    // Development only: local filesystem fallback
    const fileName = `${Date.now()}-${Math.round(Math.random() * 1e9)}${path.extname(req.file.originalname).toLowerCase()}`
    const filePath = path.join(uploadDir, fileName)
    fs.writeFileSync(filePath, req.file.buffer)
    fileUrl = `/uploads/${fileName}`
    console.warn('[Profile] Using local filesystem for avatar (development only). Configure Supabase for production.')
  }

  // Update user profile with photo URL
  const updatedProfile = await prisma.user_profiles.update({
    where: { user_id: userId },
    data: { profile_picture: fileUrl },
    select: { profile_picture: true },
  })

  res.json({
    profilePicture: updatedProfile.profile_picture,
    message: 'Profile picture updated successfully',
  })
}))

/**
 * DELETE /api/profile/photo
 * Remove profile picture
 */
router.delete('/photo', authenticate, asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)

  // Get current profile picture URL before clearing
  const currentProfile = await prisma.user_profiles.findUnique({
    where: { user_id: userId },
    select: { profile_picture: true },
  })

  // Delete from Supabase Storage if it's a Supabase URL
  if (currentProfile?.profile_picture && UPLOAD_STORAGE === 'supabase' && SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY) {
    try {
      const { createClient } = await import('@supabase/supabase-js')
      const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY)

      // Extract file path from public URL
      // URL format: https://<project>.supabase.co/storage/v1/object/public/avatars/<filePath>
      const url = new URL(currentProfile.profile_picture)
      const pathParts = url.pathname.split('/')
      const bucketIndex = pathParts.indexOf('public')
      if (bucketIndex !== -1 && bucketIndex + 2 < pathParts.length) {
        const filePath = pathParts.slice(bucketIndex + 2).join('/')
        await supabase.storage.from(SUPABASE_BUCKET).remove([filePath])
      }
    } catch (storageError) {
      // Log but don't fail - the DB update should still happen
      console.warn('Failed to delete avatar from Supabase Storage:', storageError)
    }
  }

  // Update user profile to remove photo URL
  const updatedProfile = await prisma.user_profiles.update({
    where: { user_id: userId },
    data: { profile_picture: null },
    select: { profile_picture: true },
  })

  res.json({
    profilePicture: updatedProfile.profile_picture,
    message: 'Profile picture removed successfully',
  })
}))

export { router as profileRoutes }