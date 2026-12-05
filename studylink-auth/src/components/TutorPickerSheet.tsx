/**
 * TutorPickerSheet Component
 * Bottom sheet on mobile, centered dialog on desktop for selecting a tutor
 * Features: client-side search, subject filters, sorting, recent tutors
 * Visual redesign: gradient avatars, staggered animations, accessibility
 * Renders via React Portal to document.body for proper fixed positioning
 * Fixed: touch scrolling, compact filters, proper card layout, user exclusion
 */

import {
  useState,
  useEffect,
  useCallback,
  useRef,
  useMemo,
} from 'react'
import { createPortal } from 'react-dom'
import { X, Search, Check, Clock, Star, Users, XCircle, AlertCircle, RefreshCw, GripVertical, ChevronDown } from 'lucide-react'
import { cn, formatCurrency, getInitials } from '@/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Avatar } from '@/components/ui/avatar'
import { type Tutor, type Availability, type TimeSlot } from '@/services/tutorService'

interface TutorPickerSheetProps {
  isOpen: boolean
  onClose: () => void
  onSelect: (tutor: Tutor) => void
  tutors: Tutor[]
  selectedTutorId?: string
  initialTutorId?: string // For deep linking
  currentUserId?: string // To exclude logged-in user
  recentTutorIds?: string[] // Recent tutors from session history (up to 5)
  isLoading?: boolean
  error?: string | null
  onRetry?: () => void
}

