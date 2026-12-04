/**
 * Sidebar Component
 * Collapsible navigation sidebar with role-based menu items
 * Desktop: Persistent sidebar with collapsible state
 * Mobile: Overlay drawer that slides in from left
 */

import { useState, useEffect } from 'react'
import { Link, useLocation, NavLink } from 'react-router-dom'
import {
  LayoutDashboard,
  Users,
  CalendarPlus,
  Clock,
  BookOpen,
  Settings,
  User,
  ChevronLeft,
  ChevronRight,
  X,
  MessageSquare,
} from 'lucide-react'
import { cn } from '@/utils'
import { useAuth } from '@/hooks/useAuth'
import { getConversationsUnreadCount } from '@/services/conversationService'
import { useMobileDrawer } from '@/context/MobileDrawerContext'

import { UserRole } from '@/types/auth'

// Mobile breakpoint constant to match Tailwind's lg: (1024px)
const MOBILE_BREAKPOINT = 1024

interface NavItem {
  label: string
  href: string
  icon: React.ReactNode
  roles: UserRole[]
}

const navItems: NavItem[] = [
  {
    label: 'Dashboard',
    href: '/dashboard',
    icon: <LayoutDashboard className="w-5 h-5" />,
    roles: ['seeker', 'tutor', 'both'],
  },
  {
    label: 'Find Tutor',
    href: '/find-tutor',
    icon: <Users className="w-5 h-5" />,
    roles: ['seeker', 'both'],
  },
  {
    label: 'Book Session',
    href: '/book-session',
    icon: <CalendarPlus className="w-5 h-5" />,
    roles: ['seeker', 'both'],
  },
  {
    label: 'My Sessions',
    href: '/my-sessions',
    icon: <Clock className="w-5 h-5" />,
    roles: ['seeker', 'tutor', 'both'],
  },
  {
    label: 'Tutor Requests',
    href: '/tutor-requests',
    icon: <BookOpen className="w-5 h-5" />,
    roles: ['tutor', 'both'],
  },
  {
    label: 'Messages',
    href: '/messages',
    icon: <MessageSquare className="w-5 h-5" />,
    roles: ['seeker', 'tutor', 'both'],
  },
  {
    label: 'My Availability',
    href: '/my-availability',
    icon: <CalendarPlus className="w-5 h-5" />,
    roles: ['tutor', 'both'],
  },
  {
    label: 'My Profile',
    href: '/profile',
    icon: <User className="w-5 h-5" />,
    roles: ['seeker', 'tutor', 'both'],
  },
  {
    label: 'Settings',
    href: '/settings',
    icon: <Settings className="w-5 h-5" />,
    roles: ['seeker', 'tutor', 'both'],
  },
]

