/**
 * Topbar Component
 * Top navigation bar with user menu, notifications, and logout
 */

import { useState, useRef, useEffect, useCallback } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  Bell,
  Sun,
  Moon,
  LogOut,
  User,
  Settings,
  ChevronDown,
  Check,
  BookOpen,
  Menu,
} from 'lucide-react'
import { cn } from '@/utils'
import { useAuth } from '@/hooks/useAuth'
import { useTheme } from '@/hooks/useTheme'
import { useMobileDrawer } from '@/context/MobileDrawerContext'
import {
  getNotifications,
  getUnreadCount,
  markAllRead,
  markAsRead,
  formatRelativeTime,
  getNotificationIcon,
  type Notification,
} from '@/services/notificationService'
import { useToast } from '@/components/ui/toaster'

export function Topbar() {
  const { user, logout } = useAuth()
  const { openDrawer } = useMobileDrawer()
  const { theme, resolvedTheme, toggleTheme } = useTheme()
  const navigate = useNavigate()
  const { toast } = useToast()

  const [showUserMenu, setShowUserMenu] = useState(false)
  const [showNotifications, setShowNotifications] = useState(false)
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(true)

  const userMenuRef = useRef<HTMLDivElement>(null)
  const notificationsRef = useRef<HTMLDivElement>(null)
  const notificationsDropdownRef = useRef<HTMLDivElement>(null)

  // Close dropdowns when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (userMenuRef.current && !userMenuRef.current.contains(event.target as Node)) {
        setShowUserMenu(false)
      }
      // Check both the bell button and the dropdown itself for click-outside
      const clickedOutsideNotifications =
        notificationsRef.current && !notificationsRef.current.contains(event.target as Node) &&
        notificationsDropdownRef.current && !notificationsDropdownRef.current.contains(event.target as Node)
      if (clickedOutsideNotifications) {
        setShowNotifications(false)
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  // Fetch notifications and unread count
  const fetchNotifications = useCallback(async () => {
    if (!user) return
    try {
      setIsLoadingNotifications(true)
      const [notifsRes, unreadRes] = await Promise.all([
        getNotifications({ limit: 20 }),
        getUnreadCount(),
      ])
      setNotifications(notifsRes.data)
      setUnreadCount(unreadRes.unreadCount)
    } catch (error) {
      console.error('Failed to fetch notifications:', error)
    } finally {
      setIsLoadingNotifications(false)
    }
  }, [user])

  // Fetch on mount and when user changes
  useEffect(() => {
    fetchNotifications()
  }, [fetchNotifications])

  // Handle marking all as read
  const handleMarkAllRead = async () => {
    try {
      await markAllRead()
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })))
      setUnreadCount(0)
      toast({
        title: 'All notifications marked as read',
        variant: 'success',
        
      })
    } catch (error) {
      toast({
        title: 'Failed to mark all as read',
        variant: 'error',
        
      })
    }
  }

  // Handle marking single notification as read
  const handleMarkAsRead = async (notificationId: string) => {
    try {
      await markAsRead(notificationId)
      setNotifications(prev => prev.map(n =>
        n.id === notificationId ? { ...n, isRead: true } : n
      ))
      setUnreadCount(prev => Math.max(0, prev - 1))
    } catch (error) {
      toast({
        title: 'Failed to mark as read',
        variant: 'error',
        
      })
    }
  }

  // Handle notification click - mark as read if unread
  const handleNotificationClick = (notification: Notification) => {
    if (!notification.isRead) {
      handleMarkAsRead(notification.id)
    }
    // Close dropdown
    setShowNotifications(false)
    // If there's a requestId, navigate to relevant page
    if (notification.requestId) {
      navigate(`/tutor-requests/${notification.requestId}`)
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/login')
  }

  // Theme icon based on resolved theme
  const themeIcon = resolvedTheme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />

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
          {/* Notifications Bell */}
          <div className="relative" ref={notificationsRef}>
            <button
              className={cn(
                'relative p-2 rounded-xl text-sl-text-secondary',
                'hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors',
                showNotifications && 'text-sl-accent-primary bg-sl-accent-primary/10'
              )}
              onClick={() => {
                setShowNotifications(!showNotifications)
                setShowUserMenu(false)
              }}
              aria-label="Notifications"
              aria-expanded={showNotifications}
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-sl-error text-white text-[10px] font-medium rounded-full flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>
          </div>

          {/* Theme Toggle */}
          <button
            onClick={toggleTheme}
            className={cn(
              'p-2 rounded-xl text-sl-text-secondary',
              'hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors'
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
                showUserMenu && 'bg-sl-accent-primary/10'
              )}
              onClick={() => {
                setShowUserMenu(!showUserMenu)
                setShowNotifications(false)
              }}
              aria-label="User menu"
              aria-expanded={showUserMenu}
              aria-haspopup="true"
            >
              <div className="w-8 h-8 rounded-full bg-sl-accent-primary/20 flex items-center justify-center flex-shrink-0">
                <User className="w-5 h-5 text-sl-accent-primary" />
              </div>
              <div className="hidden md:block text-left">
                <p className="text-sm font-medium text-sl-text-primary truncate max-w-[150px]">{user?.fullName}</p>
                <p className="text-xs text-sl-text-secondary capitalize">{user?.role}</p>
              </div>
              <ChevronDown className={cn('w-4 h-4 text-sl-text-secondary transition-transform hidden sm:flex', showUserMenu && 'rotate-180')} />
            </button>

            {showUserMenu && (
              <div className="absolute right-0 mt-2 w-56 max-w-[calc(100vw-1rem)] bg-sl-bg-card border border-sl-border rounded-xl shadow-card overflow-hidden animate-in slide-down">
                <div className="p-3 border-b border-sl-border">
                  <p className="font-medium text-sl-text-primary truncate">{user?.fullName}</p>
                  <p className="text-sm text-sl-text-secondary truncate">{user?.email}</p>
                  <p className="text-xs text-sl-text-muted capitalize truncate">{user?.role} • {user?.course}</p>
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

      {/* Notification Dropdown - positioned at header level for proper viewport-relative sizing */}
      {showNotifications && (
        <div
          ref={notificationsDropdownRef}
          className={cn(
            'animate-in slide-down-from-top-2 z-50',
            // Mobile: fixed, full viewport width with margins
            'fixed left-3 right-3 top-16 lg:absolute lg:left-auto lg:right-0 lg:top-full lg:mt-2',
            // Desktop: fixed width, right-aligned
            'w-full lg:w-[380px] max-w-[380px]',
            // Max height: viewport minus header (64px) and margins
            'max-h-[calc(100vh-5.5rem)] lg:max-h-96',
            'bg-sl-bg-card border border-sl-border rounded-xl shadow-card overflow-hidden'
          )}
          role="dialog"
          aria-label="Notifications"
        >
          <div className="p-4 border-b border-sl-border flex items-center justify-between flex-shrink-0">
            <h3 className="font-semibold text-sl-text-primary whitespace-nowrap truncate">Notifications</h3>
            {unreadCount > 0 && (
              <button
                onClick={handleMarkAllRead}
                className="text-sm text-sl-accent-primary hover:underline disabled:opacity-50 flex-shrink-0 whitespace-nowrap"
                disabled={isLoadingNotifications}
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="overflow-y-auto flex-1 min-h-0">
            {isLoadingNotifications ? (
              <div className="p-8 text-center text-sl-text-secondary">
                <div className="animate-spin rounded-full h-6 w-6 border-2 border-sl-accent-primary border-t-transparent mx-auto" />
                <p className="mt-2 text-sm">Loading notifications...</p>
              </div>
            ) : notifications.length === 0 ? (
              <div className="p-8 text-center text-sl-text-secondary">
                <Bell className="w-10 h-10 mx-auto opacity-50" />
                <p className="mt-2 text-sm">No notifications yet</p>
              </div>
            ) : (
              <div className="divide-y divide-sl-border/50">
                {notifications.map((notification) => (
                  <button
                    key={notification.id}
                    onClick={() => handleNotificationClick(notification)}
                    className={cn(
                      'w-full p-4 text-left hover:bg-sl-bg-secondary transition-colors',
                      !notification.isRead && 'bg-sl-accent-primary/5'
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <span className="text-lg flex-shrink-0 mt-0.5" role="img" aria-label={getNotificationIcon(notification.type)}>
                        {getNotificationIcon(notification.type)}
                      </span>
                      <div className="flex-1 min-w-0">
                        <p className={cn(
                          'font-medium text-sl-text-primary break-words whitespace-normal',
                          !notification.isRead && 'font-semibold'
                        )}>
                          {notification.title}
                        </p>
                        <p className="text-sm text-sl-text-secondary mt-1 break-words whitespace-normal">
                          {notification.body}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-2 text-xs text-sl-text-muted">
                          <span>{formatRelativeTime(notification.createdAt)}</span>
                          {notification.requestId && (
                            <>
                              <span className="text-sl-border">·</span>
                              <span>Requested: {new Date(notification.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</span>
                            </>
                          )}
                        </div>
                      </div>
                      {!notification.isRead && (
                        <div className="flex-shrink-0 ml-2">
                          <Check className="w-4 h-4 text-sl-accent-primary" aria-label="Unread" />
                        </div>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="p-3 border-t border-sl-border flex-shrink-0">
            <Link
              to="/notifications"
              className="block text-center text-sm text-sl-accent-primary hover:underline whitespace-nowrap"
              onClick={() => setShowNotifications(false)}
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </header>
  )
}