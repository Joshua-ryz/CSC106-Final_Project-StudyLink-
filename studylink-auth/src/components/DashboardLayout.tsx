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
import { MobileDrawerProvider } from '@/context/MobileDrawerContext'
import { cn } from '@/utils'

interface DashboardLayoutProps {
  className?: string
}

export function DashboardLayout({ className }: DashboardLayoutProps) {
  return (
    <MobileDrawerProvider>
      <div className={cn('min-h-screen bg-sl-bg-main flex overflow-x-hidden', className)}>
        {/* Sidebar - rendered by Sidebar component (handles desktop/mobile internally) */}
        <Sidebar />

        {/* Main Content - starts at left edge on mobile, has margin on desktop */}
        <div className="flex-1 flex flex-col lg:ml-64 transition-all duration-300 min-w-0">
          {/* Topbar - sticky header */}
          <Topbar />

          {/* Page Content - pt-16 accounts for sticky header height (h-16 = 64px) on desktop only.
              Mobile: pt-4 (16px) below header since header is shorter on mobile with compact padding */}
          <main className="flex-1 pt-4 sm:pt-16 p-3 sm:p-4 lg:p-6 xl:p-8 overflow-auto min-w-0 pb-safe">
            <Outlet />
          </main>
        </div>
      </div>
    </MobileDrawerProvider>
  )
}
