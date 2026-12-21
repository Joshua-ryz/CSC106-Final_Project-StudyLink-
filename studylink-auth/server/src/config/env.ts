/**
 * Environment Configuration
 * Validates and exports all environment variables
 */

import dotenv from 'dotenv'

dotenv.config()

interface EnvConfig {
  port: number
  nodeEnv: string
  databaseUrl: string
  jwtSecret: string
  jwtExpiresIn: string
  refreshTokenSecret: string
  refreshTokenExpiresIn: string
  frontendUrl: string
  smtp: {
    host: string
    port: number
    user: string
    pass: string
    from: string
  }
  email: {
    /** 'auto' | 'brevo' | 'smtp' | 'console' — see services/emailService.ts */
    provider: string
    brevoApiKey: string
    fromName: string
    fromEmail: string
    /** Password reset token lifetime in minutes (default 30) */
    resetTokenTtlMinutes: number
  }
}

/**
 * Parse a "Display Name <address@domain>" style EMAIL_FROM value.
 * Returns [name, address]; either can be '' when not provided.
 */
function parseEmailFrom(raw: string): [string, string] {
  const match = raw.match(/^\s*"?([^"<]*)"?\s*<\s*([^>]+)\s*>\s*$/)
  if (match) {
    return [match[1].trim(), match[2].trim()]
  }
  // Bare address, no display name
  if (/^\S+@\S+$/.test(raw.trim())) {
    return ['', raw.trim()]
  }
  return ['', '']
}

function getEnv(key: string, defaultValue?: string): string {
  const value = process.env[key]
  if (value === undefined) {
    if (defaultValue !== undefined) return defaultValue
    throw new Error(`Missing required environment variable: ${key}`)
  }
  return value
}

const rawEmailFrom = getEnv('EMAIL_FROM', '')
const [parsedFromName, parsedFromEmail] = parseEmailFrom(rawEmailFrom)

export const env: EnvConfig = {
  port: parseInt(getEnv('PORT', '3001'), 10),
  nodeEnv: getEnv('NODE_ENV', 'development'),
  databaseUrl: getEnv('DATABASE_URL'),
  jwtSecret: getEnv('JWT_SECRET'),
  jwtExpiresIn: getEnv('JWT_EXPIRES_IN', '15m'),
  refreshTokenSecret: getEnv('REFRESH_TOKEN_SECRET'),
  refreshTokenExpiresIn: getEnv('REFRESH_TOKEN_EXPIRES_IN', '7d'),
  frontendUrl: getEnv('FRONTEND_URL', 'http://localhost:5173'),
  smtp: {
    host: getEnv('SMTP_HOST', 'smtp.gmail.com'),
    port: parseInt(getEnv('SMTP_PORT', '587'), 10),
    user: getEnv('SMTP_USER', ''),
    pass: getEnv('SMTP_PASS', ''),
    from: rawEmailFrom || 'StudyLink <noreply@studylink.edu.ph>',
  },
  email: {
    // 'auto' (default) picks brevo → smtp → console(dev only); see emailService.ts
    provider: getEnv('EMAIL_PROVIDER', 'auto').toLowerCase(),
    brevoApiKey: getEnv('BREVO_API_KEY', ''),
    // Dedicated vars win; fall back to parsing EMAIL_FROM; final default is the
    // StudyLink support sender name required by the product.
    fromName: getEnv('EMAIL_FROM_NAME', '') || parsedFromName || 'StudyLink Support',
    fromEmail: getEnv('EMAIL_FROM_EMAIL', '') || parsedFromEmail || '',
    resetTokenTtlMinutes: parseInt(getEnv('RESET_TOKEN_TTL_MINUTES', '30'), 10) || 30,
  },
}

export const isProduction = env.nodeEnv === 'production'
export const isDevelopment = env.nodeEnv === 'development'

// Validate secrets in production
const placeholderWords = ['change', 'secret', 'example', 'placeholder', 'your-', 'REPLACE_ME']
const minSecretLength = 32

if (isProduction) {
  if (env.jwtSecret.length < minSecretLength || placeholderWords.some(w => env.jwtSecret.toLowerCase().includes(w))) {
    throw new Error('JWT_SECRET must be at least 32 characters and not contain placeholder words in production')
  }
  if (env.refreshTokenSecret.length < minSecretLength || placeholderWords.some(w => env.refreshTokenSecret.toLowerCase().includes(w))) {
    throw new Error('REFRESH_TOKEN_SECRET must be at least 32 characters and not contain placeholder words in production')
  }
}