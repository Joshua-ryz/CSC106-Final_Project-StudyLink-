/**
 * Topbar Component
 * Top navigation bar with user menu, notifications link, and logout
 */

import { useState, useRef, useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  Bell,
  Sun,
  Moon,
  LogOut,
  User,
  Settings,
  ChevronDown,
  BookOpen,
  Menu,
} from 'lucide-react'
import { cn } from '@/utils'
import { useAuth } from '@/hooks/useAuth'
import { useTheme } from '@/hooks/useTheme'
import { useMobileDrawer } from '@/context/MobileDrawerContext'
import { useNotifications } from '@/context/NotificationContext'
import { Avatar } from '@/components/ui/avatar'
import { getInitials } from '@/utils'
export function Topbar() {
  const { user, logout } = useAuth()
  const { openDrawer } = useMobileDrawer()
  const { theme, resolvedTheme, toggleTheme } = useTheme()
  const { unreadCount } = useNotifications()
  const location = useLocation()

  const [showUserMenu, setShowUserMenu] = useState(false)

  const userMenuRef = useRef<HTMLDivElement>(null)

  // Close user menu when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setShowUserMenu(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  const handleLogout = async () => {
    await logout()
  }

  // Theme icon based on resolved theme
  const themeIcon = resolvedTheme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />

  // Check if we're on the notifications page for active highlighting
  const isNotificationsPage = location.pathname === '/notifications'

  return (
    <header className="sticky top-0 z-50 bg-sl-bg-card border-b border-sl-border w-full safe-top">
      <div className="flex items-center justify-between h-16 px-3 sm:px-4 lg:px-6 w-full">
        {/* Left side - Mobile menu button + Logo */}
        <div className="flex items-center gap-2 min-w-0">
          {/* Mobile menu button - only visible on mobile */}
          <button
            type="button"
            className="lg:hidden flex items-center justify-center w-10 h-10 rounded-xl text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors min-h-[44px] min-w-[44px]"
            onClick={openDrawer}
            aria-label="Open menu"
            aria-expanded="false"
            aria-controls="mobile-sidebar"
          >
            <Menu className="w-5 h-5" />
          </button>
          {/* Logo - hidden on mobile when menu button is present, shown on desktop */}
          <Link
            to="/dashboard"
            className="flex items-center gap-2 text-sl-text-primary hover:text-sl-accent-primary transition-colors min-w-0 lg:hidden"
            aria-label="StudyLink Home"
          >
            <BookOpen className="w-5 h-5 text-sl-accent-primary flex-shrink-0" />
            <span className="font-semibold text-base sm:text-lg truncate">StudyLink</span>
          </Link>
          {/* Desktop logo */}
          <Link
            to="/dashboard"
            className="hidden lg:flex items-center gap-2 text-sl-text-primary hover:text-sl-accent-primary transition-colors"
            aria-label="StudyLink Home"
          >
            <BookOpen className="w-5 h-5 text-sl-accent-primary flex-shrink-0" />
            <span className="font-bold text-xl">StudyLink</span>
          </Link>
        </div>

        {/* Center - empty on desktop (notifications moved to right) */}
        <div className="hidden lg:flex lg:flex-1" />

        {/* Right side - Notifications, Theme toggle & User menu */}
        <div className="flex items-center gap-1.5 sm:gap-2 flex-shrink-0">
          {/* Notifications Bell - now a link to the notifications page */}
          <Link
            to="/notifications"
            className={cn(
              'relative p-2 rounded-xl text-sl-text-secondary transition-colors',
              'hover:text-sl-text-primary hover:bg-sl-bg-secondary',
              isNotificationsPage && 'text-sl-accent-primary bg-sl-accent-primary/10',
              'min-h-[44px] min-w-[44px] flex items-center justify-center'
            )}
            aria-label={isNotificationsPage ? 'Notifications (current page)' : 'Notifications'}
            aria-current={isNotificationsPage ? 'page' : undefined}
          >
            <Bell className="w-5 h-5" />
            {unreadCount > 0 && (
              <span className="absolute -top-1 -right-1 w-5 h-5 bg-sl-error text-white text-[10px] font-medium rounded-full flex items-center justify-center">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
            {/* Active indicator when on notifications page */}
            {isNotificationsPage && (
              <span className="absolute bottom-1 left-1/2 -translate-x-1/2 w-1.5 h-1.5 rounded-full bg-sl-accent-primary" aria-hidden="true" />
            )}
          </Link>

          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            className={cn(
              'p-2 rounded-xl text-sl-text-secondary',
              'hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors',
              'min-h-[44px] min-w-[44px] flex items-center justify-center'
            )}
            aria-label={`Switch theme (current: ${theme})`}
            title={`Theme: ${theme.charAt(0).toUpperCase() + theme.slice(1)} — click to cycle`}
          >
            {themeIcon}
          </button>

          {/* User Menu */}
          <div className="relative" ref={userMenuRef}>
            <button
              className={cn(
                'flex items-center gap-1.5 sm:gap-2 p-1.5 pr-2.5 sm:pr-3 rounded-xl',
                'hover:bg-sl-bg-secondary transition-colors',
                showUserMenu && 'bg-sl-accent-primary/10',
                'min-h-[44px]'
              )}
              onClick={() => {
                setShowUserMenu(!showUserMenu)
              }}
              aria-label="User menu"
              aria-expanded={showUserMenu}
              aria-haspopup="true"
            >
              <Avatar
                src={user?.avatar || undefined}
                alt={user?.fullName || 'User'}
                fallback={getInitials(user?.fullName || 'U')}
                size="sm"
                shape="circle"
                className="flex-shrink-0"
              />
              <div className="hidden md:block text-left">
                <p className="text-sm font-medium text-sl-text-primary truncate max-w-[150px]">{user?.fullName}</p>
                <p className="text-xs text-sl-text-secondary capitalize">{user?.role}</p>
              </div>
              <ChevronDown className={cn('w-4 h-4 text-sl-text-secondary transition-transform hidden sm:flex', showUserMenu && 'rotate-180')} />
            </button>

            {showUserMenu && (
              <div className="absolute right-0 mt-2 w-56 max-w-[calc(100vw-1rem)] bg-sl-bg-card border border-sl-border rounded-xl shadow-card overflow-hidden animate-in slide-down">
                <div className="p-3 border-b border-sl-border">
                  <div className="flex items-center gap-3">
                    <Avatar
                      src={user?.avatar || undefined}
                      alt={user?.fullName || 'User'}
                      fallback={getInitials(user?.fullName || 'U')}
                      size="md"
                      shape="circle"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-sl-text-primary truncate">{user?.fullName}</p>
                      <p className="text-sm text-sl-text-secondary truncate">{user?.email}</p>
                      <p className="text-xs text-sl-text-muted capitalize truncate">{user?.role} • {user?.course}</p>
                    </div>
                  </div>
                </div>
                <Link
                  to="/profile"
                  className="flex items-center gap-3 px-3 py-3 text-sm text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors min-h-[44px]"
                  onClick={() => setShowUserMenu(false)}
                >
                  <User className="w-4 h-4 flex-shrink-0" />
                  My Profile
                </Link>
                <Link
                  to="/settings"
                  className="flex items-center gap-3 px-3 py-3 text-sm text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors min-h-[44px]"
                  onClick={() => setShowUserMenu(false)}
                >
                  <Settings className="w-4 h-4 flex-shrink-0" />
                  Settings
                </Link>
                <hr className="my-2 border-sl-border" />
                <button
                  onClick={handleLogout}
                  className="w-full flex items-center gap-3 px-3 py-3 text-sm text-sl-error hover:bg-sl-error/10 transition-colors min-h-[44px]"
                >
                  <LogOut className="w-4 h-4 flex-shrink-0" />
                  Logout
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}