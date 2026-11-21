/**
 * Find Tutor Page
 * Search and filter tutors by subject, availability, rating
 */

import { useState, useEffect, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  Search,
  Star,
  BookOpen,
  ChevronDown,
  AlertCircle,
  Award,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Avatar } from '@/components/ui/avatar'
import { getTutors, getSubjects, type Tutor, type TutorFilters } from '@/services/tutorService'

const expertiseLabels: Record<string, string> = {
  beginner: 'Beginner',
  intermediate: 'Intermediate',
  advanced: 'Advanced',
}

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
  const [selectedExpertise, setSelectedExpertise] = useState('All Levels')
  const [sortBy, setSortBy] = useState<'rating' | 'rate' | 'reviews' | 'name'>('rating')
  const [sortOrder, _setSortOrder] = useState<'asc' | 'desc'>('desc')
  const [minRating, setMinRating] = useState(0)
  const [maxRate, setMaxRate] = useState<number | null>(null)
  const [error, setError] = useState<string | null>(null)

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
      if (selectedExpertise !== 'All Levels') filters.expertise = selectedExpertise as 'beginner' | 'intermediate' | 'advanced'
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
    <div className="space-y-6 animate-in slide-up">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-sl-text-primary">Find a Tutor</h1>
          <p className="text-sl-text-secondary mt-1">Browse and connect with qualified CSU student tutors</p>
        </div>
      </div>

      {/* Search & Filters */}
      <Card>
        <CardContent className="p-4 sm:p-6">
          <form onSubmit={handleSearch} className="space-y-4 sm:space-y-0 sm:flex sm:items-end sm:justify-between gap-4">
            {/* Search */}
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 text-sl-text-muted" />
              <Input
                type="text"
                placeholder="Search tutors, subjects, topics..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10"
              />
            </div>

            {/* Filters */}
            <div className="flex flex-wrap gap-2 sm:w-auto">
              <div className="relative">
                <select
                  value={selectedSubject}
                  onChange={(e) => {
                    setSelectedSubject(e.target.value)
                    setPagination(prev => ({ ...prev, page: 1 }))
                  }}
                  className="input-field pr-10 appearance-none cursor-pointer"
                  style={{ minWidth: '180px' }}
                  disabled={loadingSubjects}
                >
                  <option value="All Subjects">All Subjects</option>
                  {subjects?.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>
                {loadingSubjects && (
                  <span className="absolute right-8 top-1/2 -translate-y-1/2 text-sl-text-muted text-xs">Loading...</span>
                )}
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-sl-text-muted pointer-events-none" />
              </div>

              <div className="relative">
                <select
                  value={selectedExpertise}
                  onChange={(e) => {
                    setSelectedExpertise(e.target.value)
                    setPagination(prev => ({ ...prev, page: 1 }))
                  }}
                  className="input-field pr-10 appearance-none cursor-pointer"
                  style={{ minWidth: '150px' }}
                >
                  <option value="All Levels">All Levels</option>
                  <option value="beginner">Beginner</option>
                  <option value="intermediate">Intermediate</option>
                  <option value="advanced">Advanced</option>
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-sl-text-muted pointer-events-none" />
              </div>

              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(e) => {
                    setSortBy(e.target.value as 'rating' | 'rate' | 'reviews' | 'name')
                    setPagination(prev => ({ ...prev, page: 1 }))
                  }}
                  className="input-field pr-10 appearance-none cursor-pointer"
                  style={{ minWidth: '150px' }}
                >
                  <option value="rating">Highest Rated</option>
                  <option value="rate">Lowest Rate</option>
                  <option value="reviews">Most Reviews</option>
                  <option value="name">Name (A-Z)</option>
                </select>
                <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-sl-text-muted pointer-events-none" />
              </div>
            </div>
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

      {/* Results Info */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <p className="text-sm text-sl-text-secondary">
          Showing {tutors?.length ?? 0} of {pagination.total} tutor{pagination.total !== 1 ? 's' : ''}
        </p>

        {/* Additional Filters */}
        <div className="flex flex-wrap gap-2">
          <div className="relative">
            <select
              value={minRating}
              onChange={(e) => {
                setMinRating(Number(e.target.value))
                setPagination(prev => ({ ...prev, page: 1 }))
              }}
              className="input-field pr-10 appearance-none cursor-pointer text-sm"
              style={{ minWidth: '140px' }}
            >
              <option value={0}>Min Rating</option>
              <option value={4}>4+ Stars</option>
              <option value={4.5}>4.5+ Stars</option>
              <option value={4.8}>4.8+ Stars</option>
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-sl-text-muted pointer-events-none" />
          </div>

          <div className="relative">
            <select
              value={maxRate || ''}
              onChange={(e) => {
                setMaxRate(e.target.value ? Number(e.target.value) : null)
                setPagination(prev => ({ ...prev, page: 1 }))
              }}
              className="input-field pr-10 appearance-none cursor-pointer text-sm"
              style={{ minWidth: '140px' }}
            >
              <option value="">Max Rate</option>
              <option value={250}>₱250/hr</option>
              <option value={300}>₱300/hr</option>
              <option value={400}>₱400/hr</option>
              <option value={500}>₱500/hr</option>
            </select>
            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-sl-text-muted pointer-events-none" />
          </div>
        </div>
      </div>

      {/* Tutor Grid */}
      {error && !loading && (
        <Card className="border-sl-error/50">
          <CardContent className="p-4">
            <div className="flex items-center gap-3 text-sl-error">
              <AlertCircle className="w-5 h-5 flex-shrink-0" />
              <p>{error}</p>
            </div>
          </CardContent>
        </Card>
      )}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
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
        <Card className="text-center py-12">
          <CardContent>
            <Search className="w-12 h-12 text-sl-border mx-auto mb-4" />
            <h3 className="text-lg font-medium text-sl-text-primary mb-2">No tutors found</h3>
            <p className="text-sl-text-secondary">Try adjusting your search or filters</p>
          </CardContent>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {tutors?.map((tutor) => (
              <Card key={tutor.id} className="hover:shadow-card-hover transition-shadow duration-300 h-full flex flex-col">
                <CardContent className="p-5 flex flex-col h-full">
                  {/* Tutor Header */}
                  <div className="flex items-start gap-4">
                    <div className="relative flex-shrink-0">
                      <Avatar
                        src={tutor.profilePicture || undefined}
                        alt={tutor.name}
                        fallback={tutor.name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2)}
                        size="lg"
                      />
                      {tutor.sessionsCount > 0 && (
                        <span className="absolute -bottom-1 -right-1 w-6 h-6 bg-sl-accent-primary text-white text-[10px] font-medium rounded-full flex items-center justify-center">
                          <Award className="w-4 h-4" />
                        </span>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-semibold text-sl-text-primary truncate">{tutor.name}</h3>
                      <div className="flex items-center gap-2 mt-1">
                        <div className="flex items-center gap-1 text-yellow-500">
                          <Star className="w-4 h-4 fill-current" />
                          <span className="font-medium">{tutor.rating}</span>
                          <span className="text-sl-text-muted text-sm">({tutor.reviewCount} reviews)</span>
                        </div>
                        {tutor.sessionsCount > 0 && (
                          <span className="flex items-center gap-1 text-xs text-sl-accent-primary">
                            <Award className="w-3 h-3" />
                            {tutor.sessionsCount} sessions
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap gap-1.5 mt-2">
                        {tutor.subjects?.slice(0, 3).map((subject) => (
                          <span key={subject} className="px-2 py-0.5 text-xs bg-sl-bg-input border border-sl-border rounded-full text-sl-text-secondary">
                            {subject}
                          </span>
                        ))}
                        {(tutor.subjects?.length ?? 0) > 3 && (
                          <span className="px-2 py-0.5 text-xs bg-sl-bg-input border border-sl-border rounded-full text-sl-text-muted">
                            +{(tutor.subjects?.length ?? 0) - 3} more
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Expertise & Rate */}
                  <div className="flex items-center justify-between mt-4 pt-4 border-t border-sl-border">
                    <div className="flex items-center gap-2 text-sm text-sl-text-secondary">
                      <BookOpen className="w-4 h-4" />
                      <span className="capitalize">{expertiseLabels[tutor.expertise] || tutor.expertise}</span>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-sl-text-primary">₱{tutor.hourlyRate}</p>
                      <p className="text-xs text-sl-text-muted">/hour</p>
                    </div>
                  </div>

                  {/* Availability Preview */}
                  <div className="mt-4">
                    <p className="text-xs text-sl-text-muted mb-2">Available this week:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {Object.entries(tutor.availability || {})
                        .filter(([, slots]) => slots && Object.values(slots).some(v => v))
                        .slice(0, 2)
                        .map(([day, slots]) => (
                          <span key={day} className="px-2 py-1 text-xs bg-sl-bg-input border border-sl-border rounded-lg text-sl-text-secondary">
                            {day.charAt(0).toUpperCase() + day.slice(1)}: {Object.entries(slots || {})
                              .filter(([, v]) => v)
                              .map(([slot]) => slot.charAt(0).toUpperCase() + slot.slice(1))
                              .join(', ')}
                          </span>
                        ))}
                      {(Object.keys(tutor.availability || {}).length > 2 || Object.entries(tutor.availability || {}).filter(([, slots]) => slots && Object.values(slots).some(v => v)).length > 2) && (
                        <span className="px-2 py-1 text-xs bg-sl-bg-input border border-sl-border rounded-lg text-sl-text-muted">
                          + more
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Bio */}
                  <p className="mt-4 text-sm text-sl-text-secondary line-clamp-2 flex-1">{tutor.bio || tutor.about || 'No bio available'}</p>

                  {/* Action Button */}
                  <Link
                    to={`/tutor/${tutor.id}`}
                    className="mt-4 w-full inline-flex items-center justify-center gap-2 px-6 py-3.5 text-base font-semibold rounded-xl bg-sl-accent-primary text-white hover:bg-sl-accent-primary/90 hover:shadow-glow-primary hover:-translate-y-0.5 active:scale-[0.98] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sl-accent-primary focus-visible:ring-offset-2 focus-visible:ring-offset-sl-bg-card"
                  >
                    View Profile
                    <ChevronDown className="w-4 h-4" />
                  </Link>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Pagination */}
          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-center gap-2 mt-6">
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
  )
}