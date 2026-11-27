/**
 * DashboardLayout Component
 * Main layout wrapper for all dashboard pages
 * Includes Sidebar, Topbar, and main content area
 * Mobile: Content starts at left edge (sidebar is overlay drawer)
 * Desktop: Content has left margin for persistent sidebar
 */

import { Outlet } from 'react-router-dom'
import { Sidebar } from './Sidebar'
import { Topbar } from './Topbar'
import { cn } from '@/utils'

interface DashboardLayoutProps {
  className?: string
}

export function DashboardLayout({ className }: DashboardLayoutProps) {
  return (
    <div className={cn('min-h-screen bg-sl-bg-main flex overflow-x-hidden', className)}>
      {/* Sidebar - rendered by Sidebar component (handles desktop/mobile internally) */}
      <Sidebar />

      {/* Main Content - starts at left edge on mobile, has margin on desktop */}
      <div className="flex-1 flex flex-col lg:ml-64 transition-all duration-300 min-w-0">
        {/* Topbar */}
        <Topbar />

        {/* Page Content */}
        <main className="flex-1 p-3 sm:p-4 lg:p-6 xl:p-8 overflow-auto min-w-0">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