export function TutorPickerSheet({
  isOpen,
  onClose,
  onSelect,
  tutors: allTutors,
  selectedTutorId,
  initialTutorId,
  currentUserId,
  recentTutorIds = [],
  isLoading = false,
  error = null,
  onRetry,
}: TutorPickerSheetProps) {
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | undefined>(undefined)
  const [sortBy, setSortBy] = useState<'rating' | 'reviews' | 'name' | 'soonest_available'>('rating')
  const [availableOnly, setAvailableOnly] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [sortMenuOpen, setSortMenuOpen] = useState(false)

  const sheetRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)
  const sortButtonRef = useRef<HTMLDivElement>(null)
  const previousActiveElement = useRef<HTMLElement | null>(null)
  const initialSelectionHandled = useRef(false)

  const handleSortChange = useCallback((value: string) => {
    setSortBy(value as 'rating' | 'reviews' | 'name' | 'soonest_available')
    setSortMenuOpen(false)
  }, [])

  // Debounce search query (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchQuery])

  // Mount tracking for SSR safety
  useEffect(() => {
    setMounted(true)
  }, [])

  // Extract unique subjects from tutors
  const subjects = useMemo(() => {
    const subjectSet = new Set<string>()
    allTutors.forEach(tutor => {
      tutor.subjects.forEach(s => subjectSet.add(s))
    })
    return Array.from(subjectSet).sort()
  }, [allTutors])

  // Check if a tutor has availability
  const hasAvailability = useCallback((tutor: Tutor) => {
    const avail = tutor.availability
    return Object.values(avail).some(day => day && Object.values(day).some(v => v))
  }, [])

  // Get availability hint text
  const getAvailabilityHint = useCallback((tutor: Tutor) => {
    if (!hasAvailability(tutor)) {
      return { text: 'No availability set', variant: 'muted' as const }
    }
    const avail = tutor.availability
    const days: (keyof Availability)[] = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
    const today = new Date().getDay()

    // Check today first
    const todayKey = days[today]
    if (avail[todayKey] && Object.values(avail[todayKey]!).some(v => v)) {
      return { text: 'Available today', variant: 'success' as const }
    }

    // Find next available day
    for (let i = 1; i <= 7; i++) {
      const dayIndex = (today + i) % 7
      const dayKey = days[dayIndex]
      if (avail[dayKey] && Object.values(avail[dayKey]!).some(v => v)) {
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
        const timeSlots = avail[dayKey]!
        const times = []
        if (timeSlots.morning) times.push('AM')
        if (timeSlots.afternoon) times.push('PM')
        if (timeSlots.evening) times.push('Eve')
        return { text: `Next: ${dayNames[dayIndex]} ${times.join('/')}`, variant: 'info' as const }
      }
    }

    return { text: 'Available this week', variant: 'default' as const }
  }, [hasAvailability])

  // Filter and sort tutors client-side
  const filteredTutors = useMemo(() => {
    let result = [...allTutors]

    // Exclude current user if they're a tutor
    if (currentUserId) {
      result = result.filter(t => t.userId !== currentUserId)
    }

    // Search filter (name, subject, topic)
    if (debouncedSearch.trim()) {
      const query = debouncedSearch.toLowerCase().trim()
      result = result.filter(tutor =>
        tutor.name.toLowerCase().includes(query) ||
        tutor.subjects.some(s => s.toLowerCase().includes(query)) ||
        (tutor.bio?.toLowerCase().includes(query) ?? false)
      )
    }

    // Subject filter
    if (selectedSubjectId) {
      result = result.filter(tutor => tutor.subjects.includes(selectedSubjectId))
    }

    // Available this week filter
    if (availableOnly) {
      result = result.filter(tutor => hasAvailability(tutor))
    }

    // Sort
    switch (sortBy) {
      case 'rating':
        result.sort((a, b) => b.rating - a.rating)
        break
      case 'reviews':
        result.sort((a, b) => b.reviewCount - a.reviewCount)
        break
      case 'soonest_available':
        const todayIndex = new Date().getDay()
        const dayOrder: (keyof Availability)[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
        const slotOrder: Record<keyof TimeSlot, number> = { morning: 0, afternoon: 1, evening: 2 }
        result.sort((a, b) => {
          const getSoonestSlot = (tutor: Tutor): number => {
            const avail = tutor.availability || {}
            let bestDay = Infinity
            let bestSlot = Infinity

            for (let i = 0; i < 7; i++) {
              const dayIndex = (todayIndex + i) % 7
              const day = dayOrder[dayIndex]
              const slots = avail[day]
              if (slots) {
                for (const [slot, available] of Object.entries(slots)) {
                  if (available) {
                    const slotKey = slot as keyof TimeSlot
                    if (bestDay === Infinity || i < bestDay || (i === bestDay && slotOrder[slotKey] < bestSlot)) {
                      bestDay = i
                      bestSlot = slotOrder[slotKey]
                    }
                  }
                }
              }
            }

            if (bestDay === Infinity) return Infinity
            return bestDay * 10 + bestSlot
          }

          const aSoonest = getSoonestSlot(a)
          const bSoonest = getSoonestSlot(b)

          if (aSoonest === Infinity && bSoonest === Infinity) return 0
          if (aSoonest === Infinity) return 1
          if (bSoonest === Infinity) return -1
          return aSoonest - bSoonest
        })
        break
      case 'name':
        result.sort((a, b) => a.name.localeCompare(b.name))
        break
    }

    return result
  }, [allTutors, debouncedSearch, selectedSubjectId, sortBy, currentUserId, availableOnly, hasAvailability])

  // Extract recent tutors (not filtered by search/subject, but sorted by sortBy)
  const recentTutors = useMemo(() => {
    if (recentTutorIds.length === 0) return []
    const recent = allTutors.filter(t => recentTutorIds.includes(t.id))
    switch (sortBy) {
      case 'rating':
        recent.sort((a, b) => b.rating - a.rating)
        break
      case 'reviews':
        recent.sort((a, b) => b.reviewCount - a.reviewCount)
        break
      case 'soonest_available':
        const todayIndex = new Date().getDay()
        const dayOrder: (keyof Availability)[] = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']
        const slotOrder: Record<keyof TimeSlot, number> = { morning: 0, afternoon: 1, evening: 2 }
        recent.sort((a, b) => {
          const getSoonestSlot = (tutor: Tutor): number => {
            const avail = tutor.availability || {}
            let bestDay = Infinity
            let bestSlot = Infinity

            for (let i = 0; i < 7; i++) {
              const dayIndex = (todayIndex + i) % 7
              const day = dayOrder[dayIndex]
              const slots = avail[day]
              if (slots) {
                for (const [slot, available] of Object.entries(slots)) {
                  if (available) {
                    const slotKey = slot as keyof TimeSlot
                    if (bestDay === Infinity || i < bestDay || (i === bestDay && slotOrder[slotKey] < bestSlot)) {
                      bestDay = i
                      bestSlot = slotOrder[slotKey]
                    }
                  }
                }
              }
            }

            if (bestDay === Infinity) return Infinity
            return bestDay * 10 + bestSlot
          }

          const aSoonest = getSoonestSlot(a)
          const bSoonest = getSoonestSlot(b)

          if (aSoonest === Infinity && bSoonest === Infinity) return 0
          if (aSoonest === Infinity) return 1
          if (bSoonest === Infinity) return -1
          return aSoonest - bSoonest
        })
        break
      case 'name':
        recent.sort((a, b) => a.name.localeCompare(b.name))
        break
    }
    return recent
  }, [allTutors, recentTutorIds, sortBy])

  // Handle initial tutor selection from deep link (only once per initialTutorId)
  useEffect(() => {
    if (initialSelectionHandled.current) return
    if (initialTutorId && filteredTutors.length > 0) {
      const tutor = filteredTutors.find(t => t.id === initialTutorId)
      if (tutor) {
        onSelect(tutor)
        onClose()
        initialSelectionHandled.current = true
      }
    }
  }, [initialTutorId, filteredTutors, onSelect, onClose])

  // Reset initial selection flag when initialTutorId changes (e.g., different deep link)
  useEffect(() => {
    initialSelectionHandled.current = false
  }, [initialTutorId])

  // Focus management when sheet opens/closes
  useEffect(() => {
    if (isOpen) {
      previousActiveElement.current = document.activeElement as HTMLElement
      document.body.style.overflow = 'hidden' // Scroll lock
      // Only auto-focus on non-touch devices to prevent keyboard push on mobile
      const isTouchDevice = 'ontouchstart' in window || navigator.maxTouchPoints > 0
      if (!isTouchDevice) {
        setTimeout(() => searchInputRef.current?.focus(), 150)
      }
    } else {
      document.body.style.overflow = ''
      if (previousActiveElement.current) {
        previousActiveElement.current.focus()
      }
    }
  }, [isOpen])

  // Focus trap
  useEffect(() => {
    if (!isOpen) return

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }

      if (e.key === 'Tab') {
        const focusableElements = sheetRef.current?.querySelectorAll<HTMLElement>(
          'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'
        )
        if (!focusableElements || focusableElements.length === 0) return

        const firstElement = focusableElements[0]
        const lastElement = focusableElements[focusableElements.length - 1]

        if (e.shiftKey && document.activeElement === firstElement) {
          e.preventDefault()
          lastElement.focus()
        } else if (!e.shiftKey && document.activeElement === lastElement) {
          e.preventDefault()
          firstElement.focus()
        }
      }
    }

    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isOpen, onClose])

  // Close sort menu on outside click
  useEffect(() => {
    if (!sortMenuOpen) return
    const handleClickOutside = (e: MouseEvent) => {
      if (sortButtonRef.current && !sortButtonRef.current.contains(e.target as Node)) {
        setSortMenuOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [sortMenuOpen])

  // Clear all filters
  const handleClearFilters = () => {
    setSearchQuery('')
    setSelectedSubjectId(undefined)
    setSortBy('rating')
    setAvailableOnly(false)
  }

  // Generate consistent gradient color from name
  const getGradientColors = useCallback((name: string) => {
    let hash = 0
    for (let i = 0; i < name.length; i++) {
      hash = name.charCodeAt(i) + ((hash << 5) - hash)
    }
    const hue1 = Math.abs(hash) % 360
    const hue2 = (hue1 + 40) % 360
    return `linear-gradient(135deg, hsl(${hue1}, 70%, 55%), hsl(${hue2}, 70%, 55%))`
  }, [])

  // Highlight search matches
  const highlightText = useCallback((text: string, query: string) => {
    if (!query.trim()) return <span>{text}</span>
    const regex = new RegExp(`(${query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi')
    const parts = text.split(regex)
    return (
      <span>
        {parts.map((part, i) =>
          regex.test(part) ? (
            <mark key={i} className="bg-sl-accent-primary/30 text-sl-accent-primary rounded px-0.5">
              {part}
            </mark>
          ) : (
            <span key={i}>{part}</span>
          )
        )}
      </span>
    )
  }, [])

  if (!isOpen || !mounted) return null

  const isMobile = window.innerWidth < 768
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  const transitionClass = prefersReducedMotion
    ? 'transition-opacity duration-150'
    : 'transition-all duration-300 ease-out'

  const sortLabel = {
    rating: 'Top rated',
    reviews: 'Most reviews',
    soonest_available: 'Soonest',
    name: 'Name',
  }[sortBy]

  const sheetContent = (
    <div
      className={cn(
        'fixed inset-0 z-50 flex animate-in',
        isMobile ? 'items-end' : 'items-center justify-center'
      )}
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tutor-picker-title"
    >
      {/* Backdrop */}
      <div
        className={cn(
          'absolute inset-0 bg-black/50 animate-in fade-in backdrop-blur-sm',
          isMobile && 'backdrop-blur-md'
        )}
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Sheet/Dialog Content */}
      <div
        ref={sheetRef}
        className={cn(
          'relative w-full bg-sl-bg-card rounded-t-[24px] sm:rounded-[24px] shadow-2xl animate-in flex flex-col',
          isMobile
            ? 'max-w-full max-h-[85dvh] slide-up'
            : 'max-w-[560px] max-h-[80vh] m-4 fade-in scale-in',
          transitionClass
        )}
        onClick={e => e.stopPropagation()}
      >
        {/* Drag Handle (mobile only) - also serves as swipe-down-to-close trigger */}
        {isMobile && (
          <div className="flex items-center justify-center pt-3 pb-2">
            <div
              className="w-10 h-1.5 rounded-full bg-sl-border"
              aria-hidden="true"
            />
          </div>
        )}

        {/* Sticky Header - Title + Search */}
        <div
          className={cn(
            'sticky top-0 z-10 flex flex-col gap-3 px-4 py-3 border-b border-sl-border bg-sl-bg-card/95 backdrop-blur-sm',
            'rounded-t-[24px]'
          )}
        >
          {/* Title row */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <h2 id="tutor-picker-title" className="text-lg sm:text-xl font-bold text-sl-text-primary truncate">
                Choose a Tutor
              </h2>
              <span className="flex-shrink-0 px-2 py-0.5 text-xs font-medium text-sl-text-secondary bg-sl-bg-secondary rounded-full">
                {filteredTutors.length} tutor{filteredTutors.length !== 1 ? 's' : ''}
              </span>
            </div>
            <button
              onClick={onClose}
              className="flex items-center justify-center p-2 rounded-xl text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors min-h-[44px] min-w-[44px]"
              aria-label="Close tutor picker"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search Input */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-sl-text-muted" aria-hidden="true" />
            <Input
              ref={searchInputRef}
              type="search"
              placeholder="Search tutors by name, subject, or topic..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pl-10 pr-12 min-h-[48px] text-base"
              autoComplete="off"
              aria-label="Search tutors"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-sl-text-muted hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors min-h-[40px] min-w-[40px]"
                aria-label="Clear search"
              >
                <XCircle className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        {/* Compact Filters - Single row that can scroll horizontally */}
        <div className="sticky top-0 z-10 px-4 pb-3 border-b border-sl-border bg-sl-bg-card/95 backdrop-blur-sm">
          <div className="flex flex-col gap-2">
            {/* Subject chips - single horizontal scroll row, no label */}
            {subjects.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide" role="group" aria-label="Subject filters">
                <button
                  key="all"
                  onClick={() => setSelectedSubjectId(undefined)}
                  className={cn(
                    'flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium transition-all min-h-[40px]',
                    !selectedSubjectId
                      ? 'bg-sl-accent-primary text-white shadow-glow-primary'
                      : 'bg-sl-bg-secondary text-sl-text-secondary border border-sl-border hover:border-sl-accent-primary/50 hover:text-sl-accent-primary'
                  )}
                  aria-pressed={!selectedSubjectId}
                >
                  All
                </button>
                {subjects.map(subject => (
                  <button
                    key={subject}
                    onClick={() => setSelectedSubjectId(selectedSubjectId === subject ? undefined : subject)}
                    className={cn(
                      'flex-shrink-0 px-3 py-1.5 rounded-full text-sm font-medium transition-all min-h-[40px]',
                      selectedSubjectId === subject
                        ? 'bg-sl-accent-primary text-white shadow-glow-primary'
                        : 'bg-sl-bg-secondary text-sl-text-secondary border border-sl-border hover:border-sl-accent-primary/50 hover:text-sl-accent-primary'
                    )}
                    aria-pressed={selectedSubjectId === subject}
                  >
                    {subject}
                  </button>
                ))}
              </div>
            )}

            {/* Sort dropdown + Available toggle - single row */}
            <div className="flex items-center gap-2">
              {/* Sort Dropdown */}
              <div className="relative" ref={sortButtonRef}>
                <button
                  type="button"
                  onClick={() => setSortMenuOpen(!sortMenuOpen)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm font-medium transition-all min-h-[40px] bg-sl-bg-secondary text-sl-text-secondary border border-sl-border hover:border-sl-accent-primary/50 hover:text-sl-accent-primary"
                  aria-haspopup="listbox"
                  aria-expanded={sortMenuOpen}
                  aria-label="Sort options"
                >
                  <span>Sort:</span>
                  <span className="font-medium">{sortLabel}</span>
                  <ChevronDown className={cn('w-3.5 h-3.5 text-sl-text-muted transition-transform', sortMenuOpen && 'rotate-180')} />
                </button>

                {sortMenuOpen && (
                  <div className="absolute right-0 top-full mt-1.5 z-20 w-40 bg-sl-bg-card border border-sl-border rounded-xl shadow-xl overflow-hidden animate-in fade-in">
                    {[
                      { value: 'rating', label: 'Top rated' },
                      { value: 'reviews', label: 'Most reviews' },
                      { value: 'soonest_available', label: 'Soonest' },
                      { value: 'name', label: 'Name' },
                    ].map(({ value, label }) => (
                      <button
                        key={value}
                        onClick={() => handleSortChange(value)}
                        className={cn(
                          'w-full px-3 py-2 text-sm text-left transition-colors',
                          sortBy === value
                            ? 'bg-sl-accent-primary/10 text-sl-accent-primary font-medium'
                            : 'text-sl-text-secondary hover:bg-sl-bg-secondary'
                        )}
                        role="option"
                        aria-selected={sortBy === value}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Available This Week Toggle Chip - Check only when active */}
              <button
                type="button"
                onClick={() => setAvailableOnly(!availableOnly)}
                className={cn(
                  'flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium transition-all min-h-[40px] flex-shrink-0',
                  availableOnly
                    ? 'bg-sl-accent-primary text-white shadow-glow-primary'
                    : 'bg-sl-bg-secondary text-sl-text-secondary border border-sl-border hover:border-sl-accent-primary/50 hover:text-sl-accent-primary'
                )}
                aria-pressed={availableOnly}
              >
                {availableOnly && <Check className="w-3 h-3 text-white" />}
                <span className="hidden sm:inline">Available this week</span>
                <span className="sm:hidden">Available</span>
              </button>
            </div>
          </div>

          {/* Active Filters Indicator - only shows when filters active */}
          {(debouncedSearch || selectedSubjectId || availableOnly) && (
            <div className="flex items-center justify-between text-sm mt-2 pt-2 border-t border-sl-border">
              <span className="text-sl-text-secondary">Filters active</span>
              <Button
                variant="ghost"
                size="sm"
                onClick={handleClearFilters}
                className="min-h-[40px] text-sl-accent-primary hover:bg-sl-accent-primary/10"
              >
                <XCircle className="w-3 h-3 mr-1" />
                Clear
              </Button>
            </div>
          )}
        </div>

        {/* Results List - flex-1 with min-h-0 for proper flex scrolling */}
        <div
          ref={resultsRef}
          className="flex-1 min-h-0 overflow-y-auto px-4 py-3 space-y-2"
          role="listbox"
          aria-label="Tutor results"
          style={{
            WebkitOverflowScrolling: 'touch',
            overscrollBehavior: 'contain',
          }}
        >
          {/* Loading State */}
          {isLoading && (
            <div className="space-y-2" role="status" aria-label="Loading tutors">
              {[...Array(5)].map((_, i) => (
                <TutorSkeleton key={i} index={i} />
              ))}
            </div>
          )}

          {/* Error State */}
          {error && !isLoading && (
            <div className="flex flex-col items-center justify-center py-12 text-center" role="alert">
              <AlertCircle className="w-12 h-12 text-sl-error mb-3" />
              <p className="text-sl-text-secondary mb-2">Couldn't load tutors</p>
              <p className="text-sm text-sl-text-muted mb-4 max-w-xs">{error}</p>
              {onRetry && (
                <Button variant="primary" onClick={onRetry} className="min-h-[44px]">
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Retry
                </Button>
              )}
            </div>
          )}

          {/* Empty State - no filters */}
          {!isLoading && !error && filteredTutors.length === 0 && !debouncedSearch.trim() && !selectedSubjectId && !availableOnly && (
            <div className="flex flex-col items-center justify-center py-12 text-center" role="status">
              <Users className="w-12 h-12 text-sl-text-muted mb-3" />
              <p className="text-sl-text-secondary mb-2">No tutors available at the moment</p>
              <p className="text-sm text-sl-text-muted">Check back later or try adjusting your search</p>
            </div>
          )}

          {/* Empty State - with filters */}
          {!isLoading && !error && filteredTutors.length === 0 && (debouncedSearch.trim() || selectedSubjectId || availableOnly) && (
            <div className="flex flex-col items-center justify-center py-12 text-center" role="status">
              <XCircle className="w-12 h-12 text-sl-text-muted mb-3" />
              <p className="text-sl-text-secondary mb-2">No tutors match your filters</p>
              <Button variant="primary" onClick={handleClearFilters} className="min-h-[44px]">
                <XCircle className="w-4 h-4 mr-2" />
                Clear filters
              </Button>
            </div>
          )}

          {/* Recent Tutors Section */}
          {recentTutors.length > 0 && !debouncedSearch.trim() && !selectedSubjectId && (
            <>
              <div className="flex items-center gap-2 px-2 py-1 text-xs font-semibold text-sl-text-muted uppercase tracking-wider">
                <GripVertical className="w-4 h-4" aria-hidden="true" />
                <span>Recent</span>
              </div>
              {recentTutors.map((tutor, index) => (
                <TutorResultRow
                  key={`recent-${tutor.id}`}
                  tutor={tutor}
                  isSelected={selectedTutorId === tutor.id}
                  onSelect={onSelect}
                  onClose={onClose}
                  availabilityHint={getAvailabilityHint(tutor)}
                  hasAvailability={hasAvailability(tutor)}
                  getGradientColors={getGradientColors}
                  highlightText={highlightText}
                  searchQuery={debouncedSearch}
                  index={index}
                />
              ))}
              <div className="h-1" />
            </>
          )}

          {/* Tutors List */}
          {filteredTutors.map((tutor, index) => (
            <TutorResultRow
              key={tutor.id}
              tutor={tutor}
              isSelected={selectedTutorId === tutor.id}
              onSelect={onSelect}
              onClose={onClose}
              availabilityHint={getAvailabilityHint(tutor)}
              hasAvailability={hasAvailability(tutor)}
              getGradientColors={getGradientColors}
              highlightText={highlightText}
              searchQuery={debouncedSearch}
              index={index}
            />
          ))}

          {/* Bottom padding for safe area - includes env(safe-area-inset-bottom) */}
          <div className="h-16 pb-[max(16px,env(safe-area-inset-bottom))]" />
        </div>
      </div>
    </div>
  )

  // Render via portal to document.body for proper fixed positioning
  return createPortal(sheetContent, document.body)
}

// Tutor Skeleton Component (for loading state)
function TutorSkeleton({ index = 0 }: { index?: number }) {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  return (
    <div
      className={cn(
        'w-full flex items-center gap-3 p-3 rounded-xl border border-sl-border min-h-[64px]',
        prefersReducedMotion ? '' : 'animate-pulse'
      )}
      style={{
        animationDelay: prefersReducedMotion ? '0ms' : `${index * 80}ms`,
      }}
      role="status"
      aria-label="Loading tutor"
    >
      <div className="w-12 h-12 rounded-full bg-sl-bg-secondary flex-shrink-0" />
      <div className="flex-1 min-w-0 space-y-2">
        <div className="h-4 w-3/4 bg-sl-bg-secondary rounded" />
        <div className="h-3 w-1/2 bg-sl-bg-secondary rounded" />
        <div className="h-3 w-1/3 bg-sl-bg-secondary rounded" />
      </div>
      <div className="flex flex-col items-end gap-1.5 text-right flex-shrink-0">
        <div className="h-5 w-20 bg-sl-bg-secondary rounded" />
        <div className="h-4 w-24 bg-sl-bg-secondary rounded-full" />
      </div>
    </div>
  )
}

// Tutor Result Row Component - Fixed stacked layout
interface TutorResultRowProps {
  tutor: Tutor
  isSelected: boolean
  onSelect: (tutor: Tutor) => void
  onClose: () => void
  availabilityHint: { text: string; variant: 'success' | 'info' | 'default' | 'muted' }
  hasAvailability: boolean
  getGradientColors: (name: string) => string
  highlightText: (text: string, query: string) => React.ReactNode
  searchQuery: string
  index: number
}

function TutorResultRow({
  tutor,
  isSelected,
  onSelect,
  onClose,
  availabilityHint,
  hasAvailability,
  getGradientColors,
  highlightText,
  searchQuery,
  index,
}: TutorResultRowProps) {
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const [isPressed, setIsPressed] = useState(false)

  const handleClick = () => {
    if (!hasAvailability) return
    onSelect(tutor)
    onClose()
  }

  const handleMouseDown = () => {
    if (hasAvailability) setIsPressed(true)
  }
  const handleMouseUp = () => setIsPressed(false)
  const handleMouseLeave = () => setIsPressed(false)

  const availabilityVariants = {
    success: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    info: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    default: 'bg-sl-accent-primary/10 text-sl-accent-primary border-sl-accent-primary/20',
    muted: 'bg-sl-bg-secondary text-sl-text-muted border-sl-border',
  }

  const gradientStyle = {
    background: getGradientColors(tutor.name),
  }

  const transitionStyle = prefersReducedMotion
    ? { transition: 'opacity 150ms, transform 100ms' }
    : { transition: 'all 200ms ease-out' }

  const initialAnimation = prefersReducedMotion
    ? {}
    : {
        animation: 'fadeIn 0.3s ease-out, slideIn 0.3s ease-out',
        animationDelay: `${Math.min(index * 40, 300)}ms`,
        animationFillMode: 'both',
      }

  return (
    <button
      type="button"
      onClick={handleClick}
      onMouseDown={handleMouseDown}
      onMouseUp={handleMouseUp}
      onMouseLeave={handleMouseLeave}
      onTouchStart={handleMouseDown}
      onTouchEnd={handleMouseUp}
      onTouchCancel={handleMouseLeave}
      disabled={!hasAvailability}
      className={cn(
        'w-full flex items-start gap-3 p-3 rounded-xl border-2 min-h-[64px] touch-manipulation relative overflow-hidden',
        'active:scale-[0.98]',
        isSelected
          ? 'border-sl-accent-primary bg-sl-accent-primary/5 shadow-glow-primary'
          : 'border-sl-border hover:border-sl-accent-primary/50 hover:bg-sl-bg-secondary/50',
        !hasAvailability && 'opacity-50 cursor-not-allowed',
        isPressed && 'scale-[0.98]',
      )}
      role="option"
      aria-selected={isSelected}
      aria-disabled={!hasAvailability}
      style={{
        ...transitionStyle,
        ...initialAnimation,
        transform: isPressed ? 'scale(0.98)' : undefined,
      }}
    >
      {/* Selection indicator - animated check */}
      {isSelected && (
        <span
          className="absolute top-2 right-2 z-10 flex items-center justify-center w-6 h-6 rounded-full bg-sl-accent-primary text-white"
          style={prefersReducedMotion ? {} : { animation: 'scaleIn 0.2s ease-out' }}
        >
          <Check className="w-4 h-4" />
        </span>
      )}

      {/* Avatar with gradient fallback */}
      <div className="relative flex-shrink-0 mt-0.5">
        <Avatar
          src={tutor.profilePicture || undefined}
          fallback={getInitials(tutor.name)}
          size="lg"
          className="relative z-10"
        />
        {!tutor.profilePicture && (
          <div
            className="absolute inset-0 rounded-full opacity-10 pointer-events-none"
            style={gradientStyle}
            aria-hidden="true"
          />
        )}
      </div>

      {/* Info - Stacked layout: avatar left, then name, rating/badge, subject chips, availability line */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="font-semibold text-sl-text-primary truncate">
            {highlightText(tutor.name, searchQuery)}
          </h3>
          {isSelected && !prefersReducedMotion && (
            <span className="flex-shrink-0 w-4 h-4 text-sl-accent-primary" style={{ animation: 'scaleIn 0.2s ease-out' }}>
              <Check className="w-4 h-4" />
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 mt-1 text-sm text-sl-text-secondary">
          {tutor.rating > 0 ? (
            <span className="flex items-center gap-1">
              <Star className="w-3 h-3 fill-current text-amber-400" aria-hidden="true" />
              <span className="font-medium">{tutor.rating.toFixed(1)}</span>
              <span className="text-sl-text-muted">({tutor.reviewCount})</span>
            </span>
          ) : (
            <Badge variant="secondary" className="gap-1">
              <Star className="w-3 h-3" aria-hidden="true" />
              New
            </Badge>
          )}
        </div>

        {/* Subject Chips - single row, max 2 + "+N" */}
        <div className="flex flex-wrap gap-1.5 mt-2">
          {tutor.subjects.slice(0, 2).map((subject) => (
            <Badge key={subject} variant="outline" className="text-xs gap-1">
              {highlightText(subject, searchQuery)}
            </Badge>
          ))}
          {tutor.subjects.length > 2 && (
            <Badge variant="outline" className="text-xs gap-1 text-sl-text-muted">
              +{tutor.subjects.length - 2}
            </Badge>
          )}
        </div>

        {/* Availability line at bottom - replaces pill */}
        <div className="mt-2">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium',
              availabilityVariants[availabilityHint.variant]
            )}
          >
            {availabilityHint.variant === 'success' && (
              <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
            )}
            {availabilityHint.variant === 'info' && (
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            {availabilityHint.variant === 'default' && (
              <span className="w-2 h-2 rounded-full bg-sl-accent-primary" aria-hidden="true" />
            )}
            {availabilityHint.variant === 'muted' && (
              <span className="w-2 h-2 rounded-full bg-sl-text-secondary" aria-hidden="true" />
            )}
            {highlightText(availabilityHint.text, searchQuery)}
          </span>
        </div>
      </div>

      {/* Rate - Right aligned, only shows when > 0 */}
      <div className="flex flex-col items-end gap-1.5 text-right flex-shrink-0">
        {tutor.hourlyRate && tutor.hourlyRate > 0 && (
          <span className="font-semibold text-sl-text-primary whitespace-nowrap">
            {formatCurrency(tutor.hourlyRate)}/hr
          </span>
        )}
      </div>
    </button>
  )
}

// Add keyframes for animations
if (typeof document !== 'undefined') {
  const style = document.createElement('style')
  style.textContent = `
    @keyframes fadeIn {
      from { opacity: 0; }
      to { opacity: 1; }
    }
    @keyframes slideIn {
      from { opacity: 0; transform: translateY(10px); }
      to { opacity: 1; transform: translateY(0); }
    }
    @keyframes scaleIn {
      from { opacity: 0; transform: scale(0.9); }
      to { opacity: 1; transform: scale(1); }
    }
    .scrollbar-hide {
      -ms-overflow-style: none;
      scrollbar-width: none;
    }
    .scrollbar-hide::-webkit-scrollbar {
      display: none;
    }
  `
  document.head.appendChild(style)
}