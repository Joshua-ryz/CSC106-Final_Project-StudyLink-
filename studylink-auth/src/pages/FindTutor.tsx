/**
 * Find Tutor Page
 * Search and filter tutors by subject, availability, rating
 */

import { useState, useEffect, useCallback, useMemo, type ErrorInfo } from 'react'
import { Link } from 'react-router-dom'
import {
  Search,
  Star,
  BookOpen,
  AlertCircle,
  Award,
  X,
  Tag,
  Filter,
  RefreshCw,
  Home,
  GraduationCap,
  School,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Avatar } from '@/components/ui/avatar'
import {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectSeparator,
} from '@/components/ui/select'
import { getTutors, getSubjects, type Tutor, type TutorFilters } from '@/services/tutorService'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { ExpertiseSelector } from '@/components/ExpertiseSelector'
import { cn } from '@/utils'

const expertiseLabels: Record<string, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
}

// Color coding for expertise levels
const expertiseColors: Record<string, { bg: string; text: string; border: string; icon: string }> = {
  beginner: {
    bg: 'bg-emerald-500/15',
    text: 'text-emerald-400',
    border: 'border-emerald-500/30',
    icon: '🌱',
  },
  intermediate: {
    bg: 'bg-amber-500/15',
    text: 'text-amber-400',
    border: 'border-amber-500/30',
    icon: '⚡',
  },
  advanced: {
    bg: 'bg-rose-500/15',
    text: 'text-rose-400',
    border: 'border-rose-500/30',
    icon: '🔥',
  },
}

const MAX_RATE_ALL = 'all'

// Global error handler to catch crashes
if (typeof window !== 'undefined') {
  window.addEventListener('error', (event) => {
    console.error('WINDOW ERROR:', event.error || event.message, event.filename, event.lineno, event.colno)
  })
  window.addEventListener('unhandledrejection', (event) => {
    console.error('UNHANDLED REJECTION:', event.reason)
  })
}

