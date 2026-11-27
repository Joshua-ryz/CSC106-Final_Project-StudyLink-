/**
 * AuthLayout Component
 * Mobile: Column layout - Branding on top, form below
 * Desktop: Row layout - Brand panel (left, fixed) + Form panel (right, scrollable)
 */

import React from 'react'
import { BrandPanel } from './BrandPanel'
import { cn } from '@/utils'

interface AuthLayoutProps {
  children: React.ReactNode
  className?: string
}

export function AuthLayout({ children, className }: AuthLayoutProps) {
  return (
    <div className={cn('auth_container min-h-screen flex flex-col lg:flex-row', className)}>
      {/* Brand Panel - Mobile: top section, Desktop: left fixed panel */}
      <BrandPanel />

      {/* Form Panel - Mobile: below branding, Desktop: right scrollable panel */}
      <main className="form_panel w-full lg:w-1/2 min-h-screen flex flex-col">
        <div className="w-full max-w-2xl mx-auto flex-1 flex items-center justify-center p-4 lg:p-8 lg:p-12 animate-in slide-up">
          {children}
        </div>
      </main>
    </div>
  )
}