export function Sidebar() {
  const { user } = useAuth()
  const location = useLocation()
  const { isOpen: mobileOpen, closeDrawer } = useMobileDrawer()
  const [collapsed, setCollapsed] = useState(false)
  const [unreadMessages, setUnreadMessages] = useState(0)
  const [isMobile, setIsMobile] = useState(false)

  const userRole: UserRole = user?.role || 'seeker'
  const filteredNavItems = navItems.filter((item) => item.roles.includes(userRole))

  // Track mobile viewport
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)
    checkMobile()
    window.addEventListener('resize', checkMobile)
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  // Fetch unread message count
  useEffect(() => {
    if (user) {
      getConversationsUnreadCount()
        .then(res => setUnreadMessages(res.unreadCount))
        .catch(() => setUnreadMessages(0))
    }
  }, [user])

  // Close mobile drawer on route change
  useEffect(() => {
    closeDrawer()
  }, [location.pathname])

  // Reset collapsed state when switching to mobile
  useEffect(() => {
    if (isMobile) {
      setCollapsed(false)
    }
  }, [isMobile])

  const toggleCollapse = () => {
    // Don't allow collapsing on mobile - mobile uses drawer instead
    if (!isMobile) {
      setCollapsed(!collapsed)
    }
  }

  // Don't render the persistent sidebar on mobile at all
  // Mobile uses the drawer (mobileOpen) which is a separate overlay
  const showPersistentSidebar = !isMobile

  return (
    <>
      {/* Mobile overlay backdrop */}
      {mobileOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-black/50 z-40"
          onClick={() => closeDrawer()}
          aria-hidden="true"
        />
      )}

      {/* Persistent Sidebar - Desktop only (lg:) */}
      {showPersistentSidebar && (
        <aside
          className={cn(
            'lg:fixed inset-y-0 left-0 z-40 bg-sl-bg-card border-r border-sl-border transition-all duration-300 flex flex-col',
            collapsed ? 'w-16' : 'lg:w-64'
          )}
          aria-label="Main navigation"
        >
          {/* Logo/Brand */}
          <div className={cn('flex items-center justify-between h-16 px-4 border-b border-sl-border', collapsed && 'justify-center')}>
            {!collapsed && (
              <Link to="/dashboard" className="flex items-center gap-2" aria-label="StudyLink Dashboard">
                <div className="w-8 h-8 rounded-xl bg-sl-accent-primary flex items-center justify-center">
                  <BookOpen className="w-5 h-5 text-white" />
                </div>
                <span className="font-bold text-xl text-sl-text-primary">StudyLink</span>
              </Link>
            )}
            {collapsed && (
              <Link to="/dashboard" className="flex items-center justify-center" aria-label="StudyLink Dashboard">
                <div className="w-8 h-8 rounded-xl bg-sl-accent-primary flex items-center justify-center">
                  <BookOpen className="w-5 h-5 text-white" />
                </div>
              </Link>
            )}

            {/* Collapse toggle - desktop only */}
            <button
              className={cn(
                'p-1.5 rounded-lg text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors',
                'lg:flex hidden'
              )}
              onClick={toggleCollapse}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-expanded={!collapsed}
            >
              {collapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto p-3 space-y-1" role="navigation" aria-label="Main navigation">
            {filteredNavItems.map((item) => {
              const isActive = location.pathname === item.href
              const showBadge = item.href === '/messages' && unreadMessages > 0 && !collapsed
              return (
                <NavLink
                  key={item.href}
                  to={item.href}
                  className={({ isActive: active }) => cn(
                    'flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200',
                    'focus:outline-none focus:ring-2 focus:ring-sl-accent-primary focus:ring-offset-2 focus:ring-offset-sl-bg-main',
                    active
                      ? 'bg-sl-accent-primary/10 text-sl-accent-primary'
                      : 'text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary',
                    collapsed && 'justify-center px-2'
                  )}
                  title={collapsed ? item.label : undefined}
                  aria-current={isActive ? 'page' : undefined}
                >
                  <span className={cn('flex-shrink-0 relative', collapsed && 'w-5 h-5')}>
                    {item.icon}
                    {showBadge && (
                      <span className="absolute -top-1 -right-1 w-5 h-5 bg-sl-error text-white text-[10px] font-medium rounded-full flex items-center justify-center">
                        {unreadMessages > 9 ? '9+' : unreadMessages}
                      </span>
                    )}
                  </span>
                  {!collapsed && <span className="truncate">{item.label}</span>}
                </NavLink>
              )
            })}
          </nav>

          {/* User info at bottom - desktop only, only when not collapsed */}
          {!collapsed && (
            <div className="p-3 border-t border-sl-border">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-full bg-sl-accent-primary/20 flex items-center justify-center">
                  <User className="w-5 h-5 text-sl-accent-primary" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-sl-text-primary truncate">{user?.fullName}</p>
                  <p className="text-xs text-sl-text-secondary capitalize">{user?.role}</p>
                </div>
              </div>
            </div>
          )}
        </aside>
      )}

      {/* Mobile Drawer - Overlay on mobile */}
      {mobileOpen && (
        <aside
          className="lg:hidden fixed inset-y-0 left-0 z-60 w-[85vw] max-w-[320px] bg-sl-bg-card border-r border-sl-border flex flex-col animate-in slide-in-from-left"
          aria-label="Mobile navigation"
          role="dialog"
        >
          {/* Drawer Header */}
          <div className="flex items-center justify-between h-16 px-4 border-b border-sl-border">
            <Link to="/dashboard" className="flex items-center gap-2" aria-label="StudyLink Dashboard" onClick={() => closeDrawer()}>
              <div className="w-8 h-8 rounded-xl bg-sl-accent-primary flex items-center justify-center">
                <BookOpen className="w-5 h-5 text-white" />
              </div>
              <span className="font-bold text-xl text-sl-text-primary">StudyLink</span>
            </Link>
            <button
              className="p-1.5 rounded-lg text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors"
              onClick={() => closeDrawer()}
              aria-label="Close menu"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Navigation */}
          <nav className="flex-1 overflow-y-auto p-3 space-y-1" role="navigation" aria-label="Main navigation">
            {filteredNavItems.map((item) => {
              const isActive = location.pathname === item.href
              const showBadge = item.href === '/messages' && unreadMessages > 0
              return (
                <NavLink
                  key={item.href}
                  to={item.href}
                  className={({ isActive: active }) => cn(
                    'flex items-center gap-3 px-3 py-3 rounded-xl text-base font-medium transition-all duration-200 min-h-[44px]',
                    'focus:outline-none focus:ring-2 focus:ring-sl-accent-primary focus:ring-offset-2 focus:ring-offset-sl-bg-main',
                    active
                      ? 'bg-sl-accent-primary/10 text-sl-accent-primary'
                      : 'text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary'
                  )}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={() => closeDrawer()}
                >
                  <span className="flex-shrink-0 relative w-5 h-5">
                    {item.icon}
                    {showBadge && (
                      <span className="absolute -top-1 -right-1 w-5 h-5 bg-sl-error text-white text-[10px] font-medium rounded-full flex items-center justify-center">
                        {unreadMessages > 9 ? '9+' : unreadMessages}
                      </span>
                    )}
                  </span>
                  <span className="truncate">{item.label}</span>
                </NavLink>
              )
            })}
          </nav>

          {/* User info at bottom of drawer */}
          <div className="p-3 border-t border-sl-border">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-sl-accent-primary/20 flex items-center justify-center">
                <User className="w-5 h-5 text-sl-accent-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-sl-text-primary truncate">{user?.fullName}</p>
                <p className="text-xs text-sl-text-secondary capitalize">{user?.role}</p>
              </div>
            </div>
          </div>
        </aside>
      )}
    </>
  )
}