/**
 * Authentication Routes
 * Login, register, logout, password reset, session management
 */

import { Router } from 'express'
import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import { z } from 'zod'
import { asyncHandler } from '../middleware/errorHandler'
import { validateBody } from '../middleware/validation'
import { authenticate, generateTokens, verifyRefreshToken, requireAdmin } from '../middleware/auth'
import { ApiError } from '../middleware/errorHandler'
import prisma from '../config/database'
import { env } from '../config/env'

const router = Router()

/**
 * Helper: Generate cookie options based on environment
 * In production (cross-site): sameSite='none', secure=true
 * In development: sameSite='lax', secure=false
 */
function getCookieOptions(rememberMe?: boolean, isAccessToken: boolean = false) {
  const isProduction = env.nodeEnv === 'production'
  const maxAge = isAccessToken
    ? 15 * 60 * 1000 // 15 minutes for access token
    : (rememberMe ? 30 * 24 * 60 * 60 * 1000 : 7 * 24 * 60 * 60 * 1000) // 30 days or 7 days

  // Log cookie settings in production for debugging
  if (isProduction) {
    console.log('[Auth] Cookie options:', {
      isProduction,
      secure: isProduction,
      sameSite: isProduction ? 'none' : 'lax',
      rememberMe: !!rememberMe,
      isAccessToken,
    })
  }

  return {
    httpOnly: true,
    secure: isProduction,
    sameSite: isProduction ? ('none' as const) : ('lax' as const),
    maxAge,
  }
}

// Validation schemas
const CSU_EMAIL_DOMAIN = '@carsu.edu.ph'
const CSU_EMAIL_ERROR = `Please use your official Caraga State University email address (${CSU_EMAIL_DOMAIN}) to register.`

const loginSchema = z.object({
  email: z
    .string()
    .email('Invalid email format')
    .toLowerCase()
    .refine((email) => email.endsWith(CSU_EMAIL_DOMAIN), CSU_EMAIL_ERROR),
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().optional(),
})

const POLICY_VERSION = '1.0'

const registerSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters').max(100),
  email: z
    .string()
    .email('Invalid email format')
    .toLowerCase()
    .refine((email) => email.endsWith(CSU_EMAIL_DOMAIN), CSU_EMAIL_ERROR),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number')
    .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character'),
  confirmPassword: z.string(),
  course: z.string().min(2, 'Course must be at least 2 characters').max(100),
  role: z.enum(['seeker', 'tutor', 'both']),
  // Student details (for seeker/both)
  yearLevel: z.string().optional().default(''),
  subjectsNeedHelp: z.string().optional().default(''),
  // Tutor details (for tutor/both)
  subjectsCanTutor: z.string().optional().default(''),
  expertiseLevels: z.object({
    beginner: z.boolean().default(false),
    intermediate: z.boolean().default(true),
    advanced: z.boolean().default(false),
  }).optional().default({ beginner: false, intermediate: true, advanced: false }),
  // Shared
  availability: z.object({
    morning: z.boolean().default(false),
    afternoon: z.boolean().default(false),
    evening: z.boolean().default(false),
  }).optional().default({ morning: false, afternoon: false, evening: false }),
  goal: z.string().optional().default(''),
  about: z.string().optional().default(''),
  // College
  college: z.string().optional().default(''),
  // Legal consent (Step 4)
  termsAccepted: z.boolean().refine(val => val === true, {
    message: 'You must accept the Terms and Conditions',
    path: ['termsAccepted'],
  }),
  privacyAccepted: z.boolean().refine(val => val === true, {
    message: 'You must accept the Privacy Policy',
    path: ['privacyAccepted'],
  }),
}).refine(data => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
})
// Conditional validation: tutor and both roles require tutor fields
.refine(
  (data) => {
    if (data.role === 'tutor' || data.role === 'both') {
      // At least one subject is required
      if (!data.subjectsCanTutor || data.subjectsCanTutor.trim() === '') return false
      // At least one availability slot is required
      if (!data.availability || (!data.availability.morning && !data.availability.afternoon && !data.availability.evening)) return false
    }
    return true
  },
  { message: 'Tutor role requires at least one subject and one availability slot', path: ['subjectsCanTutor'] }
)
// Conditional validation: seeker and both roles require student fields
.refine(
  (data) => {
    if (data.role === 'seeker' || data.role === 'both') {
      // Year level is required
      if (!data.yearLevel || data.yearLevel.trim() === '') return false
      // At least one subject is required
      if (!data.subjectsNeedHelp || data.subjectsNeedHelp.trim() === '') return false
      // At least one availability slot is required
      if (!data.availability || (!data.availability.morning && !data.availability.afternoon && !data.availability.evening)) return false
    }
    return true
  },
  { message: 'Student role requires year level, at least one subject, and one availability slot', path: ['subjectsNeedHelp'] }
)
// Duplicate validation: when role is both, student subjects and tutor subjects must not have duplicates
.refine(
  (data) => {
    if (data.role === 'both') {
      const studentSubjects = (data.subjectsNeedHelp || '')
        .split(',')
        .map(s => s.trim().toLowerCase())
        .filter(Boolean)
      const tutorSubjects = (data.subjectsCanTutor || '')
        .split(',')
        .map(s => s.trim().toLowerCase())
        .filter(Boolean)
      const duplicates = studentSubjects.filter(s => tutorSubjects.includes(s))
      return duplicates.length === 0
    }
    return true
  },
  { message: 'Subjects cannot appear in both "Subjects you need help with" and "Subjects you can tutor"', path: ['subjectsCanTutor'] }
)