// FilterBar component with its own error boundary
function FilterBar({
  searchQuery,
  setSearchQuery,
  selectedSubject,
  setSelectedSubject,
  selectedExpertise,
  setSelectedExpertise,
  sortBy,
  setSortBy,
  minRating,
  setMinRating,
  maxRate,
  setMaxRate,
  subjects,
  loadingSubjects,
  subjectsError,
  setSubjectsError,
  setLoadingSubjects,
  setSubjects,
  setPagination,
  handleSearch,
}: {
  searchQuery: string
  setSearchQuery: (value: string) => void
  selectedSubject: string
  setSelectedSubject: (value: string) => void
  selectedExpertise: ('beginner' | 'intermediate' | 'advanced')[]
  setSelectedExpertise: (value: ('beginner' | 'intermediate' | 'advanced')[]) => void
  sortBy: 'rating' | 'rate' | 'reviews' | 'name'
  setSortBy: (value: 'rating' | 'rate' | 'reviews' | 'name') => void
  minRating: number
  setMinRating: (value: number) => void
  maxRate: number | null
  setMaxRate: (value: number | null) => void
  subjects: string[]
  loadingSubjects: boolean
  subjectsError: string | null
  setSubjectsError: (value: string | null) => void
  setLoadingSubjects: (value: boolean) => void
  setSubjects: React.Dispatch<React.SetStateAction<string[]>>
  setPagination: React.Dispatch<React.SetStateAction<{ page: number; limit: number; total: number; totalPages: number }>>
  handleSearch: (e: React.FormEvent<HTMLFormElement>) => void
}) {
  return (
    <ErrorBoundary
      fallback={(error: Error, resetErrorBoundary: () => void, errorInfo: ErrorInfo) => (
        <Card className="border-sl-error/50 bg-sl-error/5">
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-sl-error">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <div>
                  <p>Filter bar failed to load. Please refresh the page.</p>
                  {import.meta.env.DEV && error && (
                    <details className="mt-2 text-xs text-sl-text-secondary">
                      <summary className="cursor-pointer">Error Details</summary>
                      <pre className="mt-2 p-2 bg-sl-bg-input border border-sl-border rounded overflow-auto max-h-40">
                        {error.message}
                        {error.stack}
                      </pre>
                      {errorInfo?.componentStack && (
                        <pre className="mt-2 p-2 bg-sl-bg-input border border-sl-border rounded overflow-auto max-h-40">
                          {errorInfo.componentStack}
                        </pre>
                      )}
                    </details>
                  )}
                </div>
              </div>
              <button
                onClick={resetErrorBoundary}
                className="px-4 py-2 text-sm font-medium text-white bg-sl-error hover:bg-sl-error/90 rounded-lg transition-colors"
              >
                Try Again
              </button>
            </div>
          </CardContent>
        </Card>
      )}
      onError={(error, errorInfo) => {
        console.error('FilterBar error:', error)
        console.error('FilterBar component stack:', errorInfo.componentStack)
      }}
    >
      <Card>
        <CardContent className="p-3 sm:p-4 lg:p-6">
          <form onSubmit={handleSearch} className="space-y-3 sm:space-y-0 sm:grid sm:grid-cols-1 lg:grid-cols-4 gap-3">
            {/* Row 1: Search (wider, spans 2 cols on lg), Subject (1 col), Sort (1 col) */}
            {/* Search - Full width on mobile, spans 2 cols on lg+ */}
            <div className="relative lg:col-span-2">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-sl-text-muted" />
              <Input
                type="text"
                placeholder="Search tutors, subjects, topics..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 w-full h-[48px]"
              />
            </div>

            {/* Subject Filter - Full width on mobile, 1 col on lg+ */}
            <Select
              onValueChange={(value) => {
                setSelectedSubject(value)
                setPagination(prev => ({ ...prev, page: 1 }))
              }}
              defaultValue={selectedSubject}
              disabled={loadingSubjects}
            >
              <SelectTrigger
                leadingIcon={<BookOpen className="w-4 h-4" />}
                highlight={selectedSubject !== 'All Subjects'}
                placeholder={loadingSubjects ? 'Loading subjects...' : 'All Subjects'}
                className="h-[48px]"
              />
              <SelectContent maxHeight={320}>
                <SelectLabel>Subject</SelectLabel>
                <SelectItem value="All Subjects">All Subjects</SelectItem>
                <SelectSeparator />
                {subjects?.map((s) => (
                  <SelectItem key={s} value={s}>{s}</SelectItem>
                ))}
              </SelectContent>
            </Select>

            {/* Sort Filter - 1 col on lg, no leading chevron icon */}
            <Select
              onValueChange={(value) => {
                setSortBy(value as 'rating' | 'rate' | 'reviews' | 'name')
                setPagination(prev => ({ ...prev, page: 1 }))
              }}
              defaultValue={sortBy}
            >
              <SelectTrigger
                highlight={sortBy !== 'rating'}
                placeholder="Highest Rated"
                className="h-[48px]"
              />
              <SelectContent>
                <SelectLabel>Sort By</SelectLabel>
                <SelectItem value="rating">Highest Rated</SelectItem>
                <SelectItem value="rate">Lowest Rate</SelectItem>
                <SelectItem value="reviews">Most Reviews</SelectItem>
                <SelectItem value="name">Name (A-Z)</SelectItem>
              </SelectContent>
            </Select>

            {/* Row 2: Expertise Levels - Full width on lg (spans 4 cols) */}
            <div className="lg:col-span-4">
              <ExpertiseSelector
                value={{
                  beginner: selectedExpertise.includes('beginner'),
                  intermediate: selectedExpertise.includes('intermediate'),
                  advanced: selectedExpertise.includes('advanced'),
                }}
                onChange={(expertise: { beginner: boolean; intermediate: boolean; advanced: boolean }) => {
                  const newLevels = Object.entries(expertise)
                    .filter(([, v]) => v)
                    .map(([k]) => k as 'beginner' | 'intermediate' | 'advanced')
                  setSelectedExpertise(newLevels)
                  setPagination(prev => ({ ...prev, page: 1 }))
                }}
                ariaLabel="Select expertise levels to filter by"
                disabled={loadingSubjects}
                variant="filter"
              />
            </div>

            {/* Row 3: Min Rating (2 cols) & Max Rate (2 cols) */}
            <Select
              onValueChange={(value) => {
                setMinRating(Number(value))
                setPagination(prev => ({ ...prev, page: 1 }))
              }}
              defaultValue={String(minRating)}
            >
              <SelectTrigger
                leadingIcon={<Star className="w-4 h-4 fill-current" />}
                highlight={minRating > 0}
                placeholder="Min Rating"
                className="h-[48px] lg:col-span-2"
              />
              <SelectContent>
                <SelectLabel>Minimum Rating</SelectLabel>
                <SelectItem value="0">No Minimum</SelectItem>
                <SelectSeparator />
                <SelectItem value="4">4+ Stars</SelectItem>
                <SelectItem value="4.5">4.5+ Stars</SelectItem>
                <SelectItem value="4.8">4.8+ Stars</SelectItem>
              </SelectContent>
            </Select>

            <Select
              onValueChange={(value) => {
                setMaxRate(value === MAX_RATE_ALL ? null : Number(value))
                setPagination(prev => ({ ...prev, page: 1 }))
              }}
              defaultValue={maxRate ? String(maxRate) : MAX_RATE_ALL}
            >
              <SelectTrigger
                leadingIcon={<Tag className="w-4 h-4" />}
                highlight={maxRate !== null}
                placeholder="Max Rate"
                className="h-[48px] lg:col-span-2"
              />
              <SelectContent>
                <SelectLabel>Maximum Hourly Rate</SelectLabel>
                <SelectItem value={MAX_RATE_ALL}>No Maximum</SelectItem>
                <SelectSeparator />
                <SelectItem value="250">₱250/hr</SelectItem>
                <SelectItem value="300">₱300/hr</SelectItem>
                <SelectItem value="400">₱400/hr</SelectItem>
                <SelectItem value="500">₱500/hr</SelectItem>
              </SelectContent>
            </Select>
          </form>
        </CardContent>
      </Card>

      {/* Subjects Error Display */}
      {subjectsError && (
        <Card className="border-sl-error/50 bg-sl-error/5">
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 text-sl-error">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <p>{subjectsError}</p>
              </div>
              <button
                onClick={() => {
                  setSubjectsError(null)
                  // Trigger subjects reload
                  const loadSubjects = async () => {
                    setLoadingSubjects(true)
                    try {
                      const subjectList = await getSubjects()
                      setSubjects(subjectList)
                    } catch (err) {
                      console.error('Failed to load subjects:', err)
                      setSubjectsError('Failed to load subjects. Please try again.')
                    } finally {
                      setLoadingSubjects(false)
                    }
                  }
                  loadSubjects()
                }}
                className="px-4 py-2 text-sm font-medium text-white bg-sl-error hover:bg-sl-error/90 rounded-lg transition-colors"
              >
                Retry
              </button>
            </div>
          </CardContent>
        </Card>
      )}
    </ErrorBoundary>
  )
}

