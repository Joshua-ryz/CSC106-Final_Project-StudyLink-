/**
 * AuthTabs Component
 * Segmented control for switching between Log In and Sign Up
 * Uses client-side navigation to preserve form state and animations
 */

import { Link, useLocation } from 'react-router-dom'
import { cn } from '@/utils'

interface AuthTabsProps {
  className?: string
}

export function AuthTabs({ className }: AuthTabsProps) {
  const location = useLocation()
  const isRegister = location.pathname.startsWith('/register')

  // On forgot password, show Log In as active (since it's part of login flow)
  const activeTab = isRegister ? 'register' : 'login'

  return (
    <nav
      className={cn(
        'flex w-full mb-6 bg-sl-bg-input rounded-xl p-1',
        'lg:mb-8',
        className
      )}
      role="tablist"
      aria-label="Authentication mode"
    >
      <Link
        to="/login"
        role="tab"
        aria-selected={activeTab === 'login'}
        aria-controls="login-panel"
        id="login-tab"
        className={cn(
          'flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold rounded-lg',
            'transition-all duration-200',
            'focus:outline-none focus:ring-2 focus:ring-sl-accent-primary focus:ring-offset-2 focus:ring-offset-sl-bg-main',
            'min-h-[44px]',
            activeTab === 'login'
              ? 'bg-sl-accent-primary text-white shadow-glow-primary'
              : 'text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-card/50'
        )}
      >
        <span>Log In</span>
      </Link>
      <Link
        to="/register"
        role="tab"
        aria-selected={activeTab === 'register'}
        aria-controls="register-panel"
        id="register-tab"
        className={cn(
          'flex-1 flex items-center justify-center gap-2 px-4 py-3 text-sm font-semibold rounded-lg',
            'transition-all duration-200',
            'focus:outline-none focus:ring-2 focus:ring-sl-accent-primary focus:ring-offset-2 focus:ring-offset-sl-bg-main',
            'min-h-[44px]',
            activeTab === 'register'
              ? 'bg-sl-accent-primary text-white shadow-glow-primary'
              : 'text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-card/50'
        )}
      >
        <span>Sign Up</span>
      </Link>
    </nav>
  )
}