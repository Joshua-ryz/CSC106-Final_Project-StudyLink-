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
import { SidebarProvider, useSidebar } from '@/context/SidebarContext'
import { ErrorBoundary } from './ErrorBoundary'
import { cn } from '@/utils'

function PageErrorFallback({ resetErrorBoundary }: { resetErrorBoundary: () => void }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[300px] p-4 text-center animate-in slide-up">
      <div className="w-12 h-12 rounded-full bg-sl-error/10 flex items-center justify-center mb-4">
        <svg className="w-6 h-6 text-sl-error" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
      </div>
      <h2 className="text-lg font-semibold text-sl-text-primary mb-2">Page failed to load</h2>
      <p className="text-sl-text-secondary mb-4 max-w-md px-4">
        Something went wrong while loading this page. The navigation and header are still working.
      </p>
      <button
        onClick={resetErrorBoundary}
        className="px-4 py-2 text-sm font-medium text-white bg-sl-accent-primary rounded-lg hover:bg-sl-accent-primary/90 transition-colors min-h-[44px]"
      >
        Retry
      </button>
    </div>
  )
}

interface DashboardLayoutProps {
  className?: string
}

export function DashboardLayout({ className }: DashboardLayoutProps) {
  return (
    <SidebarProvider>
      <MobileDrawerProvider>
        <div className={cn('min-h-screen bg-sl-bg-main flex overflow-x-hidden', className)}>
          {/* Sidebar - rendered by Sidebar component (handles desktop/mobile internally) */}
          <Sidebar />

          {/* Main Content - starts at left edge on mobile, has margin on desktop based on collapse state */}
          <MainContent />
        </div>
      </MobileDrawerProvider>
    </SidebarProvider>
  )
}

// Separate component to consume sidebar context for dynamic margin
function MainContent() {
  const { collapsed, isMobile } = useSidebar()

  return (
    <div className={cn(
      'flex-1 flex flex-col transition-all duration-300 min-w-0',
      !isMobile && (collapsed ? 'lg:ml-16' : 'lg:ml-64')
    )}>
      {/* Topbar - sticky header */}
      <Topbar />

      {/* Page Content - pt-16 accounts for sticky header height (h-16 = 64px) on desktop only.
          Mobile: pt-4 (16px) below header since header is shorter on mobile with compact padding */}
      <main className="flex-1 pt-4 sm:pt-16 p-3 sm:p-4 lg:p-6 xl:p-8 overflow-auto min-w-0 pb-safe">
        <ErrorBoundary
          fallback={(_error, resetErrorBoundary) => (
            <PageErrorFallback resetErrorBoundary={resetErrorBoundary} />
          )}
        >
          <Outlet />
        </ErrorBoundary>
      </main>
    </div>
  )
}