// Main FindTutor page component
export function FindTutor() {
  const [tutors, setTutors] = useState<Tutor[]>([])
  const [subjects, setSubjects] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [loadingSubjects, setLoadingSubjects] = useState(true)
  const [subjectsError, setSubjectsError] = useState<string | null>(null)
  const [pagination, setPagination] = useState({
    page: 1,
    limit: 12,
    total: 0,
    totalPages: 0,
  })

  // Filter state
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedSubject, setSelectedSubject] = useState('All Subjects')
  const [selectedExpertise, setSelectedExpertise] = useState<('beginner' | 'intermediate' | 'advanced')[]>([])
  const [sortBy, setSortBy] = useState<'rating' | 'rate' | 'reviews' | 'name'>('rating')
  const [sortOrder, _setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [minRating, setMinRating] = useState(0)
  const [maxRate, setMaxRate] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Computed: active filter chips for display
  const hasActiveFilters = useMemo(() => {
    return (
      searchQuery ||
      selectedSubject !== 'All Subjects' ||
      selectedExpertise.length > 0 ||
      sortBy !== 'rating' ||
      minRating > 0 ||
      maxRate !== null
    )
  }, [searchQuery, selectedSubject, selectedExpertise, sortBy, minRating, maxRate])

  const activeFilterChips = useMemo(() => {
    const chips: Array<{ key: string; label: string; onRemove: () => void }> = []

    if (searchQuery) {
      chips.push({
        key: 'search',
        label: `Search: "${searchQuery}"`,
        onRemove: () => {
          setSearchQuery('')
          setPagination(prev => ({ ...prev, page: 1 }))
        },
      })
    }
    if (selectedSubject !== 'All Subjects') {
      chips.push({
        key: 'subject',
        label: `Subject: ${selectedSubject}`,
        onRemove: () => {
          setSelectedSubject('All Subjects')
          setPagination(prev => ({ ...prev, page: 1 }))
        },
      })
    }
    if (selectedExpertise.length > 0) {
      chips.push({
        key: 'expertise',
        label: `Level: ${selectedExpertise.map(e => expertiseLabels[e]).join(', ')}`,
        onRemove: () => {
          setSelectedExpertise([])
          setPagination(prev => ({ ...prev, page: 1 }))
        },
      })
    }
    if (sortBy !== 'rating') {
      const sortLabels: Record<string, string> = {
        rate: 'Lowest Rate',
        reviews: 'Most Reviews',
        name: 'Name (A-Z)',
      }
      chips.push({
        key: 'sort',
        label: `Sort: ${sortLabels[sortBy] || sortBy}`,
        onRemove: () => {
          setSortBy('rating')
          setPagination(prev => ({ ...prev, page: 1 }))
        },
      })
    }
    if (minRating > 0) {
      chips.push({
        key: 'minRating',
        label: `Min Rating: ${minRating}+`,
        onRemove: () => {
          setMinRating(0)
          setPagination(prev => ({ ...prev, page: 1 }))
        },
      })
    }
    if (maxRate !== null) {
      chips.push({
        key: 'maxRate',
        label: `Max Rate: ₱${maxRate}/hr`,
        onRemove: () => {
          setMaxRate(null)
          setPagination(prev => ({ ...prev, page: 1 }))
        },
      })
    }

    return chips
  }, [searchQuery, selectedSubject, selectedExpertise, sortBy, minRating, maxRate])

  const clearAllFilters = () => {
    setSearchQuery('')
    setSelectedSubject('All Subjects')
    setSelectedExpertise([])
    setSortBy('rating')
    setMinRating(0)
    setMaxRate(null)
    setPagination(prev => ({ ...prev, page: 1 }))
  }

  // Load tutors with current filters
  const loadTutors = useCallback(async () => {
    setLoading(true)
    setError(null)

    try {
      const filters: TutorFilters = {
        page: pagination.page,
        limit: pagination.limit,
        sortBy,
        sortOrder,
      }

      if (searchQuery) filters.search = searchQuery
      if (selectedSubject !== 'All Subjects') filters.subject = selectedSubject
      if (selectedExpertise.length > 0) filters.expertise = selectedExpertise
      if (minRating > 0) filters.minRating = minRating
      if (maxRate !== null) filters.maxRate = maxRate

      const response = await getTutors(filters)
      setTutors(response.data)
      setPagination(prev => ({
        ...prev,
        page: response.pagination.page,
        total: response.pagination.total,
        totalPages: response.pagination.totalPages,
      }))
    } catch (err) {
      setError('Failed to load tutors. Please try again.')
      console.error('FindTutor error:', err)
    } finally {
      setLoading(false)
    }
  }, [pagination.page, searchQuery, selectedSubject, selectedExpertise, sortBy, sortOrder, minRating, maxRate])

  // Load subjects on mount
  useEffect(() => {
    const loadSubjects = async () => {
      setLoadingSubjects(true)
      setSubjectsError(null)
      try {
        const subjectList = await getSubjects()
        setSubjects(subjectList)
      } catch (err) {
        console.error('Failed to load subjects:', err)
        setSubjectsError('Failed to load subjects. Please try again.')
      } finally {
        setLoadingSubjects(false)
      }
    }
    loadSubjects()
  }, [])

  // Load tutors when filters change
  useEffect(() => {
    loadTutors()
  }, [loadTutors])

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    setPagination(prev => ({ ...prev, page: 1 }))
    loadTutors()
  }

  const handlePageChange = (newPage: number) => {
    setPagination(prev => ({ ...prev, page: newPage }))
  }

  return (
    <ErrorBoundary
      fallback={
        <div className="flex flex-col items-center justify-center min-h-[400px] p-8 text-center animate-in slide-up">
          <div className="w-16 h-16 rounded-full bg-sl-error/10 flex items-center justify-center mb-6">
            <AlertCircle className="w-8 h-8 text-sl-error" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-semibold text-sl-text-primary mb-3">Something went wrong</h2>
          <p className="text-sl-text-secondary mb-6 max-w-md">
            Something went wrong while loading this page.
            Please try again or navigate back to the homepage.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 w-full max-w-xs">
            <button
              onClick={() => window.location.reload()}
              className="btn-primary flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              Try Again
            </button>
            <Link to="/" className="btn-secondary flex items-center justify-center gap-2">
              <Home className="w-4 h-4" aria-hidden="true" />
              Go Home
            </Link>
          </div>
          {import.meta.env.DEV && (
            <details className="mt-8 w-full max-w-md text-left">
              <summary className="cursor-pointer text-sm text-sl-text-secondary hover:text-sl-text-primary">
                Error Details (Development)
              </summary>
              <pre className="mt-3 p-4 bg-sl-bg-input border border-sl-border rounded-lg text-xs text-sl-text-secondary overflow-auto">
                {error || 'No error details available'}
              </pre>
            </details>
          )}
        </div>
      }
      onError={(err) => {
        console.error('FindTutor page error:', err)
        setError(err.message || 'Unknown error')
      }}
    >
      <div className="space-y-6 animate-in slide-up">
        {/* Page Header */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-sl-text-primary">Find a Tutor</h1>
            <p className="text-sl-text-secondary mt-1">Browse and connect with qualified CSU student tutors</p>
          </div>
        </div>

        {/* Search & Filters - using FilterBar component with its own error boundary */}
        <FilterBar
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          selectedSubject={selectedSubject}
          setSelectedSubject={setSelectedSubject}
          selectedExpertise={selectedExpertise}
          setSelectedExpertise={setSelectedExpertise}
          sortBy={sortBy}
          setSortBy={setSortBy}
          minRating={minRating}
          setMinRating={setMinRating}
          maxRate={maxRate}
          setMaxRate={setMaxRate}
          subjects={subjects}
          loadingSubjects={loadingSubjects}
          subjectsError={subjectsError}
          setSubjectsError={setSubjectsError}
          setLoadingSubjects={setLoadingSubjects}
          setSubjects={setSubjects}
          setPagination={setPagination}
          handleSearch={handleSearch}
        />

        {/* Active Filter Chips */}
        {hasActiveFilters && (
          <Card>
            <CardContent className="p-3 sm:p-4">
              <div className="flex flex-wrap items-center gap-2">
                <Filter className="w-4 h-4 text-sl-text-muted flex-shrink-0" />
                <span className="text-sm font-medium text-sl-text-secondary">Active filters:</span>
                {activeFilterChips.map((chip) => (
                  <span
                    key={chip.key}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full bg-sl-accent-primary/10 text-sl-accent-primary border border-sl-accent-primary/20"
                  >
                    {chip.label}
                    <button
                      onClick={chip.onRemove}
                      className="flex items-center justify-center w-4 h-4 rounded-full hover:bg-sl-accent-primary/20 transition-colors"
                      aria-label={`Remove ${chip.label} filter`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                <button
                  onClick={clearAllFilters}
                  className="text-xs font-medium text-sl-accent-primary hover:underline"
                >
                  Clear all
                </button>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Results Info */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <p className="text-sm text-sl-text-secondary">
            Showing {tutors?.length ?? 0} of {pagination.total} tutor{pagination.total !== 1 ? 's' : ''}
          </p>
        </div>

        {/* Tutor Grid */}
        {error && !loading && (
          <Card className="border-sl-error/50">
            <CardContent className="p-3 sm:p-4">
              <div className="flex items-center gap-3 text-sl-error">
                <AlertCircle className="w-5 h-5 flex-shrink-0" />
                <p>{error}</p>
              </div>
            </CardContent>
          </Card>
        )}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {[...Array(6)].map((_, i) => (
              <Card key={i} className="h-full animate-pulse">
                <CardContent className="p-5">
                  <div className="space-y-4">
                    <div className="flex gap-4">
                      <div className="w-14 h-14 rounded-xl bg-sl-bg-input" />
                      <div className="flex-1 space-y-2">
                        <div className="h-5 w-3/4 bg-sl-bg-input rounded" />
                        <div className="h-4 w-1/2 bg-sl-bg-input rounded" />
                      </div>
                    </div>
                    <div className="h-4 w-full bg-sl-bg-input rounded" />
                    <div className="h-4 w-2/3 bg-sl-bg-input rounded" />
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (tutors?.length ?? 0) === 0 ? (
          <Card className="text-center py-8 sm:py-12">
            <CardContent className="p-4 sm:p-6">
              <Search className="w-12 h-12 text-sl-border mx-auto mb-4" />
              <h3 className="text-lg font-medium text-sl-text-primary mb-2">No tutors found</h3>
              <p className="text-sl-text-secondary">Try adjusting your search or filters</p>
              {hasActiveFilters && (
                <button
                  onClick={clearAllFilters}
                  className="mt-4 text-sm font-medium text-sl-accent-primary hover:underline flex items-center gap-1 mx-auto"
                >
                  <Filter className="w-4 h-4" />
                  Clear filters
                </button>
              )}
            </CardContent>
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {tutors?.map((tutor) => (
                <Card key={tutor.id} className="hover:shadow-card-hover transition-shadow duration-300 h-full flex flex-col">
                  <CardContent className="p-5 flex flex-col h-full">
                    {/* Tutor Header - Centered Stacked Layout */}
                    <div className="flex flex-col items-center text-center mb-4">
                      {/* Avatar with sessions badge */}
                      <div className="relative mb-3">
                        <Avatar
                          src={tutor.profilePicture || undefined}
                          alt={tutor.name}
                          fallback={tutor.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                          className="w-20 h-20"
                          shape="circle"
                        />
                        {tutor.sessionsCount > 0 && (
                          <span className="absolute bottom-0 right-0 z-20 w-6 h-6 bg-sl-accent-primary text-white rounded-full flex items-center justify-center ring-2 ring-sl-bg-card">
                            <Award className="w-3.5 h-3.5" aria-hidden="true" />
                          </span>
                        )}
                      </div>
                      {/* Name */}
                      <h3 className="text-lg font-semibold text-sl-text-primary break-words w-full">
                        {tutor.name}
                      </h3>
                      {/* Info pills row */}
                      <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full border border-sl-border bg-sl-bg-secondary text-sl-text-secondary">
                          <Star className="w-3.5 h-3.5 fill-yellow-500 text-yellow-500" />
                          <span>{tutor.rating} ({tutor.reviewCount} reviews)</span>
                        </span>
                        {tutor.sessionsCount > 0 && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full border border-sl-border bg-sl-accent-primary/10 text-sl-accent-primary">
                            <Award className="w-3.5 h-3.5" />
                            <span>{tutor.sessionsCount} session{tutor.sessionsCount !== 1 ? 's' : ''}</span>
                          </span>
                        )}
                        {tutor.course && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full border border-sl-border bg-sl-bg-secondary text-sl-text-secondary max-w-full">
                            <GraduationCap className="w-3.5 h-3.5 flex-shrink-0" />
                            <span className="truncate">{tutor.course}</span>
                          </span>
                        )}
                        {tutor.college && (
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-full border border-sl-border bg-sl-bg-secondary text-sl-text-secondary max-w-full">
                            <School className="w-3.5 h-3.5 flex-shrink-0" />
                            <span className="truncate">{tutor.college}</span>
                          </span>
                        )}
                      </div>
                      {/* Subject chips */}
                      <div className="flex flex-wrap justify-center gap-1.5 mt-2">
                        {tutor.subjects?.slice(0, 3).map((subject) => (
                          <span key={subject} className="px-2.5 py-1 text-xs bg-sl-bg-input border border-sl-border rounded-full text-sl-text-secondary">
                            {subject}
                          </span>
                        ))}
                        {(tutor.subjects?.length ?? 0) > 3 && (
                          <span className="px-2.5 py-1 text-xs bg-sl-bg-input border border-sl-border rounded-full text-sl-text-muted">
                            +{(tutor.subjects?.length ?? 0) - 3} more
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Expertise - Per Subject */}
                    <div className="mt-4 pt-4 border-t border-sl-border">
                      <p className="text-xs text-sl-text-muted mb-2">Expertise:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {tutor.subjects?.slice(0, 4).map((subject) => {
                          const subjectExpertise = tutor.expertiseLevels?.[subject] || tutor.expertise
                          const colors = expertiseColors[subjectExpertise] || expertiseColors.intermediate
                          return (
                            <span
                              key={subject}
                              className={cn(
                                'inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded-full',
                                colors.bg,
                                colors.text,
                                colors.border
                              )}
                            >
                              {colors.icon}
                              <span className="capitalize">{subjectExpertise}</span>
                              <span className="text-[10px] opacity-70">{subject}</span>
                            </span>
                          )
                        })}
                        {(tutor.subjects?.length ?? 0) > 4 && (
                          <span className="px-2 py-1 text-xs bg-sl-bg-input border border-sl-border rounded-full text-sl-text-muted">
                            +{(tutor.subjects?.length ?? 0) - 4} more
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Availability Preview */}
                    <div className="mt-4">
                      <p className="text-xs text-sl-text-muted mb-2">Available this week:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {(() => {
                          const daysWithSlots = Object.entries(tutor.availability || {})
                            .filter(([, slots]) => slots && Object.values(slots).some(v => v))
                            .map(([day, slots]) => ({
                              day: day.charAt(0).toUpperCase() + day.slice(1),
                              slots: Object.entries(slots || {})
                                .filter(([, v]) => v)
                                .map(([slot]) => slot.charAt(0).toUpperCase() + slot.slice(1))
                                .join(', '),
                            }));

                          if (daysWithSlots.length === 0) {
                            return (
                              <span className="px-2 py-1 text-xs text-sl-text-muted">
                                No availability set
                              </span>
                            );
                          }

                          return (
                            <>
                              {daysWithSlots.slice(0, 3).map((d) => (
                                <span key={d.day} className="px-2 py-1 text-xs bg-sl-bg-input border border-sl-border rounded-lg text-sl-text-secondary">
                                  {d.day}: {d.slots}
                                </span>
                              ))}
                              {daysWithSlots.length > 3 && (
                                <span className="px-2 py-1 text-xs bg-sl-bg-input border border-sl-border rounded-lg text-sl-text-muted">
                                  +{daysWithSlots.length - 3} more
                                </span>
                              )}
                            </>
                          );
                        })()}
                      </div>
                    </div>

                    {/* Bio */}
                    <p className="mt-4 text-sm text-sl-text-secondary line-clamp-2">{tutor.bio || tutor.about || 'No bio available'}</p>

                    {/* Action Buttons */}
                    <div className="mt-auto pt-4 flex gap-2">
                      <Link
                        to={`/book-session?tutorId=${tutor.id}`}
                        className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 text-base font-semibold rounded-xl bg-sl-accent-primary text-white hover:bg-sl-accent-primary/90 hover:shadow-glow-primary hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card"
                      >
                        Book Session
                      </Link>
                      <Link
                        to={`/tutor/${tutor.id}`}
                        className="inline-flex items-center justify-center gap-2 px-4 py-3 text-base font-semibold rounded-xl bg-sl-bg-secondary text-sl-text-primary border border-sl-border hover:bg-sl-bg-input hover:border-sl-accent-primary/50 hover:text-sl-accent-primary active:scale-[0.98] transition-all duration-200"
                      >
                        View Profile
                      </Link>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>

            {/* Pagination */}
            {pagination.totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-4 sm:mt-6">
                <button
                  onClick={() => handlePageChange(pagination.page - 1)}
                  disabled={pagination.page === 1}
                  className="px-4 py-2 text-sm font-medium text-sl-text-primary bg-sl-bg-secondary border border-sl-border rounded-lg hover:bg-sl-bg-input disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Previous
                </button>
                <span className="px-4 py-2 text-sm text-sl-text-secondary">
                  Page {pagination.page} of {pagination.totalPages}
                </span>
                <button
                  onClick={() => handlePageChange(pagination.page + 1)}
                  disabled={pagination.page === pagination.totalPages}
                  className="px-4 py-2 text-sm font-medium text-sl-text-primary bg-sl-bg-secondary border border-sl-border rounded-lg hover:bg-sl-bg-input disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                >
                  Next
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </ErrorBoundary>
  )
}