const forgotPasswordSchema = z.object({
  email: z
    .string()
    .email('Invalid email format')
    .toLowerCase()
    .refine((email) => email.endsWith(CSU_EMAIL_DOMAIN), CSU_EMAIL_ERROR),
})

const resetPasswordSchema = z.object({
  token: z.string().min(1, 'Reset token is required'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number')
    .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character'),
  confirmPassword: z.string(),
}).refine(data => data.password === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
})

const refreshTokenSchema = z.object({
  refreshToken: z.string().min(1, 'Refresh token is required').optional(),
})

/**
 * Helper: Hash a token for storage
 */
function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex')
}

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
 * POST /api/auth/login
 * Authenticate user and return tokens
 */
router.post('/login', validateBody(loginSchema), asyncHandler(async (req, res) => {
  const { email, password, rememberMe } = req.body

  // Find user by email (case-insensitive)
  const user = await prisma.user.findFirst({
    where: {
      email: {
        equals: email,
        mode: 'insensitive',
      },
    },
    select: {
      user_id: true,
      email: true,
      password_hash: true,
      is_tutee: true,
      is_tutor: true,
      account_status: true,
      email_verified_at: true,
      failed_login_attempts: true,
      locked_until: true,
    },
  })

  if (!user) {
    throw ApiError.unauthorized('Invalid email or password')
  }

  // Check account status
  if (user.account_status !== 'Active') {
    throw ApiError.forbidden('Account is not active. Please contact support.')
  }

  // Check if account is locked
  if (user.locked_until && user.locked_until > new Date()) {
    throw ApiError.forbidden('Account is temporarily locked. Please try again later.')
  }

  // Verify password
  const isValidPassword = await bcrypt.compare(password, user.password_hash)
  if (!isValidPassword) {
    // Increment failed login attempts
    const attempts = user.failed_login_attempts + 1
    const updateData: any = { failed_login_attempts: attempts }
    if (attempts >= 5) {
      const lockedUntil = new Date()
      lockedUntil.setMinutes(lockedUntil.getMinutes() + 15) // Lock for 15 minutes
      updateData.locked_until = lockedUntil
    }
    await prisma.user.update({
      where: { user_id: user.user_id },
      data: updateData,
    })
    throw ApiError.unauthorized('Invalid email or password')
  }

  // Reset failed login attempts on successful login
  await prisma.user.update({
    where: { user_id: user.user_id },
    data: {
      failed_login_attempts: 0,
      locked_until: null,
      last_login_at: new Date(),
    },
  })

  // Determine role for token
  let role: string
  if (user.is_tutor && user.is_tutee) role = 'both'
  else if (user.is_tutor) role = 'tutor'
  else role = 'seeker'

  // Generate tokens
  const { accessToken, refreshToken } = generateTokens({
    id: String(user.user_id),
    email: user.email,
    role,
  })

  // Store refresh token hash in database
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + (rememberMe ? 30 : 7))

  await prisma.refreshToken.create({
    data: {
      user_id: user.user_id,
      token_hash: hashToken(refreshToken),
      remember_me: rememberMe ?? false,
      expires_at: expiresAt,
    },
  })

  // Set HTTP-only cookies
  const accessCookieOptions = getCookieOptions(rememberMe, true)
  const refreshCookieOptions = getCookieOptions(rememberMe, false)

  res.cookie('accessToken', accessToken, accessCookieOptions)
  res.cookie('refreshToken', refreshToken, refreshCookieOptions)
  // Fetch full user profile for response (matching /me structure)
  const fullUser = await prisma.user.findUnique({
    where: { user_id: user.user_id },
    select: {
      user_id: true,
      email: true,
      is_tutee: true,
      is_tutor: true,
      account_status: true,
      email_verified_at: true,
      created_at: true,
      updated_at: true,
      user_profiles: {
        select: {
          first_name: true,
          last_name: true,
          program: true,
          year_level: true,
          learning_goal: true,
          bio: true,
        },
      },
    },
  })

  const profile = fullUser?.user_profiles
  let fullRole: string
  if (fullUser?.is_tutor && fullUser?.is_tutee) fullRole = 'both'
  else if (fullUser?.is_tutor) fullRole = 'tutor'
  else fullRole = 'seeker'

  // Return user data (without password) - full object matching /me
  res.json({
    user: {
      id: String(fullUser?.user_id ?? user.user_id),
      email: fullUser?.email ?? user.email,
      fullName: profile ? `${profile.first_name} ${profile.last_name}`.trim() : '',
      course: profile?.program || '',
      role: fullRole,
      isVerified: !!fullUser?.email_verified_at,
      createdAt: fullUser?.created_at,
      updatedAt: fullUser?.updated_at,
    },
    accessToken, // Also return in body for frontend storage if needed
  })
}))

