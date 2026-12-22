import * as React from 'react'
import * as SelectPrimitive from '@radix-ui/react-select'
import { ChevronDown, ChevronUp } from 'lucide-react'
import { cn } from '@/utils'

const Select = SelectPrimitive.Root
const SelectGroup = SelectPrimitive.Group

const SelectTrigger = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Trigger> & {
    leadingIcon?: React.ReactNode
    highlight?: boolean
    placeholder?: string
    className?: string
  }
>(({ className, leadingIcon, highlight, placeholder, ...props }, ref) => (
  <SelectPrimitive.Trigger
    ref={ref}
    className={cn(
      'flex h-13 w-full items-center justify-between rounded-xl bg-sl-bg-input border border-sl-border px-4 py-3 text-sl-text-primary placeholder:text-sl-text-muted transition-all duration-200',
      'hover:border-sl-accent-primary/50 focus:border-sl-accent-primary focus:ring-2 focus:ring-sl-accent-primary/20 focus:outline-none',
      'data-[placeholder]:text-sl-text-muted data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50',
      highlight && 'border-sl-accent-primary bg-sl-accent-primary/5',
      className
    )}
    {...props}
  >
    {leadingIcon && <span className="mr-3 flex-shrink-0 text-sl-text-muted">{leadingIcon}</span>}
    <SelectPrimitive.Value placeholder={placeholder} />
    <SelectPrimitive.Icon>
      <ChevronDown className="h-4 w-4 text-sl-text-muted transition-transform duration-200 data-[state=open]:rotate-180" />
    </SelectPrimitive.Icon>
  </SelectPrimitive.Trigger>
))
SelectTrigger.displayName = SelectPrimitive.Trigger.displayName

const SelectScrollUpButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollUpButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollUpButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollUpButton
    ref={ref}
    className={cn('flex cursor-default items-center justify-center py-1', className)}
    {...props}
  >
    <ChevronUp className="h-4 w-4" />
  </SelectPrimitive.ScrollUpButton>
))
SelectScrollUpButton.displayName = SelectPrimitive.ScrollUpButton.displayName

const SelectScrollDownButton = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.ScrollDownButton>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.ScrollDownButton>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.ScrollDownButton
    ref={ref}
    className={cn('flex cursor-default items-center justify-center py-1', className)}
    {...props}
  >
    <ChevronDown className="h-4 w-4" />
  </SelectPrimitive.ScrollDownButton>
))
SelectScrollDownButton.displayName = SelectPrimitive.ScrollDownButton.displayName

/**
 * Minimum usable list height in px. If less than this fits below the field,
 * the list opens upward instead (where there is usually more room).
 */
const MIN_LIST_HEIGHT = 160

const SelectContent = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Content> & {
    maxHeight?: number
  }
>(({ className, maxHeight = 280, children, position = 'popper', sideOffset = 4, style, ...props }, ref) => (
  <SelectPrimitive.Portal>
    <SelectPrimitive.Content
      ref={ref}
      className={cn(
        'relative z-50 overflow-hidden rounded-xl border border-sl-border bg-sl-bg-card text-sl-text-primary shadow-lg data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2',
        className
      )}
      style={{
        // Fit the list into the space available on the side it opens:
        // - Radix prefers opening downward; the list shrinks to the available
        //   height so it stays fully visible (and scrollable) instead of
        //   covering the card above on small screens.
        // - It only flips upward (Radix collision handling) when even the
        //   minimum usable height does not fit below the field.
        // --radix-select-content-available-height is provided by the Radix popper.
        maxHeight: `min(${maxHeight}px, max(${MIN_LIST_HEIGHT}px, var(--radix-select-content-available-height, ${MIN_LIST_HEIGHT}px)))`,
        ...style,
      }}
      position={position}
      sideOffset={sideOffset}
      {...props}
    >
      <SelectScrollUpButton />
      <SelectPrimitive.Viewport className="p-1">
        <SelectGroup>{children}</SelectGroup>
      </SelectPrimitive.Viewport>
      <SelectScrollDownButton />
    </SelectPrimitive.Content>
  </SelectPrimitive.Portal>
))
SelectContent.displayName = SelectPrimitive.Content.displayName

const SelectLabel = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Label>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Label> & {
    inset?: boolean
  }
>(({ className, inset, ...props }, ref) => (
  <SelectPrimitive.Label
    ref={ref}
    className={cn('py-1.5 px-3 text-sm font-semibold text-sl-text-secondary', inset && 'pl-8', className)}
    {...props}
  />
))
SelectLabel.displayName = SelectPrimitive.Label.displayName

const SelectItem = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Item>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Item> & {
    inset?: boolean
    leadingIcon?: React.ReactNode
  }
>(({ className, children, inset, disabled, leadingIcon, ...props }, ref) => (
  <SelectPrimitive.Item
    ref={ref}
    className={cn(
      'relative flex w-full cursor-default select-none items-center rounded-lg py-2.5 px-3 text-sm outline-none transition-colors',
      'focus:bg-sl-accent-primary/10 focus:text-sl-accent-primary',
      'data-[highlighted]:bg-sl-accent-primary/10 data-[highlighted]:text-sl-accent-primary',
      'data-[state=checked]:bg-sl-accent-primary/10 data-[state=checked]:text-sl-accent-primary',
      'data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
      inset && 'pl-8',
      className
    )}
    disabled={disabled}
    {...props}
  >
    {leadingIcon && <span className="mr-3 flex-shrink-0 text-sl-text-muted">{leadingIcon}</span>}
    <SelectPrimitive.ItemText>{children}</SelectPrimitive.ItemText>
  </SelectPrimitive.Item>
))
SelectItem.displayName = SelectPrimitive.Item.displayName

const SelectSeparator = React.forwardRef<
  React.ElementRef<typeof SelectPrimitive.Separator>,
  React.ComponentPropsWithoutRef<typeof SelectPrimitive.Separator>
>(({ className, ...props }, ref) => (
  <SelectPrimitive.Separator
    ref={ref}
    className={cn('-mx-1 my-1 h-px bg-sl-border', className)}
    {...props}
  />
))
SelectSeparator.displayName = SelectPrimitive.Separator.displayName

export {
  Select,
  SelectGroup,
  SelectTrigger,
  SelectContent,
  SelectLabel,
  SelectItem,
  SelectSeparator,
  SelectScrollUpButton,
  SelectScrollDownButton,
}

// FormSelect - A complete select component for react-hook-form integration
export interface FormSelectProps extends React.ComponentPropsWithoutRef<typeof SelectPrimitive.Root> {
  placeholder?: string
  leadingIcon?: React.ReactNode
  highlight?: boolean
  className?: string
  children: React.ReactNode
}

const FormSelect = React.forwardRef<HTMLButtonElement, FormSelectProps>(
  ({ placeholder, leadingIcon, highlight, className, children, ...props }, ref) => {
    const { value, onValueChange, disabled, required, name, ...selectProps } = props

    return (
      <Select {...selectProps} value={value} onValueChange={onValueChange} disabled={disabled} required={required} name={name}>
        <SelectTrigger
          ref={ref}
          placeholder={placeholder}
          leadingIcon={leadingIcon}
          highlight={highlight}
          className={className}
        />
        {/* SelectContent renders its own scroll buttons + viewport + group,
            so options are passed through directly (no nested viewport). */}
        <SelectContent position="popper" sideOffset={4}>
          {children}
        </SelectContent>
      </Select>
    )
  }
)
FormSelect.displayName = 'FormSelect'

export { FormSelect }