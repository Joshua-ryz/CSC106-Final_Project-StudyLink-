/**
 * Notification Context
 * Shared state for unread notification count across components (Topbar, Notifications page)
 */
import { createContext, useContext, useState, useEffect, useCallback, ReactNode } from 'react'
import { getUnreadCount, markAllRead } from '@/services/notificationService'
import { useAuth } from '@/hooks/useAuth'

interface NotificationContextType {
  unreadCount: number
  setUnreadCount: (count: number) => void
  decrementUnreadCount: (amount?: number) => void
  markAllAsRead: () => Promise<void>
  refreshUnreadCount: () => Promise<void>
}

const NotificationContext = createContext<NotificationContextType | null>(null)

export function NotificationProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const [unreadCount, setUnreadCount] = useState(0)

  const refreshUnreadCount = useCallback(async () => {
    if (!user) {
      setUnreadCount(0)
      return
    }
    try {
      const res = await getUnreadCount()
      setUnreadCount(res.unreadCount)
    } catch (error) {
      console.error('Failed to fetch unread count:', error)
    }
  }, [user])

  // Fetch on mount and when user changes
  useEffect(() => {
    refreshUnreadCount()
  }, [refreshUnreadCount])

  const markAllAsRead = useCallback(async () => {
    if (!user) return
    try {
      await markAllRead()
      setUnreadCount(0)
    } catch (error) {
      console.error('Failed to mark all as read:', error)
      // Don't update count on failure - keep the badge
    }
  }, [user])

  const decrementUnreadCount = useCallback((amount = 1) => {
    setUnreadCount(prev => Math.max(0, prev - amount))
  }, [])

  return (
    <NotificationContext.Provider value={{
      unreadCount,
      setUnreadCount,
      decrementUnreadCount,
      markAllAsRead,
      refreshUnreadCount,
    }}>
      {children}
    </NotificationContext.Provider>
  )
}

export function useNotifications() {
  const context = useContext(NotificationContext)
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationProvider')
  }
  return context
}