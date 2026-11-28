/**
 * SectionCard Component
 * Mobile-first responsive section card with consistent spacing
 * Replaces Card + CardHeader + CardTitle + CardContent pattern
 */

import * as React from 'react'
import { cn } from '@/utils'

export interface SectionCardProps {
  /** Section title */
  title: string
  /** Lucide icon component for the section */
  icon?: React.ReactNode
  /** Card content */
  children: React.ReactNode
  /** Additional className for the card wrapper */
  className?: string
  /** Additional className for the header area */
  headerClassName?: string
  /** Additional className for the title */
  titleClassName?: string
  /** Additional className for the content area */
  contentClassName?: string
  /** Use subtle background variant for content (adds 12px padding + bg) */
  subtleContent?: boolean
  /** Render as a different element (e.g., 'section') */
  as?: React.ElementType
  /** Additional style for the card wrapper */
  style?: React.CSSProperties
}

const SectionCard = React.forwardRef<HTMLDivElement, SectionCardProps>(
  ({
    title,
    icon,
    children,
    className,
    headerClassName,
    titleClassName,
    contentClassName,
    subtleContent = false,
    as: Component = 'div',
    style,
    ...props
  }, ref) => {
    return (
      <Component
        ref={ref}
        className={cn(
          'bg-sl-bg-card border border-sl-border rounded-2xl shadow-card',
          'p-4 sm:p-5 lg:p-6',  // 16px mobile, 20px tablet, 24px desktop
          className
        )}
        style={style}
        {...props}
      >
        {/* Header Row: Icon + Title */}
        <div className={cn(
          'flex items-center gap-2.5 sm:gap-3',
          'mb-3 sm:mb-4',  // 12px mobile, 16px tablet+
          headerClassName
        )}>
          {icon && (
            <span className={cn(
              'flex-shrink-0 flex items-center justify-center',
              'w-5 h-5 sm:w-6 sm:h-6',  // 20px mobile, 24px desktop
              'text-sl-accent-primary'
            )}>
              {icon}
            </span>
          )}
          <h2 className={cn(
            'font-semibold text-sl-text-primary truncate',
            'text-base sm:text-lg lg:text-xl',  // 16px mobile, 18px tablet, 20px desktop
            titleClassName
          )}>
            {title}
          </h2>
        </div>

        {/* Content */}
        <div className={cn(
          subtleContent
            ? 'bg-sl-bg-secondary/50 rounded-xl p-3 sm:p-4 border border-sl-border/30'
            : '',
          contentClassName
        )}>
          {children}
        </div>
      </Component>
    )
  }
)
SectionCard.displayName = 'SectionCard'

export { SectionCard }