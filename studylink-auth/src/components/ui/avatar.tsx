import { useState } from 'react'
import { cn } from '@/utils'
import { forwardRef, type ImgHTMLAttributes } from 'react'

export interface AvatarProps extends ImgHTMLAttributes<HTMLImageElement> {
  /** The source URL for the avatar image */
  src?: string
  /** Alt text for the avatar */
  alt?: string
  /** Fallback text (initials) when no image is available */
  fallback?: string
  /** Size variant */
  size?: 'sm' | 'md' | 'lg' | 'xl'
  /** Shape variant */
  shape?: 'circle' | 'square'
}

const sizeClasses = {
  sm: 'w-8 h-8 text-xs',
  md: 'w-10 h-10 text-sm',
  lg: 'w-12 h-12 text-base',
  xl: 'w-16 h-16 text-lg',
}

const shapeClasses = {
  circle: 'rounded-full',
  square: 'rounded-xl',
}

export const Avatar = forwardRef<HTMLImageElement, AvatarProps>(
  ({ src, alt, fallback, size = 'md', shape = 'circle', className, ...props }, ref) => {
    const [imageError, setImageError] = useState(false)

    const handleError = () => {
      setImageError(true)
    }

    const containerClasses = cn(
      'inline-flex shrink-0 overflow-hidden',
      sizeClasses[size],
      shapeClasses[shape],
      className
    )

    const fallbackClasses = cn(
      'inline-flex items-center justify-center font-medium bg-sl-accent-primary/10 text-sl-accent-primary',
      'w-full h-full',
      shapeClasses[shape]
    )

    const imgClasses = cn(
      'w-full h-full object-cover',
      shapeClasses[shape]
    )

    // If image failed to load or no src provided, show fallback
    if (imageError || !src) {
      return (
        <div
          ref={ref}
          className={containerClasses}
          aria-label={alt || fallback || 'Avatar'}
          {...props}
        >
          <div className={fallbackClasses}>
            {fallback || '?'}
          </div>
        </div>
      )
    }

    return (
      <div className={containerClasses}>
        <img
          ref={ref}
          src={src}
          alt={alt || fallback || 'Avatar'}
          onError={handleError}
          className={imgClasses}
          {...props}
        />
      </div>
    )
  }
)

Avatar.displayName = 'Avatar'