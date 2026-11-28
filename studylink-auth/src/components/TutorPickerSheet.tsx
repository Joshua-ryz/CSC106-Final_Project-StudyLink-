/**
 * TutorPickerSheet Component
 * Bottom sheet on mobile, centered dialog on desktop for selecting a tutor
 * Features: search, subject filters, availability toggle, sorting, recent tutors
 */

import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { X, Search, Filter, Check, Clock, Star, Users, XCircle } from 'lucide-react'
import { cn, formatCurrency, getInitials } from '@/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Avatar } from '@/components/ui/avatar'
import { getTutors, getSubjects, getRecentTutors, type Tutor, type TutorFilters, type Availability } from '@/services/tutorService'

interface TutorPickerSheetProps {
  isOpen: boolean
  onClose: () => void
  onSelect: (tutor: Tutor) => void
  selectedTutorId?: string
  initialTutorId?: string // For deep linking
  initialSubjectId?: string // For deep linking
}

export function TutorPickerSheet({
  isOpen,
  onClose,
  onSelect,
  selectedTutorId,
  initialTutorId,
  initialSubjectId,
}: TutorPickerSheetProps) {
  const [tutors, setTutors] = useState<Tutor[]>([])
  const [recentTutors, setRecentTutors] = useState<Tutor[]>([])
  const [subjects, setSubjects] = useState<string[]>([])
  const [searchQuery, setSearchQuery] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | undefined>(initialSubjectId)
  const [availableOnly, setAvailableOnly] = useState(false)
  const [sortBy, setSortBy] = useState<TutorFilters['sortBy']>('rating')
  const [isLoading, setIsLoading] = useState(false)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [page, setPage] = useState(1)
  const [hasMore, setHasMore] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const sheetRef = useRef<HTMLDivElement>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const resultsRef = useRef<HTMLDivElement>(null)

  // Debounce search query (300ms)
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchQuery)
      setPage(1)
    }, 300)
    return () => clearTimeout(timer)
  }, [searchQuery])

  // Load subjects on mount
  useEffect(() => {
    const loadSubjects = async () => {
      try {
        const subjectsList = await getSubjects()
        setSubjects(subjectsList)
      } catch (err) {
        console.error('Failed to load subjects:', err)
      }
    }
    loadSubjects()
  }, [])

  // Load recent tutors on mount
  useEffect(() => {
    const loadRecentTutors = async () => {
      try {
        const recent = await getRecentTutors()
        setRecentTutors(recent)
      } catch (err) {
        console.error('Failed to load recent tutors:', err)
      }
    }
    loadRecentTutors()
  }, [])

  // Fetch tutors when filters change
  const fetchTutors = useCallback(async (pageNum: number, append = false) => {
    if (pageNum === 1) {
      setIsLoading(true)
    } else {
      setIsLoadingMore(true)
    }
    setError(null)

    try {
      const filters: TutorFilters = {
        search: debouncedSearch || undefined,
        subjectId: selectedSubjectId,
        availableOnly,
        sortBy: sortBy || 'rating',
        sortOrder: 'desc',
        page: pageNum,
        limit: 20,
      }

      const response = await getTutors(filters)
      if (append) {
        setTutors(prev => [...prev, ...response.data])
      } else {
        setTutors(response.data)
      }
      setHasMore(pageNum < response.pagination.totalPages)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load tutors')
    } finally {
      setIsLoading(false)
      setIsLoadingMore(false)
    }
  }, [debouncedSearch, selectedSubjectId, availableOnly, sortBy])

  // Fetch on filter changes
  useEffect(() => {
    fetchTutors(1, false)
  }, [fetchTutors])

  // Handle initial tutor selection from deep link
  useEffect(() => {
    if (initialTutorId && tutors.length > 0) {
      const tutor = tutors.find(t => t.id === initialTutorId)
      if (tutor) {
        onSelect(tutor)
        onClose()
      }
    }
  }, [initialTutorId, tutors, onSelect, onClose])

  // Focus search input when sheet opens
  useEffect(() => {
    if (isOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 100)
    }
  }, [isOpen])

  // Load more tutors
  const handleLoadMore = () => {
    if (!isLoadingMore && hasMore) {
      fetchTutors(page + 1, true)
      setPage(prev => prev + 1)
    }
  }

  // Clear all filters
  const handleClearFilters = () => {
    setSearchQuery('')
    setSelectedSubjectId(undefined)
    setAvailableOnly(false)
    setSortBy('rating')
    setPage(1)
  }

  // Check if a tutor has availability
  const hasAvailability = (tutor: Tutor) => {
    const avail = tutor.availability
    return Object.values(avail).some(day => day && Object.values(day).some(v => v))
  }

  // Get availability hint text
  const getAvailabilityHint = (tutor: Tutor) => {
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
  }

  // Get unique tutors for recent (avoid duplicates with main list)
  const uniqueRecentTutors = useMemo(() => {
    return recentTutors.filter(t => !tutors.some(t2 => t2.id === t.id))
  }, [recentTutors, tutors])

  // Combine recent tutors with regular tutors for display
  const displayTutors = useMemo(() => {
    return [...uniqueRecentTutors, ...tutors]
  }, [uniqueRecentTutors, tutors])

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

          {/* Subject Filter Chips */}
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

          {/* Availability Toggle & Sort */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4">
            {/* Available This Week Toggle */}
            <label className={cn(
              'flex items-center gap-2 px-3 py-2 rounded-xl border transition-all min-h-[44px] cursor-pointer',
              availableOnly
                ? 'bg-sl-success/10 border-sl-success text-sl-success'
                : 'bg-sl-bg-secondary border-sl-border text-sl-text-secondary hover:border-sl-accent-primary/50'
            )}>
              <input
                type="checkbox"
                checked={availableOnly}
                onChange={e => setAvailableOnly(e.target.checked)}
                className="sr-only"
              />
              <span className="flex items-center gap-1.5">
                <Filter className="w-4 h-4" />
                <span className="text-sm font-medium">Available this week</span>
              </span>
            </label>

            {/* Sort Dropdown */}
            <div className="flex-1 sm:w-auto">
              <label htmlFor="sort-select" className="sr-only">Sort by</label>
              <select
                id="sort-select"
                value={sortBy}
                onChange={e => setSortBy(e.target.value as TutorFilters['sortBy'])}
                className={cn(
                  'input-field w-full sm:w-[180px] min-h-[44px] appearance-none',
                  'bg-sl-bg-secondary border-sl-border'
                )}
              >
                <option value="rating">Top rated</option>
                <option value="reviews">Most reviews</option>
                <option value="soonest_available">Soonest available</option>
                <option value="price_low">Price: Low to High</option>
                <option value="price_high">Price: High to Low</option>
                <option value="name">Name (A-Z)</option>
              </select>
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
          {/* Loading Skeletons */}
          {isLoading && (
            <>
              {[...Array(5)].map((_, i) => (
                <div key={i} className="animate-pulse" role="option" aria-disabled="true">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-sl-bg-secondary" />
                    <div className="flex-1 space-y-2">
                      <div className="h-4 w-3/4 bg-sl-bg-secondary rounded" />
                      <div className="h-3 w-1/2 bg-sl-bg-secondary rounded" />
                      <div className="h-3 w-1/3 bg-sl-bg-secondary rounded" />
                    </div>
                  </div>
                </div>
              ))}
            </>
          )}

          {/* Error State */}
          {error && !isLoading && (
            <div className="flex flex-col items-center justify-center py-12 text-center" role="alert">
              <XCircle className="w-12 h-12 text-sl-error mb-3" />
              <p className="text-sl-text-secondary mb-2">{error}</p>
              <Button variant="ghost" size="sm" onClick={() => fetchTutors(1, false)} className="min-h-[44px]">
                Try Again
              </Button>
            </div>
          )}

          {/* Recent Tutors Section */}
          {uniqueRecentTutors.length > 0 && !isLoading && (
            <div className="space-y-2">
              <div className="flex items-center gap-2 text-xs font-medium text-sl-text-muted uppercase tracking-wide px-1">
                <Clock className="w-4 h-4" />
                Recent Tutors
              </div>
              {uniqueRecentTutors.map(tutor => (
                <TutorResultRow
                  key={tutor.id}
                  tutor={tutor}
                  isSelected={selectedTutorId === tutor.id}
                  onSelect={onSelect}
                  onClose={onClose}
                  availabilityHint={getAvailabilityHint(tutor)}
                  hasAvailability={hasAvailability(tutor)}
                  showRecentBadge
                />
              ))}
              <div className="h-px bg-sl-border my-2" />
            </div>
          )}

          {/* Main Tutors List */}
          {!isLoading && displayTutors.length === 0 && (
            <div className="flex flex-col items-center justify-center py-12 text-center" role="status">
              <XCircle className="w-12 h-12 text-sl-text-muted mb-3" />
              <p className="text-sl-text-secondary mb-2">
                {debouncedSearch || selectedSubjectId || availableOnly
                  ? 'No tutors match your filters'
                  : 'No tutors available at the moment'}
              </p>
              {(debouncedSearch || selectedSubjectId || availableOnly) && (
                <Button variant="ghost" size="sm" onClick={handleClearFilters} className="min-h-[44px]">
                  Clear filters
                </Button>
              )}
            </div>
          )}

          {!isLoading && displayTutors.filter(t => !uniqueRecentTutors.some(r => r.id === t.id)).length > 0 && (
            <>
              {uniqueRecentTutors.length === 0 && (
                <div className="flex items-center gap-2 text-xs font-medium text-sl-text-muted uppercase tracking-wide px-1 mb-2">
                  <Users className="w-4 h-4" />
                  All Tutors
                </div>
              )}
              {displayTutors
                .filter(t => !uniqueRecentTutors.some(r => r.id === t.id))
                .map(tutor => (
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
            </>
          )}

          {/* Load More Button */}
          {hasMore && !isLoading && displayTutors.length > 0 && (
            <div className="pt-4">
              <Button
                variant="outline"
                className="w-full min-h-[48px]"
                onClick={handleLoadMore}
                loading={isLoadingMore}
              >
                Load More Tutors
              </Button>
            </div>
          )}

          {/* Bottom padding for safe area */}
          <div className="h-16 pb-safe" />
        </div>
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
  showRecentBadge?: boolean
}

function TutorResultRow({
  tutor,
  isSelected,
  onSelect,
  onClose,
  availabilityHint,
  hasAvailability,
  showRecentBadge,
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
          {showRecentBadge && (
            <Badge variant="secondary" className="gap-1 text-xs">
              <Clock className="w-3 h-3" />
              Recent
            </Badge>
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
            {tutor.reviewCount} reviews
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