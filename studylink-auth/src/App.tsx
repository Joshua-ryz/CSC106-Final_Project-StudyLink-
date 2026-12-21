/**
 * Main App Component
 * Routing configuration for StudyLink authentication
 */

import { Routes, Route, Navigate } from 'react-router-dom'
import { ToastProvider } from '@/components/ui/toaster'
import { ProtectedRoute, PublicRoute, RoleProtectedRoute } from '@/components'
import { DashboardLayout } from '@/components/DashboardLayout'
import { NotificationProvider } from '@/context/NotificationContext'
import { Login } from '@/pages/Login'
import { SignUp } from '@/pages/SignUp'
import { ForgotPassword } from '@/pages/ForgotPassword'
import { ResetPassword } from '@/pages/ResetPassword'
import { Dashboard } from '@/pages/Dashboard'
import { FindTutor } from '@/pages/FindTutor'
import { BookSession } from '@/pages/BookSession'
import { MySessions } from '@/pages/MySessions'
import { TutorRequests } from '@/pages/TutorRequests'
import { MyAvailability } from '@/pages/MyAvailability'
import { Profile } from '@/pages/Profile'
import { Settings } from '@/pages/Settings'
import { Messages } from '@/pages/Messages'
import { TutorProfile } from '@/pages/TutorProfile'
import { Notifications } from '@/pages/Notifications'

function App() {
  return (
    <ToastProvider>
      <NotificationProvider>
        <Routes>
        {/* Public routes (require NO authentication) */}
        <Route element={<PublicRoute />}>
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<SignUp />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
        </Route>

        {/* Protected routes (require authentication) - all roles */}
        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/messages" element={<Messages />} />
            <Route path="/messages/:conversationId" element={<Messages />} />
            <Route path="/my-sessions" element={<MySessions />} />
            <Route path="/notifications" element={<Notifications />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/settings" element={<Settings />} />
          </Route>
        </Route>

        {/* Protected routes - seeker and both roles */}
        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route element={<RoleProtectedRoute allowedRoles={['seeker', 'both']} />}>
              <Route path="/find-tutor" element={<FindTutor />} />
              <Route path="/book-session" element={<BookSession />} />
              <Route path="/tutor/:id" element={<TutorProfile />} />
            </Route>
          </Route>
        </Route>

        {/* Protected routes - tutor and both roles */}
        <Route element={<ProtectedRoute />}>
          <Route element={<DashboardLayout />}>
            <Route element={<RoleProtectedRoute allowedRoles={['tutor', 'both']} />}>
              <Route path="/tutor-requests" element={<TutorRequests />} />
              <Route path="/my-availability" element={<MyAvailability />} />
            </Route>
          </Route>
        </Route>

        {/* Redirect root to login */}
        <Route path="/" element={<Navigate to="/login" replace />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
      </NotificationProvider>
    </ToastProvider>
  )
}

export default App