/**
 * POST /api/auth/register
 * Register new user
 */
router.post('/register', validateBody(registerSchema), asyncHandler(async (req, res) => {
  const {
    fullName,
    email,
    password,
    course,
    role,
    yearLevel,
    subjectsNeedHelp,
    subjectsCanTutor,
    expertiseLevels,
    availability,
    goal,
    about,
    college,
    termsAccepted,
    privacyAccepted,
  } = req.body

  // Check if user already exists
  const existingUser = await prisma.user.findFirst({
    where: {
      email: {
        equals: email,
        mode: 'insensitive',
      },
    },
  })

  if (existingUser) {
    throw ApiError.conflict('An account with this email already exists')
  }

  // Hash password
  const passwordHash = await bcrypt.hash(password, 12)

  // Determine is_tutee and is_tutor from role
  const isTutee = role === 'seeker' || role === 'both'
  const isTutor = role === 'tutor' || role === 'both'

  // Split full name
  const { firstName, lastName } = splitFullName(fullName)

  // Parse year level to number
  const yearLevelNum = yearLevel ? parseInt(yearLevel, 10) : null

  // Find college_id if college provided
  let collegeId: number | null = null
  if (college) {
    const collegeCode = extractCollegeCode(college)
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

  // Get time_block_ids for morning, afternoon, evening
  const timeBlocks = await prisma.time_blocks.findMany({
    where: {
      block_name: { in: ['morning', 'afternoon', 'evening'] },
    },
    select: { time_block_id: true, block_name: true },
  })
  const timeBlockMap = Object.fromEntries(timeBlocks.map(tb => [tb.block_name, tb.time_block_id]))

  // Parse subjects
  const parseSubjects = (subjectStr: string) => subjectStr
    .split(',')
    .map(s => s.trim())
    .filter(Boolean)

  const studentSubjects = isTutee ? parseSubjects(subjectsNeedHelp || '') : []
  const tutorSubjects = isTutor ? parseSubjects(subjectsCanTutor || '') : []

  // Create user and related records in a transaction
  const user = await prisma.$transaction(async (tx) => {
    const now = new Date()
    // 1. Create user
    const newUser = await tx.user.create({
      data: {
        email: email.toLowerCase(),
        password_hash: passwordHash,
        is_tutee: isTutee,
        is_tutor: isTutor,
        account_status: 'Active',
        account_type: 'Student',
        terms_accepted_at: termsAccepted ? now : null,
        privacy_accepted_at: privacyAccepted ? now : null,
        policy_version: POLICY_VERSION,
      },
      select: { user_id: true, email: true, is_tutee: true, is_tutor: true },
    })

    // 2. Create user profile
    await tx.user_profiles.create({
      data: {
        user_id: newUser.user_id,
        first_name: firstName,
        last_name: lastName,
        college_id: collegeId,
        program: course,
        year_level: yearLevelNum,
        learning_goal: goal || null,
        bio: about || null,
      },
    })

    // 3. Create tutee_subjects if seeker or both
    if (isTutee && studentSubjects.length > 0) {
      for (const subjectName of studentSubjects) {
        // Find or create subject
        let subject = await tx.subjects.findFirst({
          where: {
            subject_name: {
              equals: subjectName,
              mode: 'insensitive',
            },
          },
        })
        if (!subject) {
          subject = await tx.subjects.create({
            data: {
              subject_name: subjectName,
              is_custom: true,
              is_active: true,
            },
          })
        }
        // Create tutee_subjects entry
        await tx.tutee_subjects.create({
          data: {
            user_id: newUser.user_id,
            subject_id: subject.subject_id,
          },
        })
      }
    }

    // 4. Create tutor_profile and tutor_subjects if tutor or both
    if (isTutor) {
      const tutorProfile = await tx.tutorProfile.create({
        data: {
          user_id: newUser.user_id,
          description: about || null,
          is_visible: true,
        },
      })

      if (tutorSubjects.length > 0) {
        for (const subjectName of tutorSubjects) {
          // Find or create subject
          let subject = await tx.subjects.findFirst({
            where: {
              subject_name: {
                equals: subjectName,
                mode: 'insensitive',
              },
            },
          })
          if (!subject) {
            subject = await tx.subjects.create({
              data: {
                subject_name: subjectName,
                is_custom: true,
                is_active: true,
              },
            })
          }
          // Create tutor_subjects entry with expertise levels
          await tx.tutor_subjects.create({
            data: {
              tutor_profile_id: tutorProfile.tutor_profile_id,
              subject_id: subject.subject_id,
              teaches_beginner: expertiseLevels?.beginner ?? false,
              teaches_intermediate: expertiseLevels?.intermediate ?? true,
              teaches_advanced: expertiseLevels?.advanced ?? false,
            },
          })
        }
      }
    }

    // 5. Create user_availability for all roles
    const availabilityEntries = []
    if (availability.morning && timeBlockMap.morning) {
      availabilityEntries.push({ user_id: newUser.user_id, time_block_id: timeBlockMap.morning, is_active: true })
    }
    if (availability.afternoon && timeBlockMap.afternoon) {
      availabilityEntries.push({ user_id: newUser.user_id, time_block_id: timeBlockMap.afternoon, is_active: true })
    }
    if (availability.evening && timeBlockMap.evening) {
      availabilityEntries.push({ user_id: newUser.user_id, time_block_id: timeBlockMap.evening, is_active: true })
    }
    if (availabilityEntries.length > 0) {
      await tx.user_availability.createMany({
        data: availabilityEntries,
        skipDuplicates: true,
      })
    }

    // 6. Create welcome notification for new user
    const roleLabel = role === 'both' ? 'both seeking tutoring and tutoring others' :
                      role === 'tutor' ? 'tutoring others' : 'finding tutors'

    const welcomeBody = role === 'both'
      ? `Thanks for joining StudyLink, ${firstName}! We're excited to help you connect with peer tutors and grow together — whether you're looking for help in your courses or want to share your knowledge with others. Explore 'Find Tutor' to get started, or set up your tutor profile to begin tutoring!`
      : `Thanks for joining StudyLink, ${firstName}! We're excited to help you connect with peer tutors and grow together. Explore 'Find Tutor' to get started, or set your availability if you'd like to tutor others too.`

    await tx.notifications.create({
      data: {
        user_id: newUser.user_id,
        notification_type: 'System',
        title: 'Welcome to StudyLink! 🎉',
        body: welcomeBody,
        is_read: false,
      },
    })

    return newUser
  })

  // Determine role for token
  let tokenRole: string
  if (user.is_tutor && user.is_tutee) tokenRole = 'both'
  else if (user.is_tutor) tokenRole = 'tutor'
  else tokenRole = 'seeker'

  // Generate tokens
  const { accessToken, refreshToken } = generateTokens({
    id: String(user.user_id),
    email: user.email,
    role: tokenRole,
  })

  // Store refresh token hash
  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + 7)

  await prisma.refreshToken.create({
    data: {
      user_id: user.user_id,
      token_hash: hashToken(refreshToken),
      remember_me: false,
      expires_at: expiresAt,
    },
  })

  // Set cookies
  const accessCookieOptions = getCookieOptions(false, true)
  const refreshCookieOptions = getCookieOptions(false, false)

  res.cookie('accessToken', accessToken, accessCookieOptions)
  res.cookie('refreshToken', refreshToken, refreshCookieOptions)
  // Fetch full user profile for response (matching /me structure)
  const fullUser = await prisma.user.findUnique({
    where: { user_id: user.user_id },
    select: {
      user_id: true,
      email: true,
      is_tutee: true,
      is_tutor: true,
      account_status: true,
      email_verified_at: true,
      created_at: true,
      updated_at: true,
      user_profiles: {
        select: {
          first_name: true,
          last_name: true,
          program: true,
          year_level: true,
          learning_goal: true,
          bio: true,
        },
      },
    },
  })

  const profile = fullUser?.user_profiles
  let fullRole: string
  if (fullUser?.is_tutor && fullUser?.is_tutee) fullRole = 'both'
  else if (fullUser?.is_tutor) fullRole = 'tutor'
  else fullRole = 'seeker'

  res.status(201).json({
    user: {
      id: String(fullUser?.user_id ?? user.user_id),
      email: fullUser?.email ?? user.email,
      fullName: profile ? `${profile.first_name} ${profile.last_name}`.trim() : '',
      course: profile?.program || '',
      role: fullRole,
      isVerified: !!fullUser?.email_verified_at,
      createdAt: fullUser?.created_at,
      updatedAt: fullUser?.updated_at,
    },
    accessToken,
    message: 'Account created successfully',
  })
}))

