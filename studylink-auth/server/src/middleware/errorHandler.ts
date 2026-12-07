/**
 * Global Error Handler Middleware
 * Centralized error handling for the API
 */

import { Request, Response, NextFunction } from 'express'
import { ZodError } from 'zod'
import { Prisma } from '@prisma/client'
import multer from 'multer'
import { env, isProduction } from '../config/env'

export interface AppError extends Error {
  statusCode?: number
  errors?: Record<string, string[]>
  isOperational?: boolean
}

export class ApiError extends Error {
  constructor(
    public message: string,
    public statusCode: number = 500,
    public errors?: Record<string, string[]>,
    public isOperational: boolean = true
  ) {
    super(message)
    this.name = 'ApiError'
    Object.setPrototypeOf(this, ApiError.prototype)
  }

  static badRequest(message: string, errors?: Record<string, string[]>): ApiError {
    return new ApiError(message, 400, errors)
  }

  static unauthorized(message: string = 'Unauthorized'): ApiError {
    return new ApiError(message, 401)
  }

  static forbidden(message: string = 'Forbidden'): ApiError {
    return new ApiError(message, 403)
  }

  static notFound(message: string = 'Resource not found'): ApiError {
    return new ApiError(message, 404)
  }

  static conflict(message: string): ApiError {
    return new ApiError(message, 409)
  }

  static internal(message: string = 'Internal server error'): ApiError {
    return new ApiError(message, 500, undefined, false)
  }
}

export function errorHandler(
  err: Error | AppError,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  // Log error in development, and log 500+ errors in production for debugging
  const statusCode = err instanceof ApiError || 'statusCode' in err ? (err as AppError).statusCode || 500 : 500
  const shouldLog = !isProduction || statusCode >= 500

  if (shouldLog) {
    console.error('❌ Error:', {
      message: err.message,
      statusCode,
      path: req.path,
      method: req.method,
      userId: req.user?.id,
      stack: !isProduction ? err.stack : undefined,
    })
  }

  // Zod validation errors
  if (err instanceof ZodError) {
    const errors: Record<string, string[]> = {}
    err.errors.forEach((e) => {
      const path = e.path.join('.')
      if (!errors[path]) errors[path] = []
      errors[path].push(e.message)
    })
    return res.status(400).json({
      error: 'Validation Error',
      message: 'Invalid request data',
      errors,
    })
  }

  // Multer errors (file upload)
  if (err instanceof multer.MulterError) {
    switch (err.code) {
      case 'LIMIT_FILE_SIZE':
        return res.status(413).json({
          error: 'File Too Large',
          message: 'File too large. Maximum size is 5MB.',
        })
      case 'LIMIT_UNEXPECTED_FILE':
        return res.status(400).json({
          error: 'Bad Request',
          message: 'Unexpected file field.',
        })
      default:
        return res.status(400).json({
          error: 'Upload Error',
          message: err.message,
        })
    }
  }

  // Custom file filter errors (from multer's fileFilter callback)
  if (err.message && err.message.includes('Invalid file type')) {
    return res.status(400).json({
      error: 'Invalid File Type',
      message: 'Invalid file type. Only JPG, PNG, and WebP are allowed.',
    })
  }

  // Prisma errors
  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    // Unique constraint violation
    if (err.code === 'P2002') {
      const target = (err.meta?.target as string[])?.join(', ') || 'field'
      return res.status(409).json({
        error: 'Conflict',
        message: `A record with this ${target} already exists`,
        errors: { [target]: ['Already exists'] },
      })
    }

    // Record not found
    if (err.code === 'P2025') {
      return res.status(404).json({
        error: 'Not Found',
        message: 'The requested resource was not found',
      })
    }

    // Foreign key constraint violation
    if (err.code === 'P2003') {
      const field = (err.meta?.field_name as string) || 'field'
      return res.status(400).json({
        error: 'Bad Request',
        message: `Invalid reference: ${field} does not exist`,
        errors: { [field]: ['Referenced record not found'] },
      })
    }

    // Other Prisma errors - return actual message
    return res.status(400).json({
      error: 'Database Error',
      message: isProduction ? 'A database error occurred' : err.message,
      code: err.code,
      meta: isProduction ? undefined : err.meta,
    })
  }

  // Custom API errors
  if (err instanceof ApiError || 'statusCode' in err) {
    const statusCode = err.statusCode || 500
    return res.status(statusCode).json({
      error: err.name || 'Error',
      message: err.message,
      errors: err.errors,
    })
  }

  // Unknown errors
  const message = isProduction
    ? 'An unexpected error occurred'
    : err.message || 'An unexpected error occurred'

  return res.status(500).json({
    error: 'Internal Server Error',
    message,
  })
}

// Async handler wrapper to catch errors in async route handlers
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>
) {
  return (req: Request, res: Response, next: NextFunction) => {
    Promise.resolve(fn(req, res, next)).catch(next)
  }
}