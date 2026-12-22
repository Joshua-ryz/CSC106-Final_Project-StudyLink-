'use client'

import * as React from 'react'
import { Clock, Sunrise, Sun, Moon } from 'lucide-react'
import { cn } from '@/utils'

interface TimeSlotGridProps {
  value?: string
  onChange: (time: string) => void
  availableSlots: string[]
  selectedDate?: string
  disabled?: boolean
  className?: string
}

const TIME_GROUPS = {
  Morning: {
    label: 'Morning',
    icon: Sunrise,
    slots: ['06:00', '06:30', '07:00', '07:30', '08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30'],
  },
  Afternoon: {
    label: 'Afternoon',
    icon: Sun,
    slots: ['12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '15:00', '15:30', '16:00', '16:30', '17:00', '17:30'],
  },
  Evening: {
    label: 'Evening',
    icon: Moon,
    slots: ['18:00', '18:30', '19:00', '19:30', '20:00', '20:30', '21:00', '21:30', '22:00'],
  },
} as const

type GroupKey = keyof typeof TIME_GROUPS

export function TimeSlotGrid({ value, onChange, availableSlots, selectedDate, disabled, className }: TimeSlotGridProps) {
  const now = React.useMemo(() => new Date(), [])
  const todayStr = now.toISOString().split('T')[0]
  const currentTime = now.getHours() * 60 + now.getMinutes()

  const isSlotAvailable = (slot: string) => {
    if (!selectedDate) return false
    return availableSlots.includes(slot)
  }

  const isSlotInPast = (slot: string) => {
    if (selectedDate !== todayStr) return false
    const [hours, minutes] = slot.split(':').map(Number)
    return hours * 60 + minutes <= currentTime
  }

  const isSlotDisabled = (slot: string) => {
    if (disabled) return true
    if (!isSlotAvailable(slot)) return true
    if (isSlotInPast(slot)) return true
    return false
  }

  const formatTimeLabel = (slot: string) => {
    const [hours, minutes] = slot.split(':').map(Number)
    const period = hours >= 12 ? 'PM' : 'AM'
    const displayHours = hours % 12 || 12
    return `${displayHours}:${minutes.toString().padStart(2, '0')} ${period}`
  }

  const groups = Object.entries(TIME_GROUPS) as [GroupKey, typeof TIME_GROUPS[GroupKey]][]

  const hasAnyAvailableSlots = groups.some(([, group]) =>
    group.slots.some(slot => isSlotAvailable(slot) && !isSlotInPast(slot))
  )

  // No date chosen yet: show a placeholder instead of rendering an empty section
  if (!selectedDate) {
    return (
      <div className={cn('w-full py-8 px-4 text-center', className)}>
        <div className="flex flex-col items-center gap-2 text-sl-text-muted">
          <Clock className="w-8 h-8 opacity-50" aria-hidden="true" />
          <p className="text-sm font-medium">
            {disabled ? 'Select a tutor and a date to see available times' : 'Select a date to see available times'}
          </p>
        </div>
      </div>
    )
  }

  if (!hasAnyAvailableSlots && selectedDate) {
    return (
      <div className={cn('w-full py-8 text-center', className)}>
        <div className="flex flex-col items-center gap-2 text-sl-text-muted">
          <Clock className="w-8 h-8 opacity-50" aria-hidden="true" />
          <p className="text-sm font-medium">No available slots for this date</p>
          <p className="text-xs">Please select a different date</p>
        </div>
      </div>
    )
  }

  return (
    <div className={cn('w-full space-y-4', className)} role="group" aria-label="Available time slots" aria-disabled={disabled}>
      {groups.map(([groupKey, group]) => {
        const availableInGroup = group.slots.filter(slot => isSlotAvailable(slot))
        const hasAvailable = availableInGroup.length > 0

        if (!hasAvailable) return null

        const Icon = group.icon

        return (
          <div key={groupKey} className="space-y-2">
            {/* Group Header */}
            <div className="flex items-center gap-2 px-1">
              <Icon className="w-4 h-4 text-sl-accent-primary/80" aria-hidden="true" />
              <h4 className="text-xs font-semibold text-sl-text-secondary uppercase tracking-wider flex-1">
                {group.label}
              </h4>
              <div className="h-px flex-1 bg-sl-border" aria-hidden="true" />
            </div>

            {/* Slot Grid - 3 columns */}
            <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={`${group.label} time slots`}>
              {group.slots.map((slot) => {
                const available = isSlotAvailable(slot)
                const inPast = isSlotInPast(slot)
                const disabled_ = isSlotDisabled(slot)
                const selected = value === slot

                if (!available) return null

                return (
                  <button
                    key={slot}
                    type="button"
                    onClick={() => !disabled_ && onChange(slot)}
                    disabled={disabled_}
                    className={cn(
                      'relative flex flex-col items-center justify-center gap-1 px-2 py-2.5 rounded-xl border transition-all duration-200',
                      'min-h-[56px] touch-target',
                      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card',
                      inPast
                        ? 'opacity-40 cursor-not-allowed border-sl-border bg-sl-bg-secondary text-sl-text-muted'
                        : selected
                          ? 'border-sl-accent-primary bg-sl-accent-primary/10 text-sl-accent-primary shadow-glow-primary'
                          : disabled_
                            ? 'opacity-50 cursor-not-allowed border-sl-border bg-sl-bg-secondary text-sl-text-muted'
                            : 'border-sl-border bg-sl-bg-input text-sl-text-primary hover:border-sl-accent-primary/50 hover:bg-sl-accent-primary/5 active:bg-sl-accent-primary/10'
                    )}
                    aria-pressed={selected}
                    aria-disabled={disabled_}
                    aria-label={formatTimeLabel(slot)}
                    role="radio"
                  >
                    <span className={cn(
                      'text-sm font-semibold tabular-nums transition-colors',
                      selected ? 'text-sl-accent-primary' : inPast ? 'text-sl-text-muted' : 'text-sl-text-primary'
                    )}>
                      {formatTimeLabel(slot)}
                    </span>
                    {inPast && (
                      <span className="text-[10px] font-medium text-sl-text-muted uppercase tracking-wider">
                        Past
                      </span>
                    )}
                  </button>
                )
              })}
            </div>
          </div>
        )
      })}

      {value && (
        <div className="mt-4 p-3 bg-sl-bg-secondary rounded-xl border border-sl-border animate-fade-in">
          <div className="flex items-center gap-2 text-sm">
            <Clock className="w-4 h-4 text-sl-accent-primary" aria-hidden="true" />
            <span className="text-sl-text-secondary">Selected:</span>
            <span className="font-semibold text-sl-text-primary">
              {formatTimeLabel(value)}
            </span>
          </div>
        </div>
      )}

      <style>{`
        @keyframes fade-in {
          from { opacity: 0; transform: translateY(-4px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .animate-fade-in {
          animation: fade-in 0.2s ease-out forwards;
        }
        @media (prefers-reduced-motion: reduce) {
          .animate-fade-in { animation: none; }
        }
      `}</style>
    </div>
  )
}