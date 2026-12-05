/**
 * ExpertiseSelector Component
 * Selectable expertise levels: Beginner, Intermediate, Advanced
 * Supports multiple selections with consistent selection design
 * NFR-004 NFR-005 NFR-011 references
 */

import { forwardRef } from 'react'
import { cn } from '@/utils'
import { CheckCircle } from 'lucide-react'

interface ExpertiseLevel {
  value: 'beginner' | 'intermediate' | 'advanced'
  label: string
  emoji: string
}

const expertiseLevels: ExpertiseLevel[] = [
  { value: 'beginner', label: 'Beginner', emoji: '🌱' },
  { value: 'intermediate', label: 'Intermediate', emoji: '📈' },
  { value: 'advanced', label: 'Advanced', emoji: '🏆' },
]

type ExpertiseVariant = 'default' | 'filter'

interface ExpertiseSelectorProps {
  /** Currently selected expertise levels */
  value: { beginner: boolean; intermediate: boolean; advanced: boolean }
  /** Callback when selection changes */
  onChange: (expertise: { beginner: boolean; intermediate: boolean; advanced: boolean }) => void
  /** Custom validation error */
  error?: string
  /** Disabled state */
  disabled?: boolean
  /** ARIA label */
  ariaLabel?: string
  /** Variant: 'default' for sign-up (with label, asterisk, helper), 'filter' for Find Tutor (compact, no asterisk/helper) */
  variant?: ExpertiseVariant
}

export const ExpertiseSelector = forwardRef<HTMLDivElement, ExpertiseSelectorProps>(
  (
    {
      value,
      onChange,
      error,
      disabled = false,
      ariaLabel = 'Select expertise levels',
      variant = 'default',
    },
    ref
  ) => {
    const handleToggle = (level: 'beginner' | 'intermediate' | 'advanced') => {
      const newValue = { ...value, [level]: !value[level] }
      onChange(newValue)
    }

    const isFilter = variant === 'filter'

    return (
      <div ref={ref} className="w-full" role="group" aria-label={ariaLabel}>
        {!isFilter && (
          <>
            <label className="block mb-2 text-sm font-medium text-sl-text-primary">
              Expertise Levels
              <span className="text-sl-error" aria-hidden="true">*</span>
            </label>
            <p className="mb-3 text-sm text-sl-text-secondary">
              Select all expertise levels you can teach
            </p>
          </>
        )}

        <div
          className={cn(
            'gap-2',
            isFilter ? 'lg:grid lg:grid-cols-3 lg:gap-3' : 'grid grid-cols-1'
          )}
          role="group"
          aria-label="Expertise levels"
        >
          {expertiseLevels.map((level) => {
            const isSelected = value[level.value] || false

            return (
              <label
                key={level.value}
                className={cn(
                  'relative flex items-center gap-2 px-3 py-2 min-h-[48px] rounded-lg border cursor-pointer transition-all duration-200',
                  isFilter
                    ? 'bg-sl-bg-card border-sl-border hover:border-sl-accent-primary/50 hover:bg-sl-accent-primary/5'
                    : 'bg-sl-bg-main border-sl-border/50 hover:border-sl-accent-secondary/50 hover:bg-sl-accent-secondary/10 px-4 py-3 min-h-[56px] rounded-xl border-2',
                  'focus-within:ring-2 focus-within:ring-sl-accent-primary focus-within:ring-offset-2 focus-within:ring-offset-sl-bg-card',
                  isSelected && (isFilter
                    ? 'border-sl-accent-primary bg-sl-accent-primary/10'
                    : 'border-sl-accent-secondary bg-sl-accent-secondary/20'),
                  disabled && 'opacity-50 cursor-not-allowed'
                )}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => !disabled && handleToggle(level.value)}
                  disabled={disabled}
                  className={cn(
                    'appearance-none h-4 w-4 rounded border transition-all duration-200 flex-shrink-0',
                    'checked:bg-sl-accent-primary checked:border-sl-accent-primary',
                    'focus:outline-none focus:ring-2 focus:ring-sl-accent-primary focus:ring-offset-2 focus:ring-offset-sl-bg-card',
                    isFilter ? '' : 'h-5 w-5 rounded-md'
                  )}
                  aria-label={`${level.label} expertise`}
                  aria-checked={isSelected}
                />
                <span className="text-xl" aria-hidden="true">{level.emoji}</span>
                <span className={cn(
                  'font-medium text-sl-text-primary',
                  isFilter ? 'text-sm' : 'text-sm flex-1'
                )}>{level.label}</span>
                {isSelected && (
                  <CheckCircle className="w-4 h-4 text-sl-accent-primary animate-in scale-in" aria-hidden="true" />
                )}
              </label>
            )
          })}
        </div>

        {error && (
          <p className="mt-3 text-sm text-sl-error flex items-center gap-1" role="alert">
            <svg className="w-4 h-4 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20" aria-hidden="true">
              <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
            </svg>
            {error}
          </p>
        )}
      </div>
    )
  }
)

ExpertiseSelector.displayName = 'ExpertiseSelector'

export { expertiseLevels }
export type { ExpertiseSelectorProps }