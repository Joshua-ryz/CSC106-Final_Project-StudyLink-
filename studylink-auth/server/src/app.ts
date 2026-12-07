/**
 * Express Application Setup
 * Configures middleware, routes, and error handling
 */

import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import cookieParser from 'cookie-parser'
import rateLimit from 'express-rate-limit'
import path from 'path'
import { env, isProduction, isDevelopment } from './config/env'
import { errorHandler } from './middleware/errorHandler'
import { authRoutes } from './routes/auth'
import { healthRoutes } from './routes/health'
import { tutorRoutes } from './routes/tutors'
import { sessionRoutes } from './routes/sessions'
import { requestRoutes } from './routes/requests'
import { availabilityRoutes } from './routes/availability'
import { profileRoutes } from './routes/profile'
import { notificationRoutes } from './routes/notifications'
import { conversationRoutes } from './routes/conversations'

const app = express()

// Trust proxy for rate limiting behind reverse proxy
app.set('trust proxy', 1)

// Security middleware
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: isProduction ? undefined : false,
}))

// CORS configuration
// Support multiple origins: FRONTEND_URL (production) + localhost (development)
// In production, FRONTEND_URL should be the Vercel deployment URL
function getAllowedOrigins(): string[] {
  const origins = [env.frontendUrl]
  // Add localhost for development
  if (env.nodeEnv === 'development') {
    origins.push('http://localhost:5173', 'http://localhost:3000', 'http://127.0.0.1:5173', 'http://127.0.0.1:3000')
  }
  return origins
}

app.use(cors({
  origin: (origin, callback) => {
    const allowedOrigins = getAllowedOrigins()
    // Allow requests with no origin (mobile apps, curl, etc.)
    if (!origin) {
      if (env.nodeEnv === 'production') {
        console.log('[CORS] Request with no origin allowed')
      }
      return callback(null, true)
    }
    if (allowedOrigins.includes(origin)) {
      if (env.nodeEnv === 'production') {
        console.log('[CORS] Origin allowed:', { origin, allowedOrigins })
      }
      return callback(null, true)
    }
    if (env.nodeEnv === 'production') {
      console.warn('[CORS] Origin BLOCKED:', { origin, allowedOrigins })
    }
    return callback(new Error('Not allowed by CORS'))
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
}))

// Stricter rate limiting for auth endpoints (more lenient in development for testing)
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isDevelopment ? 10000 : 20, // limit each IP to 10000 (dev) or 20 (prod) auth requests per windowMs
  message: {
    error: 'Too many authentication attempts, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
})

// Body parsing - apply globally but skip for multipart/form-data (handled by multer)
// Use a custom middleware to conditionally parse JSON
app.use((req, res, next) => {
  // Skip JSON parsing for multipart/form-data (file uploads)
  const contentType = req.headers['content-type'] || ''
  if (contentType.startsWith('multipart/form-data')) {
    return next()
  }
  express.json({ limit: '10mb' })(req, res, (err) => {
    if (err) return next(err)
    express.urlencoded({ extended: true, limit: '10mb' })(req, res, next)
  })
})
app.use(cookieParser())

// Static file serving for uploads
app.use('/uploads', express.static(path.join(process.cwd(), 'uploads')))

// Health check routes (no rate limiting)
app.use('/api/health', healthRoutes)

// Rate limiting (applied after health to avoid limiting health checks)
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: isDevelopment ? 5000 : 100, // limit each IP to 5000 (dev) or 100 (prod) requests per windowMs
  message: {
    error: 'Too many requests from this IP, please try again later.',
  },
  standardHeaders: true,
  legacyHeaders: false,
})
app.use(limiter)

// Auth routes with stricter rate limiting
app.use('/api/auth', authLimiter, authRoutes)

// Tutor discovery routes (public with optional auth)
app.use('/api/tutors', tutorRoutes)

// Session management routes (authenticated)
app.use('/api/sessions', sessionRoutes)

// Tutor request management routes (tutor only)
app.use('/api/tutor-requests', requestRoutes)

// Availability routes (authenticated)
app.use('/api/availability', availabilityRoutes)

// Profile routes (authenticated)
app.use('/api/profile', profileRoutes)

// Notification routes (authenticated)
app.use('/api/notifications', notificationRoutes)

// Conversation/Messaging routes (authenticated)
app.use('/api/conversations', conversationRoutes)

// 404 handler
app.use((_req, res) => {
  res.status(404).json({
    error: 'Not Found',
    message: 'The requested resource was not found.',
  })
})

// Global error handler
app.use(errorHandler)

export default app