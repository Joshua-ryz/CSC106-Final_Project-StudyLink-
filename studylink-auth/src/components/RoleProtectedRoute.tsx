/**
 * RoleProtectedRoute Component
 * Wrapper for routes that require specific user roles
 */

import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useAuth } from '@/hooks/useAuth'
import { Loader2 } from 'lucide-react'
import { UserRole } from '@/types/auth'

interface RoleProtectedRouteProps {
  allowedRoles: UserRole[]
}

export function RoleProtectedRoute({ allowedRoles }: RoleProtectedRouteProps) {
  const { isAuthenticated, isLoading, user } = useAuth()
  const location = useLocation()
  const userRole: UserRole = user?.role || 'seeker'

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-sl-bg-main">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="w-8 h-8 text-sl-accent-primary animate-spin" />
          <p className="text-sl-text-secondary">Loading...</p>
        </div>
      </div>
    )
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (!allowedRoles.includes(userRole)) {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}