/**
 * POST /api/auth/logout
 * Logout user and revoke refresh token
 */
router.post('/logout', asyncHandler(async (req, res) => {
  const refreshToken = req.cookies?.refreshToken

  if (refreshToken) {
    // Revoke refresh token in database by hash
    const tokenHash = hashToken(refreshToken)
    await prisma.refreshToken.updateMany({
      where: { token_hash: tokenHash },
      data: { revoked_at: new Date() },
    })
  }

  // Clear cookies (must match original cookie attributes)
  const clearOptions = getCookieOptions()
  res.clearCookie('accessToken', clearOptions)
  res.clearCookie('refreshToken', clearOptions)

  res.json({ message: 'Logged out successfully' })
}))

/**
 * POST /api/auth/refresh
 * Refresh access token using refresh token from HTTP-only cookie
 */
router.post('/refresh', validateBody(refreshTokenSchema), asyncHandler(async (req, res) => {
  // Read refresh token from HTTP-only cookie (more secure - JS cannot access)
  const refreshToken = req.cookies?.refreshToken

  if (!refreshToken) {
    throw ApiError.unauthorized('Refresh token not found')
  }

  // Verify refresh token JWT
  const decoded = verifyRefreshToken(refreshToken)
  if (!decoded) {
    throw ApiError.unauthorized('Invalid refresh token')
  }

  // Check if token exists in database and is not revoked
  const tokenHash = hashToken(refreshToken)
  const storedToken = await prisma.refreshToken.findFirst({
    where: { token_hash: tokenHash },
  })

  if (!storedToken || storedToken.revoked_at || storedToken.expires_at < new Date()) {
    throw ApiError.unauthorized('Refresh token expired or revoked')
  }

  // Get user
  const user = await prisma.user.findUnique({
    where: { user_id: parseInt(decoded.userId, 10) },
    select: { user_id: true, email: true, is_tutee: true, is_tutor: true },
  })

  if (!user) {
    throw ApiError.unauthorized('User not found')
  }

  // Determine role
  let role: string
  if (user.is_tutor && user.is_tutee) role = 'both'
  else if (user.is_tutor) role = 'tutor'
  else role = 'seeker'

  // Generate new tokens
  const { accessToken: newAccessToken, refreshToken: newRefreshToken } = generateTokens({
    id: String(user.user_id),
    email: user.email,
    role,
  })

  // Revoke old refresh token and create new one
  await prisma.refreshToken.update({
    where: { token_id: storedToken.token_id },
    data: { revoked_at: new Date() },
  })

  const expiresAt = new Date()
  expiresAt.setDate(expiresAt.getDate() + 7)

  await prisma.refreshToken.create({
    data: {
      user_id: user.user_id,
      token_hash: hashToken(newRefreshToken),
      remember_me: false,
      expires_at: expiresAt,
    },
  })

  // Set new cookies
  const accessCookieOptions = getCookieOptions(false, true)
  const refreshCookieOptions = getCookieOptions(false, false)

  res.cookie('accessToken', newAccessToken, accessCookieOptions)
  res.cookie('refreshToken', newRefreshToken, refreshCookieOptions)

  res.json({ accessToken: newAccessToken })
}))

