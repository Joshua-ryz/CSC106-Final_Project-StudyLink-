/**
 * Shared Status Constants
 *
 * These match the exact backend enum values to prevent casing mismatches.
 * Frontend display values (uppercase) are converted to backend values (capitalized)
 * via the STATUS_TO_BACKEND mappings in service files.
 */

// Backend enum values (what the API expects)
export const RequestStatusBackend = {
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',  // Note: backend uses 'Rejected', not 'Declined'
  CANCELLED: 'Cancelled',
  COMPLETED: 'Completed',
} as const

export const SessionStatusBackend = {
  PENDING: 'Pending',
  ACCEPTED: 'Accepted',
  REJECTED: 'Rejected',
  CANCELLED: 'Cancelled',
  COMPLETED: 'Completed',
} as const

// Frontend display values (what we use internally in React state)
export type RequestStatusFrontend = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'COMPLETED'
export type SessionStatusFrontend = 'PENDING' | 'ACCEPTED' | 'DECLINED' | 'CANCELLED' | 'COMPLETED'

// Type-safe conversion functions
export function toBackendRequestStatus(status: RequestStatusFrontend): string {
  switch (status) {
    case 'PENDING': return RequestStatusBackend.PENDING
    case 'ACCEPTED': return RequestStatusBackend.ACCEPTED
    case 'DECLINED': return RequestStatusBackend.REJECTED  // Frontend 'DECLINED' → Backend 'Rejected'
    case 'CANCELLED': return RequestStatusBackend.CANCELLED
    case 'COMPLETED': return RequestStatusBackend.COMPLETED
  }
}

export function toBackendSessionStatus(status: SessionStatusFrontend): string {
  switch (status) {
    case 'PENDING': return SessionStatusBackend.PENDING
    case 'ACCEPTED': return SessionStatusBackend.ACCEPTED
    case 'DECLINED': return SessionStatusBackend.REJECTED  // Frontend 'DECLINED' → Backend 'Rejected'
    case 'CANCELLED': return SessionStatusBackend.CANCELLED
    case 'COMPLETED': return SessionStatusBackend.COMPLETED
  }
}

export function fromBackendRequestStatus(status: string): RequestStatusFrontend {
  switch (status) {
    case 'Pending': return 'PENDING'
    case 'Accepted': return 'ACCEPTED'
    case 'Rejected': return 'DECLINED'
    case 'Cancelled': return 'CANCELLED'
    case 'Completed': return 'COMPLETED'
    default: return 'PENDING'
  }
}

export function fromBackendSessionStatus(status: string): SessionStatusFrontend {
  switch (status) {
    case 'Pending': return 'PENDING'
    case 'Accepted': return 'ACCEPTED'
    case 'Rejected': return 'DECLINED'
    case 'Cancelled': return 'CANCELLED'
    case 'Completed': return 'COMPLETED'
    default: return 'PENDING'
  }
}