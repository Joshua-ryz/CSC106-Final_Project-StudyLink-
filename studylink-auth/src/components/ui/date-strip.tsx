'use client'

import * as React from 'react'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { DayPicker } from 'react-day-picker'
import { cn, formatDate } from '@/utils'
import { format, addDays, addMonths, subMonths, startOfMonth, isSameMonth, isSameDay, isBefore, startOfDay } from 'date-fns'

interface DateStripProps {
  value?: string
  onChange: (date: string) => void
  disabled?: boolean
  minDate?: Date
  maxDate?: Date
  className?: string
}

const CHIP_COUNT = 7

export function DateStrip({ value, onChange, disabled, minDate, maxDate, className }: DateStripProps) {
  const [isCalendarOpen, setIsCalendarOpen] = React.useState(false)
  const [calendarMonth, setCalendarMonth] = React.useState(() => {
    if (value) return startOfMonth(new Date(value))
    return startOfMonth(minDate || new Date())
  })

  const selectedDate = React.useMemo(() => value ? new Date(value) : undefined, [value])
  const today = React.useMemo(() => startOfDay(new Date()), [])
  const effectiveMinDate = React.useMemo(() => minDate ? startOfDay(minDate) : today, [minDate, today])

  const handleDateSelect = (date: Date | undefined) => {
    if (!date) return
    if (disabled) return
    if (isBefore(startOfDay(date), effectiveMinDate)) return
    if (maxDate && isBefore(maxDate, startOfDay(date))) return

    const formatted = format(date, 'yyyy-MM-dd')
    onChange(formatted)
    setIsCalendarOpen(false)
  }

  const handleChipSelect = (date: Date) => {
    if (disabled) return
    if (isBefore(startOfDay(date), effectiveMinDate)) return
    if (maxDate && isBefore(maxDate, startOfDay(date))) return

    const formatted = format(date, 'yyyy-MM-dd')
    onChange(formatted)
  }

  const generateChips = () => {
    const chips: Date[] = []
    const start = effectiveMinDate

    for (let i = 0; i < CHIP_COUNT; i++) {
      chips.push(addDays(start, i))
    }
    return chips
  }

  const chips = generateChips()

  const goToPrevMonth = () => {
    setCalendarMonth(subMonths(calendarMonth, 1))
  }

  const goToNextMonth = () => {
    setCalendarMonth(addMonths(calendarMonth, 1))
  }

  const isDateDisabled = (date: Date) => {
    if (isBefore(startOfDay(date), effectiveMinDate)) return true
    if (maxDate && isBefore(maxDate, startOfDay(date))) return true
    return false
  }

  const isSelected = (date: Date) => {
    return selectedDate && isSameDay(date, selectedDate)
  }

  const isToday = (date: Date) => {
    return isSameDay(date, today)
  }

  return (
    <div className={cn('w-full', className)}>
      {/* Horizontal Chip Strip
          - px-4 py-3: equal breathing room on every side so the selected border + glow are never clipped
          - w-max + mx-auto on the inner row: centers the chips when they fit (desktop) and
            degrades to normal left-aligned sideways scrolling on small screens
          - scroll-smooth + snap-proximity + scroll-padding: smooth, unclipped snapping on phones */}
      <div
        className="overflow-x-auto scroll-smooth snap-x snap-proximity px-4 py-3 [scroll-padding-inline:1rem] no-scrollbar"
        role="group"
        aria-label="Available dates"
        aria-disabled={disabled}
      >
        <div className="flex w-max mx-auto gap-2">
          {chips.map((chip) => (
            <button
              key={chip.toISOString()}
              type="button"
              onClick={() => handleChipSelect(chip)}
              disabled={disabled || isDateDisabled(chip)}
              className={cn(
                'flex-shrink-0 flex flex-col items-center justify-center gap-1 snap-start rounded-xl border transition-all duration-200',
                'w-[72px] h-[88px] touch-target',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card',
                isDateDisabled(chip)
                  ? 'opacity-40 cursor-not-allowed border-sl-border bg-sl-bg-secondary text-sl-text-muted'
                  : isSelected(chip)
                    ? 'border-sl-accent-primary bg-sl-accent-primary/10 text-sl-accent-primary shadow-glow-primary'
                    : isToday(chip)
                      ? 'border-sl-accent-primary/50 bg-sl-accent-primary/5 text-sl-text-primary'
                      : 'border-sl-border bg-sl-bg-input text-sl-text-primary hover:border-sl-accent-primary/50 hover:bg-sl-accent-primary/5'
              )}
              aria-pressed={isSelected(chip) ? 'true' : 'false'}
              aria-disabled={disabled || isDateDisabled(chip)}
              aria-label={format(chip, 'EEEE, MMMM d')}
            >
              <span className="text-xs font-medium text-sl-text-secondary uppercase tracking-wider">
                {format(chip, 'EEE')}
              </span>
              <span className={cn(
                'text-2xl font-bold tabular-nums',
                isSelected(chip) ? 'text-sl-accent-primary' : 'text-sl-text-primary'
              )}>
                {format(chip, 'd')}
              </span>
              <span className="text-xs font-medium text-sl-text-secondary uppercase tracking-wider">
                {format(chip, 'MMM')}
              </span>
            </button>
          ))}

          {/* More Dates Button - same size as the date cards, icon centered above the text */}
          <button
            type="button"
            onClick={() => setIsCalendarOpen(true)}
            disabled={disabled}
            className={cn(
              'flex-shrink-0 flex flex-col items-center justify-center gap-1 snap-start rounded-xl border transition-all duration-200',
              'w-[72px] h-[88px] touch-target',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card',
              disabled
                ? 'opacity-50 cursor-not-allowed border-sl-border bg-sl-bg-secondary text-sl-text-muted'
                : 'border-sl-border bg-sl-bg-input text-sl-text-primary hover:border-sl-accent-primary/50 hover:bg-sl-accent-primary/5'
            )}
            aria-label="Open calendar to select more dates"
          >
            <Calendar className="w-5 h-5 text-sl-text-secondary" aria-hidden="true" />
            <span className="text-xs font-medium text-sl-text-secondary">More</span>
            <span className="text-xs font-medium text-sl-text-secondary">Dates</span>
          </button>
        </div>
      </div>

      {/* Calendar Popover */}
      <DialogPrimitive.Root open={isCalendarOpen} onOpenChange={setIsCalendarOpen}>
        <DialogPrimitive.Portal>
          <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />

          <DialogPrimitive.Content className={cn(
            'fixed left-1/2 top-1/2 z-[51] w-full max-w-sm -translate-x-1/2 -translate-y-1/2 rounded-2xl border border-sl-border bg-sl-bg-card p-4 shadow-xl',
            'data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[state=closed]:slide-out-to-left-1/2 data-[state=closed]:slide-out-to-top-[48%] data-[state=open]:slide-in-from-left-1/2 data-[state=open]:slide-in-from-top-[48%]',
            '@media (prefers-reduced-motion: reduce) { animation: none !important; }'
          )} style={{ maxHeight: '90vh', overflow: 'auto' }}>

            {/* Calendar Header */}
            <div className="flex items-center justify-between mb-4">
              <DialogPrimitive.Close
                className="p-1.5 rounded-lg text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors touch-target"
                aria-label="Close calendar"
              >
                <X className="w-5 h-5" />
              </DialogPrimitive.Close>

              <div className="flex-1 flex items-center justify-center">
                <button
                  type="button"
                  onClick={goToPrevMonth}
                  disabled={minDate && isSameMonth(calendarMonth, startOfMonth(minDate))}
                  className="p-1.5 rounded-lg text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors touch-target disabled:opacity-40 disabled:cursor-not-allowed"
                  aria-label="Previous month"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>

                <span className="mx-4 text-base font-semibold text-sl-text-primary">
                  {format(calendarMonth, 'MMMM yyyy')}
                </span>

                <button
                  type="button"
                  onClick={goToNextMonth}
                  disabled={maxDate && isSameMonth(calendarMonth, startOfMonth(maxDate))}
                  className="p-1.5 rounded-lg text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors touch-target disabled:opacity-40 disabled:cursor-not-allowed"
                  aria-label="Next month"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>

              <div className="w-10" />
            </div>

            {/* Calendar */}
            <DayPicker
              mode="single"
              required={false}
              selected={selectedDate}
              onSelect={handleDateSelect}
              month={calendarMonth}
              numberOfMonths={1}
              showOutsideDays={false}
              fixedWeeks={false}
              disabled={(date) => {
                if (isBefore(startOfDay(date), effectiveMinDate)) return true
                if (maxDate && isBefore(maxDate, startOfDay(date))) return true
                return false
              }}
              classNames={{
                root: 'w-full',
                month: 'space-y-2',
                month_grid: 'w-full border-collapse',
                nav: 'hidden',
                weeks: 'flex flex-col',
                week: 'flex',
                weekdays: 'flex',
                weekday: 'w-[14.28%] text-center text-xs font-medium text-sl-text-muted py-1',
                day: 'w-[14.28%] h-10 relative',
                day_button: cn(
                  'w-full h-full flex items-center justify-center rounded-lg text-sm font-medium transition-all duration-150',
                  'touch-target',
                  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card',
                  'data-[selected]:bg-sl-accent-primary data-[selected]:text-white data-[selected]:shadow-glow-primary',
                  'data-[today]:bg-sl-accent-primary/10 data-[today]:text-sl-accent-primary data-[today]:font-bold',
                  'data-[disabled]:opacity-40 data-[disabled]:cursor-not-allowed',
                  'data-[outside]:opacity-0',
                  'hover:data-[selected=false]:data-[disabled=false]:data-[today=false]:bg-sl-bg-secondary hover:data-[selected=false]:data-[disabled=false]:data-[today=false]:text-sl-text-primary'
                ),
              }}
            />

            {/* Selected Date Display */}
            {selectedDate && (
              <div className="mt-4 p-3 bg-sl-bg-secondary rounded-xl border border-sl-border">
                <p className="text-sm text-sl-text-secondary">Selected:</p>
                <p className="text-base font-semibold text-sl-text-primary">
                  {formatDate(selectedDate)}
                </p>
              </div>
            )}

            {/* Confirm Button */}
            <button
              type="button"
              onClick={() => setIsCalendarOpen(false)}
              disabled={!selectedDate}
              className={cn(
                'mt-4 w-full py-3 px-4 rounded-xl font-semibold text-sm transition-all duration-200',
                'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card',
                selectedDate
                  ? 'bg-sl-accent-primary text-white hover:bg-sl-accent-primary/90 hover:shadow-glow-primary hover:-translate-y-0.5'
                  : 'bg-sl-border text-sl-text-muted cursor-not-allowed'
              )}
            >
              {selectedDate ? 'Confirm Selection' : 'Select a date'}
            </button>
          </DialogPrimitive.Content>
        </DialogPrimitive.Portal>
      </DialogPrimitive.Root>
    </div>
  )
}

// Add no-scrollbar utility
const style = document.createElement('style')
style.textContent = `
  .no-scrollbar {
    -ms-overflow-style: none;
    scrollbar-width: none;
  }
  .no-scrollbar::-webkit-scrollbar {
    display: none;
  }
`
if (typeof document !== 'undefined' && !document.querySelector('#date-strip-styles')) {
  style.id = 'date-strip-styles'
  document.head.appendChild(style)
}