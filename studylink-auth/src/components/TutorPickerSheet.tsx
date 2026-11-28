/**
 * TutorPickerSheet Component
 * Bottom sheet on mobile, centered dialog on desktop for selecting a tutor
 * Features: client-side search, subject filters, sorting
 */

import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { X, Search, Check, Clock, Star, Users, XCircle, AlertCircle, RefreshCw } from 'lucide-react'
import { cn, formatCurrency, getInitials } from '@/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Avatar } from '@/components/ui/avatar'
import { Select, SelectTrigger, SelectContent, SelectItem } from '@/components/ui/select'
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
const handleSortChange = useCallback((value: string) => {
    setSortBy(value as 'rating' | 'reviews' | 'name' | 'soonest_available')
  }, [])
  
  const sheetRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)

  // Debounce search query (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchQuery])

  // Focus search input when sheet opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 100)
    }
  }, [isOpen])

  // Extract unique subjects from tutors
  const subjects = useMemo(() => {
    const subjectSet = new Set<string>()
    allTutors.forEach(tutor => {
      tutor.subjects.forEach(s => subjectSet.add(s))
    })
    return Array.from(subjectSet).sort()
  }, [allTutors])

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
        // Sort by soonest availability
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
  }, [allTutors, debouncedSearch, selectedSubjectId, sortBy, currentUserId, availableOnly])

  // Extract recent tutors (not filtered by search/subject, but sorted by sortBy)
  const recentTutors = useMemo(() => {
    if (recentTutorIds.length === 0) return []
    const recent = allTutors.filter(t => recentTutorIds.includes(t.id))
    // Sort recent tutors by the same sort criteria
    switch (sortBy) {
      case 'rating':
        recent.sort((a, b) => b.rating - a.rating)
        break
      case 'reviews':
        recent.sort((a, b) => b.reviewCount - a.reviewCount)
        break
      case 'soonest_available':
        // Sort by soonest availability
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

  // Handle initial tutor selection from deep link
  useEffect(() => {
    if (initialTutorId && filteredTutors.length > 0) {
      const tutor = filteredTutors.find(t => t.id === initialTutorId)
      if (tutor) {
        onSelect(tutor)
        onClose()
      }
    }
  }, [initialTutorId, filteredTutors, onSelect, onClose])

  // Clear all filters
  const handleClearFilters = () => {
    setSearchQuery('')
    setSelectedSubjectId(undefined)
    setSortBy('rating')
  }

  if (!isOpen) return null

  const isMobile = window.innerWidth < 768

  return (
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
        className="absolute inset-0 bg-black/50 animate-in fade-in"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Sheet/Dialog Content */}
      <div
        ref={sheetRef}
        className={cn(
          'relative w-full max-h-[85vh] bg-sl-bg-card rounded-t-2xl sm:rounded-xl shadow-2xl animate-in slide-up sm:fade-in',
          isMobile ? 'max-w-full' : 'max-w-2xl max-h-[80vh] m-4'
        )}
        onClick={e => e.stopPropagation()}
      >
        {/* Sticky Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between p-4 border-b border-sl-border bg-sl-bg-card/95 backdrop-blur-sm rounded-t-2xl sm:rounded-xl">
          <h2 id="tutor-picker-title" className="text-lg sm:text-xl font-bold text-sl-text-primary">
            Choose a Tutor
          </h2>
          <button
            onClick={onClose}
            className="p-2 rounded-lg text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors min-h-[44px] min-w-[44px]"
            aria-label="Close tutor picker"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Sticky Search & Filters */}
        <div className="sticky top-16 z-10 p-4 border-b border-sl-border bg-sl-bg-card/95 backdrop-blur-sm space-y-4">
          {/* Search Input */}
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-sl-text-muted" />
            <Input
              ref={searchInputRef}
              type="search"
              placeholder="Search tutors by name, subject, or topic..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="pl-10 min-h-[48px] text-base"
              autoComplete="off"
              aria-label="Search tutors"
            />
          </div>

          {/* Subject Filter Chips & Sort */}
          <div className="space-y-3">
            {subjects.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-sl-text-secondary">Subjects</span>
                  {selectedSubjectId && (
                    <button
                      onClick={() => setSelectedSubjectId(undefined)}
                      className="text-xs text-sl-accent-primary hover:underline"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide" role="group" aria-label="Subject filters">
                  {/* All chip */}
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
              </div>
            )}

            {/* Available This Week Toggle Chip */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setAvailableOnly(!availableOnly)}
                className={cn(
                  'flex items-center gap-2 px-3 py-1.5 rounded-full text-sm font-medium transition-all min-h-[40px]',
                  availableOnly
                    ? 'bg-sl-accent-primary text-white shadow-glow-primary'
                    : 'bg-sl-bg-secondary text-sl-text-secondary border border-sl-border hover:border-sl-accent-primary/50 hover:text-sl-accent-primary'
                )}
                aria-pressed={availableOnly}
              >
                <Check className={cn('w-3 h-3', availableOnly ? 'text-white' : 'text-sl-accent-primary')} />
                <span>Available this week</span>
              </button>
            </div>

            {/* Sort Dropdown */}
            <div className="flex items-center gap-2">
              <span className="text-sm font-medium text-sl-text-secondary">Sort by:</span>
              <Select defaultValue={sortBy} onValueChange={handleSortChange}>
                <SelectTrigger className="w-[160px] min-h-[40px]" placeholder="Sort by rating" />
                <SelectContent>
                  <SelectItem value="rating">Top rated</SelectItem>
                  <SelectItem value="reviews">Most reviews</SelectItem>
                  <SelectItem value="soonest_available">Soonest available</SelectItem>
                  <SelectItem value="name">Name (A-Z)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        {/* Results List */}
        <div
          ref={resultsRef}
          className="flex-1 overflow-y-auto p-4 space-y-3"
          role="listbox"
          aria-label="Tutor results"
        >
          {/* Loading State */}
          {isLoading && (
            <div className="space-y-3" role="status" aria-label="Loading tutors">
              {[...Array(5)].map((_, i) => (
                <TutorSkeleton key={i} />
              ))}
            </div>
          )}

          {/* Error State */}
          {error && !isLoading && (
            <div className="flex flex-col items-center justify-center py-12 text-center" role="alert">
              <AlertCircle className="w-12 h-12 text-sl-error mb-3" />
              <p className="text-sl-text-secondary mb-3">Couldn't load tutors</p>
              <p className="text-sm text-sl-text-muted mb-4 max-w-xs">{error}</p>
              {onRetry && (
                <Button variant="primary" onClick={onRetry} className="min-h-[44px]">
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Retry
                </Button>
              )}
            </div>
          )}

          {/* Result Count (only show when not loading/error) */}
          {!isLoading && !error && (
            <div className="flex items-center justify-between text-sm text-sl-text-secondary">
              <span>{filteredTutors.length} tutor{filteredTutors.length !== 1 ? 's' : ''} found</span>
              {(debouncedSearch || selectedSubjectId || availableOnly) && (
                <Button variant="ghost" size="sm" onClick={handleClearFilters} className="min-h-[40px]">
                  <XCircle className="w-3 h-3 mr-1" />
                  Clear filters
                </Button>
              )}
            </div>
          )}

          {/* Empty State - only when not loading, no error, and no filters active */}
          {!isLoading && !error && filteredTutors.length === 0 && !debouncedSearch.trim() && !selectedSubjectId && !availableOnly && (
            <div className="flex flex-col items-center justify-center py-12 text-center" role="status">
              <Users className="w-12 h-12 text-sl-text-muted mb-3" />
              <p className="text-sl-text-secondary mb-2">No tutors available at the moment</p>
            </div>
          )}

          {/* Empty State with filters active */}
          {!isLoading && !error && filteredTutors.length === 0 && (debouncedSearch.trim() || selectedSubjectId || availableOnly) && (
            <div className="flex flex-col items-center justify-center py-12 text-center" role="status">
              <XCircle className="w-12 h-12 text-sl-text-muted mb-3" />
              <p className="text-sl-text-secondary mb-2">No tutors match your filters</p>
              <Button variant="ghost" size="sm" onClick={handleClearFilters} className="min-h-[44px]">
                Clear filters
              </Button>
            </div>
          )}

          {/* Recent Tutors Section */}
          {recentTutors.length > 0 && !debouncedSearch.trim() && !selectedSubjectId && (
            <>
              <div className="flex items-center gap-2 px-2 py-1 text-xs font-semibold text-sl-text-muted uppercase tracking-wider">
                Recent
              </div>
              {recentTutors.map(tutor => (
                <TutorResultRow
                  key={`recent-${tutor.id}`}
                  tutor={tutor}
                  isSelected={selectedTutorId === tutor.id}
                  onSelect={onSelect}
                  onClose={onClose}
                  availabilityHint={getAvailabilityHint(tutor)}
                  hasAvailability={hasAvailability(tutor)}
                />
              ))}
            </>
          )}

          {/* Tutors List */}
          {filteredTutors.map(tutor => (
            <TutorResultRow
              key={tutor.id}
              tutor={tutor}
              isSelected={selectedTutorId === tutor.id}
              onSelect={onSelect}
              onClose={onClose}
              availabilityHint={getAvailabilityHint(tutor)}
              hasAvailability={hasAvailability(tutor)}
            />
          ))}

          {/* Bottom padding for safe area */}
          <div className="h-16 pb-safe" />
        </div>
      </div>
    </div>
  )
}

// Tutor Skeleton Component (for loading state)
function TutorSkeleton() {
  return (
    <div className="w-full flex items-center gap-3 p-3 rounded-xl border border-sl-border min-h-[44px] animate-pulse">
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

// Tutor Result Row Component
interface TutorResultRowProps {
  tutor: Tutor
  isSelected: boolean
  onSelect: (tutor: Tutor) => void
  onClose: () => void
  availabilityHint: { text: string; variant: 'success' | 'info' | 'default' | 'muted' }
  hasAvailability: boolean
}

function TutorResultRow({
  tutor,
  isSelected,
  onSelect,
  onClose,
  availabilityHint,
  hasAvailability,
}: TutorResultRowProps) {
  const handleClick = () => {
    if (!hasAvailability) return
    onSelect(tutor)
    onClose()
  }

  const availabilityVariants = {
    success: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    info: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
    default: 'bg-sl-accent-primary/10 text-sl-accent-primary border-sl-accent-primary/20',
    muted: 'bg-sl-bg-secondary text-sl-text-muted border-sl-border',
  }

  return (
    <button
      type="button"
      onClick={handleClick}
      disabled={!hasAvailability}
      className={cn(
        'w-full flex items-center gap-3 p-3 rounded-xl border-2 transition-all min-h-[44px] touch-manipulation',
        'hover:bg-sl-bg-secondary hover:border-sl-accent-primary/50',
        isSelected
          ? 'border-sl-accent-primary bg-sl-accent-primary/10 shadow-glow-primary'
          : 'border-sl-border',
        !hasAvailability && 'opacity-50 cursor-not-allowed'
      )}
      role="option"
      aria-selected={isSelected}
      aria-disabled={!hasAvailability}
    >
      {/* Avatar */}
      <Avatar
        src={tutor.profilePicture || undefined}
        fallback={getInitials(tutor.name)}
        size="lg"
        className="flex-shrink-0"
      />

      {/* Info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <h3 className="font-semibold text-sl-text-primary truncate">{tutor.name}</h3>
          {isSelected && (
            <Check className="w-4 h-4 text-sl-accent-primary flex-shrink-0" />
          )}
        </div>

        <div className="flex items-center gap-2 mt-1 text-sm text-sl-text-secondary">
          <span className="flex items-center gap-1">
            <Star className="w-3 h-3 fill-current" />
            {tutor.rating.toFixed(1)}
          </span>
          <span className="text-sl-text-muted">•</span>
          <span className="flex items-center gap-1">
            <Users className="w-3 h-3" />
            {tutor.reviewCount} review{tutor.reviewCount !== 1 ? 's' : ''}
          </span>
        </div>

        {/* Subject Chips */}
        <div className="flex flex-wrap gap-1.5 mt-2">
          {tutor.subjects.slice(0, 2).map((subject) => (
            <Badge key={subject} variant="outline" className="text-xs gap-1">
              {subject}
            </Badge>
          ))}
          {tutor.subjects.length > 2 && (
            <Badge variant="outline" className="text-xs gap-1 text-sl-text-muted">
              +{tutor.subjects.length - 2}
            </Badge>
          )}
        </div>
      </div>

      {/* Rate & Availability */}
      <div className="flex flex-col items-end gap-1.5 text-right flex-shrink-0">
        {tutor.hourlyRate && (
          <span className="font-semibold text-sl-text-primary">
            {formatCurrency(tutor.hourlyRate)}/hr
          </span>
        )}
        <span
          className={cn(
            'inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium',
            availabilityVariants[availabilityHint.variant]
          )}
        >
          {availabilityHint.variant === 'success' && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />}
          {availabilityHint.variant === 'info' && <Clock className="w-3 h-3" />}
          {availabilityHint.variant === 'default' && <span className="w-1.5 h-1.5 rounded-full bg-sl-accent-primary" />}
          {availabilityHint.variant === 'muted' && <XCircle className="w-3 h-3" />}
          {availabilityHint.text}
        </span>
      </div>
    </button>
  )
}