/**
 * GET /api/auth/me
 * Get current authenticated user
 */
router.get('/me', authenticate, asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)

  const user = await prisma.user.findUnique({
    where: { user_id: userId },
    select: {
      user_id: true,
      email: true,
      is_tutee: true,
      is_tutor: true,
      account_status: true,
      email_verified_at: true,
      created_at: true,
      updated_at: true,
      user_profiles: {
        select: {
          first_name: true,
          last_name: true,
          program: true,
          year_level: true,
          learning_goal: true,
          bio: true,
          profile_picture: true,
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

  res.json({
    user: {
      id: String(user.user_id),
      email: user.email,
      fullName: profile ? `${profile.first_name} ${profile.last_name}`.trim() : '',
      course: profile?.program || '',
      role,
      isVerified: !!user.email_verified_at,
      createdAt: user.created_at,
      updatedAt: user.updated_at,
      avatar: profile?.profile_picture ?? null,
    },
  })
}))

/**
 * POST /api/auth/forgot-password
 * Request password reset email
 */
router.post('/forgot-password', validateBody(forgotPasswordSchema), asyncHandler(async (req, res) => {
  const { email } = req.body

  // Find user (but don't reveal if exists)
  const user = await prisma.user.findFirst({
    where: {
      email: {
        equals: email,
        mode: 'insensitive',
      },
    },
  })

  // Always return success to prevent email enumeration
  if (!user) {
    return res.json({
      message: 'If an account exists with that email, you will receive a password reset link shortly.',
    })
  }

  // Generate reset token
  const resetToken = crypto.randomBytes(32).toString('hex')
  const tokenHash = hashToken(resetToken)

  const expiresAt = new Date()
  expiresAt.setHours(expiresAt.getHours() + 1) // 1 hour expiry

  // Store reset token hash
  await prisma.passwordResetToken.create({
    data: {
      user_id: user.user_id,
      token_hash: tokenHash,
      expires_at: expiresAt,
    },
  })

  // TODO: Send email with reset link
  // const resetUrl = `${env.frontendUrl}/reset-password?token=${resetToken}`
  // await sendPasswordResetEmail(user.email, resetUrl)

  // For development, log the token
  if (env.nodeEnv === 'development') {
    console.log(`🔑 Password reset token for ${email}: ${resetToken}`)
  }

  res.json({
    message: 'If an account exists with that email, you will receive a password reset link shortly.',
  })
}))

/**
 * POST /api/auth/reset-password
 * Reset password with token
 */
router.post('/reset-password', validateBody(resetPasswordSchema), asyncHandler(async (req, res) => {
  const { token, password } = req.body

  // Hash the provided token to compare with stored hash
  const tokenHash = hashToken(token)

  // Find valid reset token
  const resetToken = await prisma.passwordResetToken.findFirst({
    where: {
      token_hash: tokenHash,
      expires_at: { gt: new Date() },
      used_at: null,
    },
    include: { users: true },
  })

  if (!resetToken) {
    throw ApiError.badRequest('Invalid or expired reset token')
  }

  // Hash new password
  const passwordHash = await bcrypt.hash(password, 12)

  // Update user password
  await prisma.user.update({
    where: { user_id: resetToken.user_id },
    data: { password_hash: passwordHash },
  })

  // Mark token as used
  await prisma.passwordResetToken.update({
    where: { reset_id: resetToken.reset_id },
    data: { used_at: new Date() },
  })

  // Revoke all refresh tokens for this user (force re-login)
  await prisma.refreshToken.updateMany({
    where: { user_id: resetToken.user_id },
    data: { revoked_at: new Date() },
  })

  res.json({ message: 'Password reset successfully. Please log in with your new password.' })
}))

/**
 * POST /api/auth/revoke-sessions
 * Revoke all user sessions (requires authentication)
 */
router.post('/revoke-sessions', authenticate, asyncHandler(async (req, res) => {
  const userId = parseInt(req.user!.id, 10)

  await prisma.refreshToken.updateMany({
    where: { user_id: userId },
    data: { revoked_at: new Date() },
  })

  const clearOptions = getCookieOptions()
  res.clearCookie('accessToken', clearOptions)
  res.clearCookie('refreshToken', clearOptions)

  res.json({ message: 'All sessions revoked successfully' })
}))

export { router as authRoutes }