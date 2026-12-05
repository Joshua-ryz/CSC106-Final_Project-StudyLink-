/**
 * AvailabilityPicker Component
 * Selectable time slots: Morning, Afternoon, Evening
 * Supports multiple selections with consistent selection design
 * NFR-004 NFR-005 NFR-011 references
 */

import { forwardRef } from 'react'
import { cn } from '@/utils'
import { CheckCircle } from 'lucide-react'

interface TimeSlot {
  value: 'morning' | 'afternoon' | 'evening'
  label: string
  fullLabel: string
  emoji: string
}

const timeSlots: TimeSlot[] = [
  { value: 'morning', label: 'Morning', fullLabel: 'Morning (8AM - 12PM)', emoji: '🌅' },
  { value: 'afternoon', label: 'Afternoon', fullLabel: 'Afternoon (1PM - 5PM)', emoji: '☀️' },
  { value: 'evening', label: 'Evening', fullLabel: 'Evening (6PM - 10PM)', emoji: '🌙' },
]

interface AvailabilityPickerProps {
  /** Label for the availability picker */
  label: string
  /** Currently selected time slots */
  value: { morning: boolean; afternoon: boolean; evening: boolean }
  /** Callback when selection changes */
  onChange: (availability: { morning: boolean; afternoon: boolean; evening: boolean }) => void
  /** Custom validation error */
  error?: string
  /** Disabled state */
  disabled?: boolean
  /** Helper text */
  helperText?: string
  /** ARIA label */
  ariaLabel?: string
}

export const AvailabilityPicker = forwardRef<HTMLDivElement, AvailabilityPickerProps>(
  (
    {
      label,
      value,
      onChange,
      error,
      disabled = false,
      helperText,
      ariaLabel = 'Select available time slots',
    },
    ref
  ) => {
    const handleToggle = (slot: 'morning' | 'afternoon' | 'evening') => {
      const newValue = { ...value, [slot]: !value[slot] }
      onChange(newValue)
    }

    return (
      <div ref={ref} className="w-full" role="group" aria-label={ariaLabel}>
        <label className="block mb-2 text-sm font-medium text-sl-text-primary">
          {label} <span className="text-sl-error" aria-hidden="true">*</span>
        </label>
        {helperText && (
          <p className="mb-3 text-sm text-sl-text-secondary">{helperText}</p>
        )}

        <div className="grid grid-cols-1 gap-2" role="group" aria-label="Available time slots">
          {timeSlots.map((slot) => {
            const isSelected = value[slot.value] || false

            return (
              <label
                key={slot.value}
                className={cn(
                  'relative flex items-center gap-3 px-4 py-3 min-h-[56px] rounded-xl border-2 cursor-pointer transition-all duration-200',
                  'hover:border-sl-accent-secondary/50 hover:bg-sl-accent-secondary/10',
                  'focus-within:ring-2 focus-within:ring-sl-accent-secondary focus-within:ring-offset-2 focus-within:ring-offset-sl-bg-main',
                  isSelected && 'border-sl-accent-secondary bg-sl-accent-secondary/20',
                  disabled && 'opacity-50 cursor-not-allowed'
                )}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() => !disabled && handleToggle(slot.value)}
                  disabled={disabled}
                  className={cn(
                    'appearance-none h-5 w-5 rounded-md border transition-all duration-200 flex-shrink-0',
                    'checked:bg-sl-accent-secondary checked:border-sl-accent-secondary',
                    'focus:outline-none focus:ring-2 focus:ring-sl-accent-secondary focus:ring-offset-2 focus:ring-offset-sl-bg-main',
                  )}
                  aria-label={`${slot.label} availability`}
                  aria-checked={isSelected}
                />
                <span className="text-2xl" aria-hidden="true">{slot.emoji}</span>
                <span className="text-sm font-medium text-sl-text-primary flex-1">{slot.fullLabel}</span>
                {isSelected && (
                  <CheckCircle className="w-5 h-5 text-sl-accent-secondary animate-in scale-in" aria-hidden="true" />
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

AvailabilityPicker.displayName = 'AvailabilityPicker'

// Specialized variants for Student/Tutor contexts
export const StudentAvailabilityPicker = forwardRef<HTMLDivElement, Omit<AvailabilityPickerProps, 'label'>>(
  ({ ...props }, ref) => (
    <AvailabilityPicker
      ref={ref}
      label="Availability"
      helperText="Select when you're available for tutoring sessions"
      ariaLabel="Select your available time slots as a student"
      {...props}
    />
  )
)

StudentAvailabilityPicker.displayName = 'StudentAvailabilityPicker'

export const TutorAvailabilityPicker = forwardRef<HTMLDivElement, Omit<AvailabilityPickerProps, 'label'>>(
  ({ ...props }, ref) => (
    <AvailabilityPicker
      ref={ref}
      label="Tutor Availability"
      helperText="Select when you're available for tutoring sessions"
      ariaLabel="Select your available time slots as a tutor"
      {...props}
    />
  )
)

TutorAvailabilityPicker.displayName = 'TutorAvailabilityPicker'

export { timeSlots }
export type { AvailabilityPickerProps }