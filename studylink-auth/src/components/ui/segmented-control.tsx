'use client'

import * as React from 'react'
import * as ToggleGroupPrimitive from '@radix-ui/react-toggle-group'
import { cn } from '@/utils'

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
}

const ToggleGroup = React.forwardRef<
  HTMLDivElement,
  SegmentedControlProps
>(({ className, items, value, onValueChange, disabled, ...props }, ref) => (
  <ToggleGroupPrimitive.Root
    ref={ref}
    className={cn(
      'inline-flex items-center rounded-xl bg-sl-bg-input p-1 w-full',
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
      />
    ))}
  </ToggleGroupPrimitive.Root>
))
ToggleGroup.displayName = 'SegmentedControl'

interface ToggleGroupItemProps {
  value: string
  label: string
  subLabel?: string
  icon?: React.ReactNode
  className?: string
}

const ToggleGroupItem = React.forwardRef<
  React.ElementRef<typeof ToggleGroupPrimitive.Item>,
  ToggleGroupItemProps
>(({ className, value, label, subLabel, icon, ...props }, ref) => (
  <ToggleGroupPrimitive.Item
    ref={ref}
    value={value}
    className={cn(
      'relative flex items-center justify-center gap-1.5 rounded-lg px-4 py-2.5 text-sm font-medium transition-all duration-200',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card',
      'data-[state=on]:bg-sl-accent-primary data-[state=on]:text-white data-[state=on]:shadow-glow-primary',
      'data-[state=off]:text-sl-text-secondary data-[state=off]:hover:text-sl-text-primary data-[state=off]:hover:bg-sl-bg-secondary',
      'data-[disabled]:opacity-50 data-[disabled]:cursor-not-allowed',
      'min-w-[80px] touch-target',
      className
    )}
    {...props}
  >
    {icon && <span className="flex-shrink-0" aria-hidden="true">{icon}</span>}
    <div className="flex flex-col items-center leading-tight">
      <span>{label}</span>
      {subLabel && <span className="text-[11px] font-normal opacity-80">{subLabel}</span>}
    </div>
  </ToggleGroupPrimitive.Item>
))
ToggleGroupItem.displayName = 'SegmentedControlItem'

export { ToggleGroup }