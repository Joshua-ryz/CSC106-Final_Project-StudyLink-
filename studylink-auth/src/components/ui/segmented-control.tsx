'use client'

import * as React from 'react'
import * as ToggleGroupPrimitive from '@radix-ui/react-toggle-group'
import { cn } from '@/utils'

export type SegmentedControlVariant = 'flex' | 'grid'

export interface SegmentedControlItem {
  value: string
  label: string
  subLabel?: string
  icon?: React.ReactNode
}

export interface SegmentedControlProps {
  items: SegmentedControlItem[]
  value?: string
  onValueChange?: (value: string) => void
  disabled?: boolean
  className?: string
  'aria-label'?: string
  variant?: SegmentedControlVariant
  /** Show item sub-labels on small screens too (default: hidden below the sm breakpoint) */
  showSubLabelOnMobile?: boolean
}

const ToggleGroup = React.forwardRef<
  HTMLDivElement,
  SegmentedControlProps
>(({ className, items, value, onValueChange, disabled, variant = 'flex', showSubLabelOnMobile = false, ...props }, ref) => {
  const isGrid = variant === 'grid'

  return (
    <ToggleGroupPrimitive.Root
      ref={ref}
      className={cn(
        isGrid
          ? 'w-full grid grid-cols-3 gap-1 p-1 rounded-xl bg-sl-bg-input'
          : 'inline-flex items-center rounded-xl bg-sl-bg-input p-1 w-full',
        className
      )}
      type="single"
      value={value}
      onValueChange={onValueChange as (value: string) => void}
      disabled={disabled}
      {...props}
    >
      {items.map((item) => (
        <ToggleGroupItem
          key={item.value}
          value={item.value}
          label={item.label}
          subLabel={item.subLabel}
          icon={item.icon}
          isGrid={isGrid}
          showSubLabelOnMobile={showSubLabelOnMobile}
        />
      ))}
    </ToggleGroupPrimitive.Root>
  )
})
ToggleGroup.displayName = 'SegmentedControl'

interface ToggleGroupItemProps {
  value: string
  label: string
  subLabel?: string
  icon?: React.ReactNode
  className?: string
  isGrid?: boolean
  showSubLabelOnMobile?: boolean
}

const ToggleGroupItem = React.forwardRef<
  React.ElementRef<typeof ToggleGroupPrimitive.Item>,
  ToggleGroupItemProps
>(({ className, value, label, subLabel, icon, isGrid = false, showSubLabelOnMobile = false, ...props }, ref) => (
  <ToggleGroupPrimitive.Item
    ref={ref}
    value={value}
    className={cn(
      isGrid
        ? 'w-full min-w-0 min-h-14 flex flex-col items-center justify-center text-center rounded-lg whitespace-nowrap'
        : 'relative flex items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-medium min-w-[80px] touch-target',
      'transition-all duration-200',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card',
      isGrid
        ? 'data-[state=on]:bg-sl-accent-primary data-[state=on]:text-white data-[state=on]:shadow-glow-primary data-[state=off]:text-sl-text-secondary data-[state=off]:hover:text-sl-text-primary data-[state=off]:hover:bg-sl-bg-secondary/50'
        : 'data-[state=on]:bg-sl-accent-primary data-[state=on]:text-white data-[state=on]:shadow-glow-primary data-[state=off]:text-sl-text-secondary data-[state=off]:hover:text-sl-text-primary data-[state=off]:hover:bg-sl-bg-secondary',
      'data-[disabled]:opacity-50 data-[disabled]:cursor-not-allowed',
      className
    )}
    {...props}
  >
    {icon && <span className={cn('flex-shrink-0', isGrid && 'mb-1')} aria-hidden="true">{icon}</span>}
    <div className={cn('flex flex-col items-center leading-tight', isGrid && 'w-full')}>
      <span className={cn(isGrid ? 'font-semibold text-sm' : 'font-medium text-sm')}>{label}</span>
      {subLabel && <span className={cn('hidden sm:block text-[11px] font-normal opacity-80', showSubLabelOnMobile && 'block', isGrid && 'mt-0.5')}>{subLabel}</span>}
    </div>
  </ToggleGroupPrimitive.Item>
))
ToggleGroupItem.displayName = 'SegmentedControlItem'

export { ToggleGroup }