/**
 * Profile Page
 * View and edit user profile information
 */

import { useState, useEffect, useRef, useCallback } from 'react'
import { Link } from 'react-router-dom'
import {
  User,
  GraduationCap,
  BookOpen,
  Edit,
  Save,
  Camera,
  X,
  Calendar,
  Link as LinkIcon,
  Plus,
  Trash2,
  Loader2,
  Search,
  AlertCircle,
  CheckCircle,
  Sparkles,
  MessageSquare,
  Award,
  Zap,
  Target,
  ChevronDown,
  School,
} from 'lucide-react'
import { SectionCard } from '@/components/ui/section-card'
import { CollegeSelector } from '@/components/CollegeSelector'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Avatar } from '@/components/ui/avatar'
import { ToggleGroup as SegmentedControl, type SegmentedControlItem } from '@/components/ui/segmented-control'
import { cn, getInitials } from '@/utils'
import { useAuth } from '@/hooks/useAuth'
import { useForm, useFieldArray, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useToast } from '@/components/ui/toaster'
import imageCompression from 'browser-image-compression'
import {
  getProfile,
  updateTutorProfile,
  removeProfilePhoto,
  type UserProfile,
  type UpdateTutorProfileRequest,
} from '@/services/profileService'
import { api } from '@/services/api'
import { getSubjects } from '@/services/tutorService'

type ExpertiseLevel = 'beginner' | 'intermediate' | 'advanced'

// Color coding for expertise levels
const expertiseColors: Record<string, { bg: string; text: string; border: string; icon: React.ReactNode; label: string; description: string }> = {
  beginner: { bg: 'bg-emerald-500/15', text: 'text-emerald-400', border: 'border-emerald-500/30', icon: <Sparkles className="w-4 h-4" />, label: 'Beginner', description: 'New to teaching this subject' },
  intermediate: { bg: 'bg-amber-500/15', text: 'text-amber-400', border: 'border-amber-500/30', icon: <Zap className="w-4 h-4" />, label: 'Intermediate', description: 'Comfortable with core concepts' },
  advanced: { bg: 'bg-rose-500/15', text: 'text-rose-400', border: 'border-rose-500/30', icon: <Award className="w-4 h-4" />, label: 'Advanced', description: 'Deep expertise, can teach complex topics' },
}

// Expertise items for SegmentedControl
const expertiseItems: SegmentedControlItem[] = [
  { value: 'beginner', label: 'Beginner', subLabel: 'Learning basics', icon: <Sparkles className="w-4 h-4" /> },
  { value: 'intermediate', label: 'Intermediate', subLabel: 'Solid foundation', icon: <Zap className="w-4 h-4" /> },
  { value: 'advanced', label: 'Advanced', subLabel: 'Expert level', icon: <Award className="w-4 h-4" /> },
]

const MAX_SUBJECTS = 10
const MAX_BIO_LENGTH = 500

/**
 * Compress and resize image before upload
 * Max 512x512, ~300KB, converts to WebP
 */
async function compressImage(file: File): Promise<File> {
  const options = {
    maxSizeMB: 0.3, // ~300KB
    maxWidthOrHeight: 512,
    useWebWorker: true,
    fileType: 'image/webp',
    initialQuality: 0.8,
  }

  try {
    const compressedFile = await imageCompression(file, options)
    return compressedFile
  } catch (error) {
    console.error('Image compression failed:', error)
    return file
  }
}

const subjectSchema = z.object({
  id: z.string(),
  name: z.string().min(1, 'Subject name is required'),
  expertise: z.enum(['beginner', 'intermediate', 'advanced']),
})

const profileSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters').max(100),
  course: z.string().min(2, 'Course must be at least 2 characters').max(100),
  yearLevel: z.string().max(20).optional(),
  learningGoal: z.string().max(500).optional(),
  bio: z.string().max(MAX_BIO_LENGTH, `Bio must be less than ${MAX_BIO_LENGTH} characters`).optional(),
  college: z.string().optional(),
  subjects: z.array(subjectSchema).optional(),
  expertise: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
})

type ProfileFormData = z.infer<typeof profileSchema>

function generateId(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
}

/** Build the form's default values from the profile returned by the API */
function buildFormValues(profile: UserProfile): ProfileFormData {
  const tutor = profile.tutorProfile
  const baseExpertise = (tutor?.expertise as ExpertiseLevel) || 'intermediate'
  return {
    fullName: profile.fullName || '',
    course: profile.course || '',
    college: profile.college || '',
    bio: tutor?.bio || profile.bio || '',
    subjects: (tutor?.subjects || []).map((name: string) => ({
      id: generateId(),
      name,
      expertise: ((tutor?.expertiseLevels?.[name] as ExpertiseLevel) || baseExpertise) as ExpertiseLevel,
    })),
    expertise: baseExpertise,
  }
}

export function Profile() {
  const { user, updateUser } = useAuth()
  const { toast } = useToast()
  const [isEditing, setIsEditing] = useState(false)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [removingAvatar, setRemovingAvatar] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [profileData, setProfileData] = useState<UserProfile | null>(null)
  const [availableSubjects, setAvailableSubjects] = useState<string[]>([])
  const [subjectSearch, setSubjectSearch] = useState('')
  const [showSubjectSearch, setShowSubjectSearch] = useState(false)
  const [subjectSearchResults, setSubjectSearchResults] = useState<string[]>([])
  const [dirty, setDirty] = useState(false)
  const [subjectComboboxHighlighted, setSubjectComboboxHighlighted] = useState(0)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const subjectComboboxInputRef = useRef<HTMLInputElement>(null)

  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
    reset,
    setValue,
  } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: '',
      course: '',
      bio: '',
      subjects: [],
      expertise: 'intermediate',
    },
    mode: 'onChange',
  })

  const { append, remove } = useFieldArray({
    control,
    name: 'subjects',
  })

  const watchedSubjects = useWatch({ control, name: 'subjects' }) || []
  const watchedBio = useWatch({ control, name: 'bio' }) || ''
  const watchedExpertise = (useWatch({ control, name: 'expertise' }) || 'intermediate') as ExpertiseLevel
  const watchedFullName = useWatch({ control, name: 'fullName' }) || ''
  const watchedCourse = useWatch({ control, name: 'course' }) || ''
  const watchedCollege = useWatch({ control, name: 'college' }) || ''

  const isTutor = user?.role === 'tutor' || user?.role === 'both'

  // Track dirty state
  useEffect(() => {
    if (isEditing && profileData) {
      const original = buildFormValues(profileData)
      const signature = (subs: { name: string; expertise: string }[]) =>
        JSON.stringify(
          subs
            .map((s) => `${s.name}:${s.expertise}`)
            .sort()
        )

      const hasChanges =
        watchedFullName !== (original.fullName || '') ||
        watchedCourse !== (original.course || '') ||
        watchedCollege !== (original.college || '') ||
        watchedBio !== (original.bio || '') ||
        signature(watchedSubjects) !== signature(original.subjects || []) ||
        watchedExpertise !== (original.expertise || 'intermediate') ||
        avatarFile !== null
      setDirty(hasChanges)
    }
  }, [watchedFullName, watchedCourse, watchedCollege, watchedBio, watchedSubjects, watchedExpertise, avatarFile, isEditing, profileData])

  // Fetch available subjects for searchable combobox
  useEffect(() => {
    const fetchSubjects = async () => {
      try {
        const subjects = await getSubjects()
        setAvailableSubjects(subjects)
      } catch (error) {
        console.error('Failed to fetch subjects:', error)
      }
    }
    fetchSubjects()
  }, [])

  // Subject search (filters out already-selected subjects)
  const runSubjectSearch = useCallback(
    (query: string) => {
      const selected = watchedSubjects.map((s) => s.name)
      const base = availableSubjects.filter((s: string) => !selected.includes(s))
      if (!query.trim()) {
        setSubjectSearchResults(base)
        return
      }
      setSubjectSearchResults(base.filter((s: string) => s.toLowerCase().includes(query.toLowerCase())))
    },
    [availableSubjects, watchedSubjects]
  )

  useEffect(() => {
    runSubjectSearch(subjectSearch)
  }, [subjectSearch, runSubjectSearch])

  // Load profile data on mount
  useEffect(() => {
    const loadProfile = async () => {
      setLoading(true)
      try {
        const profile = await getProfile()
        setProfileData(profile)
        reset(buildFormValues(profile))
        if (profile.profilePicture) {
          setAvatarPreview(profile.profilePicture)
        }
      } catch (err) {
        console.error('Failed to load profile:', err)
        toast({
          title: 'Error',
          description: 'Failed to load profile. Please refresh the page.',
          variant: 'error',
        })
      } finally {
        setLoading(false)
      }
    }
    loadProfile()
  }, [reset, toast])

  const handleAddSubject = (value: string) => {
    if (!value) return
    // Handle custom subject: format is "__custom__:Subject Name"
    const isCustom = value.startsWith('__custom__:')
    const subjectName = isCustom ? value.slice('__custom__:'.length) : value
    const trimmed = subjectName.trim().slice(0, 50)
    if (!trimmed) return
    if (watchedSubjects.length >= MAX_SUBJECTS) return
    if (watchedSubjects.some((s) => s.name.toLowerCase() === trimmed.toLowerCase())) return
    append({ id: generateId(), name: trimmed, expertise: watchedExpertise })
    setSubjectSearch('')
    setShowSubjectSearch(false)
  }

  const handleSubjectChange = (index: number, value: string) => {
    const subjects = [...watchedSubjects]
    subjects[index] = { ...subjects[index], name: value }
    setValue('subjects', subjects, { shouldValidate: true })
  }

  const handleSubjectExpertiseChange = (index: number, value: string) => {
    const subjects = [...watchedSubjects]
    subjects[index] = { ...subjects[index], expertise: value as ExpertiseLevel }
    setValue('subjects', subjects, { shouldValidate: true })
  }

  const handleRemoveSubject = (index: number) => {
    remove(index)
  }

  const onSubmit = async (data: ProfileFormData) => {
    if (!dirty) return

    setSaving(true)
    try {
      // Build FormData to send avatar + profile data in ONE request
      const formData = new FormData()
      formData.append('fullName', data.fullName)
      formData.append('course', data.course)
      if (data.yearLevel) formData.append('yearLevel', data.yearLevel)
      if (data.learningGoal) formData.append('learningGoal', data.learningGoal)
      if (data.bio) formData.append('bio', data.bio)
      if (data.college) formData.append('college', data.college)

      // Include avatar file if selected
      if (avatarFile) {
        setUploading(true)
        formData.append('photo', avatarFile)
      }

      // DEBUG: Log FormData contents before sending
      console.log('[FRONTEND SUBMIT] avatarFile:', avatarFile ? {
        name: avatarFile.name,
        size: avatarFile.size,
        type: avatarFile.type,
        isFile: avatarFile instanceof File,
      } : null)
      console.log('[FRONTEND SUBMIT] formData entries:', [...formData.entries()].map(([k, v]) => [k, v instanceof File ? `File(${v.name}, ${v.size}, ${v.type})` : v]))
      console.log('[FRONTEND SUBMIT] url: /api/profile, method: PATCH')

      // Send multipart PATCH to /api/profile
      const response = await api.patch<{ profile: UserProfile }>('/profile', formData)

      // Update avatar preview and auth state immediately from response
      if (response.profile.profilePicture) {
        setAvatarPreview(response.profile.profilePicture)
        updateUser({ avatar: response.profile.profilePicture })
      }
      setAvatarFile(null)
      setUploading(false)

      // 2. Update tutor profile (tutors only)
      if (isTutor) {
        const subjects = data.subjects || []
        const expertiseLevels: Record<string, string> = {}
        subjects.forEach((s) => {
          expertiseLevels[s.name] = s.expertise
        })

        const tutorPayload = {
          bio: data.bio || '',
          subjects: subjects.map((s) => s.name),
          expertise: data.expertise || 'intermediate',
          expertiseLevels,
        } as unknown as UpdateTutorProfileRequest
        await updateTutorProfile(tutorPayload)
      }

      // 3. Refresh local state from response
      // Merge (don't replace): PATCH /api/profile doesn't return role/tutorProfile,
      // so keep existing fields to ensure the updated college shows immediately
      // without blanking other sections.
      const mergedProfile = profileData
        ? { ...profileData, ...response.profile }
        : response.profile
      setProfileData(mergedProfile)
      reset(buildFormValues(mergedProfile))
      updateUser({ fullName: data.fullName, course: data.course } as any)

      setIsEditing(false)
      setDirty(false)
      toast({
        title: 'Profile Updated',
        description: 'Your changes have been saved.',
        variant: 'success',
      })
    } catch (error) {
      setUploading(false)
      const errorMessage = error instanceof Error ? error.message : 'Could not update your profile. Please try again.'
      toast({
        title: 'Update Failed',
        description: errorMessage,
        variant: 'error',
      })
    } finally {
      setSaving(false)
    }
  }

  const handleCancel = () => {
    if (profileData) {
      reset(buildFormValues(profileData))
    }
    setIsEditing(false)
    setAvatarPreview(profileData?.profilePicture || null)
    setAvatarFile(null)
    setUploadProgress(0)
    setShowSubjectSearch(false)
    setSubjectSearch('')
    setDirty(false)
  }

  const handleAvatarChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      const allowedTypes = ['image/jpeg', 'image/png', 'image/webp']
      const maxSize = 5 * 1024 * 1024 // 5MB

      if (!allowedTypes.includes(file.type)) {
        toast({
          title: 'Invalid File Type',
          description: 'Please select a JPG, PNG, or WebP image. GIFs are not supported.',
          variant: 'error',
        })
        return
      }

      if (file.size > maxSize) {
        toast({
          title: 'File Too Large',
          description: 'Profile photo must be under 5MB.',
          variant: 'error',
        })
        return
      }

      setUploading(true)
      setUploadProgress(10)
      try {
        const compressedFile = await compressImage(file)
        setUploadProgress(100)
        setAvatarFile(compressedFile)

        const reader = new FileReader()
        reader.onload = (e) => {
          setAvatarPreview(e.target?.result as string)
        }
        reader.readAsDataURL(compressedFile)

        if (compressedFile.size < file.size * 0.9) {
          const reduction = Math.round((1 - compressedFile.size / file.size) * 100)
          toast({
            title: 'Image Compressed',
            description: `Image compressed by ${reduction}% (${(file.size / 1024 / 1024).toFixed(1)}MB → ${(compressedFile.size / 1024 / 1024).toFixed(2)}MB)`,
            variant: 'default',
          })
        }
      } catch (error) {
        toast({
          title: 'Compression Failed',
          description: 'Failed to compress image. Please try a smaller file.',
          variant: 'error',
        })
      } finally {
        setUploading(false)
        setUploadProgress(0)
      }
    }
  }

  const handleRemoveAvatar = async () => {
    if (!window.confirm('Remove your profile photo?')) return

    setRemovingAvatar(true)
    try {
      const result = await removeProfilePhoto()
      setAvatarPreview(result.profilePicture)
      setAvatarFile(null)
      updateUser({ avatar: result.profilePicture })
      toast({
        title: 'Photo Removed',
        description: 'Your profile photo has been removed.',
        variant: 'success',
      })
    } catch (error) {
      toast({
        title: 'Failed to Remove',
        description: error instanceof Error ? error.message : 'Could not remove photo.',
        variant: 'error',
      })
    } finally {
      setRemovingAvatar(false)
    }
  }

  const initials = getInitials(user?.fullName || 'U')

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto space-y-6 animate-in slide-up">
        <div className="flex items-center justify-center min-h-[40vh]">
          <div className="flex flex-col items-center gap-4">
            <div className="w-8 h-8 border-4 border-sl-accent-primary border-t-transparent rounded-full animate-spin" />
            <p className="text-sl-text-secondary">Loading profile...</p>
          </div>
        </div>
      </div>
    )
  }

  const avatarSrc = avatarPreview || profileData?.profilePicture || undefined

  const bioLength = watchedBio.length
  const bioColorClass = bioLength >= MAX_BIO_LENGTH ? 'text-sl-error' : bioLength >= 400 ? 'text-sl-warning' : 'text-sl-text-muted'

  return (
    <div className="max-w-3xl mx-auto space-y-4 sm:space-y-6 animate-in slide-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-sl-text-primary">My Profile</h1>
          <p className="text-sl-text-secondary mt-1">Manage your personal information and preferences</p>
        </div>
      </div>

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 sm:space-y-6" noValidate>
        {/* Profile Header Card */}
        <SectionCard
          title="Profile Information"
          icon={<User className="w-5 h-5" />}
          className="animate-in slide-up"
        >
          <div className="flex flex-col items-center gap-4 sm:gap-6">
            {/* Avatar */}
            <div className="relative">
              <div className="relative">
                <Avatar
                  src={avatarSrc}
                  alt={user?.fullName || 'Avatar'}
                  fallback={initials}
                  className="ring-4 ring-sl-bg-card shadow-[0_0_0_1px_rgba(119,117,245,0.2)] transition-all duration-300 w-40 h-40 sm:w-48 sm:h-48 mx-auto"
                  shape="circle"
                />
                {isEditing && (
                  <>
                    {/* Camera button */}
                    <label className="absolute bottom-0 right-0 w-10 h-10 rounded-full bg-sl-accent-primary flex items-center justify-center cursor-pointer hover:bg-sl-accent-primary/90 transition-colors ring-4 ring-sl-bg-card shadow-lg">
                      <Camera className="w-5 h-5 text-white" />
                      <input
                        type="file"
                        ref={fileInputRef}
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleAvatarChange}
                        className="sr-only"
                        disabled={uploading || saving}
                      />
                    </label>
                    {/* Remove button when there's an avatar */}
                    {(avatarSrc || avatarFile) && (
                      <button
                        type="button"
                        onClick={handleRemoveAvatar}
                        disabled={removingAvatar || uploading || saving}
                        className="absolute -top-2 -right-2 w-8 h-8 rounded-full bg-sl-error/90 flex items-center justify-center text-white hover:bg-sl-error transition-colors ring-4 ring-sl-bg-card shadow-lg"
                        aria-label="Remove profile photo"
                      >
                        {removingAvatar ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Trash2 className="w-4 h-4" />
                        )}
                      </button>
                    )}
                    {/* Upload progress overlay */}
                    {uploading && (
                      <div className="absolute inset-0 rounded-full bg-black/50 flex flex-col items-center justify-center ring-4 ring-sl-bg-card">
                        <Loader2 className="w-8 h-8 text-white animate-spin mb-2" />
                        <div className="w-24 bg-white/20 rounded-full h-2 overflow-hidden">
                          <div
                            className="bg-sl-accent-primary h-full rounded-full transition-all duration-300"
                            style={{ width: `${uploadProgress}%` }}
                          />
                        </div>
                        <span className="text-white text-xs mt-1">{uploadProgress}%</span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Basic Info */}
            <div className="w-full text-center">
              {isEditing ? (
                <div className="space-y-3 w-full max-w-sm mx-auto">
                  <Input
                    {...register('fullName')}
                    placeholder="Full name"
                    className="bg-transparent border-0 focus:ring-0 focus:border-0 text-xl sm:text-2xl font-bold text-sl-text-primary text-center"
                    disabled={saving}
                  />
                  {errors.fullName && (
                    <p className="text-sm text-sl-error flex items-center justify-center gap-1" role="alert">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {errors.fullName.message}
                    </p>
                  )}
                  <Input
                    {...register('course')}
                    placeholder="Course / Program"
                    className="bg-sl-bg-input border-sl-border text-sm text-center"
                    disabled={saving}
                  />
                  {errors.course && (
                    <p className="text-sm text-sl-error flex items-center justify-center gap-1" role="alert">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {errors.course.message}
                    </p>
                  )}
                  {/* College / Academic Affiliation - same shared list as registration */}
                  <div className="text-left">
                    <CollegeSelector
                      label="College"
                      value={watchedCollege}
                      onChange={(val) => setValue('college', val, { shouldValidate: true })}
                      error={errors.college?.message}
                      disabled={saving}
                      placeholder="Select your college"
                      id="profile-college"
                    />
                  </div>
                  <Button type="button" variant="ghost" size="sm" onClick={handleCancel} className="w-full min-h-[44px]" disabled={saving}>
                    <X className="w-4 h-4 mr-1" />
                    Cancel
                  </Button>
                </div>
              ) : (
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold text-sl-text-primary text-center break-words mb-1">{user?.fullName}</h2>
                  <p className="text-sm sm:text-base text-sl-text-secondary text-center truncate mb-3">{user?.email}</p>
                  <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
                    <Badge variant="outline" className="gap-1.5 max-w-full">
                      <GraduationCap className="w-3 h-3 flex-shrink-0" />
                      <span className="truncate">{user?.course}</span>
                    </Badge>
                    {profileData?.college ? (
                      <Badge variant="outline" className="gap-1.5 max-w-full">
                        <School className="w-3 h-3 flex-shrink-0" />
                        <span className="truncate">{profileData.college}</span>
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="gap-1.5 text-sl-text-muted">
                        <School className="w-3 h-3 flex-shrink-0" />
                        College not set
                      </Badge>
                    )}
                    <Badge
                      variant={
                        user?.role === 'tutor' ? 'success' :
                        user?.role === 'both' ? 'warning' : 'default'
                      }
                      className="gap-1.5"
                    >
                      <BookOpen className="w-3 h-3" />
                      {user?.role === 'seeker' ? 'Seeker' : user?.role === 'tutor' ? 'Tutor' : 'Both'}
                    </Badge>
                    <Badge variant="secondary" className="gap-1.5">
                      <Calendar className="w-3 h-3" />
                      Member since {new Date().getFullYear()}
                    </Badge>
                  </div>
                  <Button type="button" variant="primary" size="sm" onClick={() => setIsEditing(true)} className="mt-4 w-full max-w-xs mx-auto min-h-[44px]">
                    <Edit className="w-4 h-4 mr-1" />
                    Edit Profile
                  </Button>
                </div>
              )}
            </div>
          </div>
        </SectionCard>

        {/* Tutor Profile Section */}
        {isTutor && (
          <SectionCard
            title="Tutor Profile"
            icon={<BookOpen className="w-5 h-5" />}
            className="animate-in slide-up"
          >
            <div className="space-y-4 sm:space-y-6">
              {/* Read-only view when not editing */}
              {!isEditing && profileData?.tutorProfile && (
                <div className="space-y-4 sm:space-y-5 text-sm">
                  <div>
                    <p className="text-sl-text-muted mb-2">Bio</p>
                    <p className="text-sl-text-primary whitespace-pre-wrap min-h-[60px]">
                      {profileData.tutorProfile.bio || (
                        <span className="text-sl-text-muted italic">No bio yet. Add one to help students get to know you!</span>
                      )}
                    </p>
                  </div>
                  <div>
                    <p className="text-sl-text-muted mb-2">Subjects & Expertise</p>
                    {profileData.tutorProfile.subjects.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {profileData.tutorProfile.subjects.map((subject: string) => {
                          const tutorProfile = profileData.tutorProfile!
                          const subjectExpertise = tutorProfile.expertiseLevels?.[subject] || tutorProfile.expertise
                          const colors = expertiseColors[subjectExpertise] || expertiseColors.intermediate
                          return (
                            <span
                              key={subject}
                              className={cn(
                                'inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-xl border',
                                colors.bg,
                                colors.text,
                                colors.border
                              )}
                            >
                              {colors.icon}
                              <span className="capitalize">{colors.label}</span>
                              <span className="text-[11px] opacity-70">{subject}</span>
                            </span>
                          )
                        })}
                      </div>
                    ) : (
                      <p className="text-sl-text-muted italic">No subjects added yet. Click Edit to add subjects you can teach.</p>
                    )}
                  </div>
                </div>
              )}

              {/* Edit form when editing */}
              {isEditing && (
                <div className="space-y-4 sm:space-y-5">
                  {/* Bio Section */}
                  <div>
                    <Label htmlFor="bio" className="flex items-center gap-2">
                      <MessageSquare className="w-4 h-4" />
                      Bio
                    </Label>
                    <div className="relative mt-1">
                      <Textarea
                        id="bio"
                        placeholder="Tell students about yourself, your teaching style, and experience..."
                        {...register('bio')}
                        rows={4}
                        disabled={saving}
                        className={cn('min-h-[44px]', saving && 'opacity-50', errors.bio && 'border-sl-error focus:border-sl-error focus:ring-sl-error/20')}
                        maxLength={MAX_BIO_LENGTH}
                      />
                      <div className={cn('absolute bottom-2 right-2 flex items-center gap-1 text-xs font-medium', bioColorClass)}>
                        <span aria-hidden="true">{bioLength}</span>
                        <span className="text-sl-text-muted">/</span>
                        <span>{MAX_BIO_LENGTH}</span>
                      </div>
                    </div>
                    <div className="mt-1.5 h-1.5 bg-sl-border rounded-full overflow-hidden">
                      <div
                        className="h-full transition-all duration-300"
                        style={{
                          width: `${Math.min(bioLength / MAX_BIO_LENGTH, 1) * 100}%`,
                          backgroundColor: bioLength >= MAX_BIO_LENGTH ? 'var(--sl-error)' : bioLength >= 400 ? 'var(--sl-warning)' : 'var(--sl-accent-primary)',
                        }}
                      />
                    </div>
                    {errors.bio && (
                      <p className="mt-1.5 text-sm text-sl-error flex items-center gap-1" role="alert">
                        <AlertCircle className="w-3.5 h-3.5" />
                        {errors.bio.message}
                      </p>
                    )}
                  </div>

                  {/* Subjects Section */}
                  <div>
                    <Label className="flex items-center gap-2">
                      <BookOpen className="w-4 h-4" />
                      Subjects
                    </Label>
                    <p className="mt-1 text-xs text-sl-text-muted">
                      {watchedSubjects.length}/{MAX_SUBJECTS} subjects &nbsp;|&nbsp;
                      <span className="font-medium text-sl-text-primary">
                        {watchedSubjects.length >= MAX_SUBJECTS ? 'Maximum reached' : `${MAX_SUBJECTS - watchedSubjects.length} more`}
                      </span>
                    </p>

                    {/* Subject chips with per-subject expertise - stacked card layout for mobile */}
                    <div className="mt-2 flex flex-col gap-2">
                      {watchedSubjects.map((subject, index) => (
                        <div key={subject.id} className="w-full">
                          <div
                            className={cn(
                              'rounded-xl bg-sl-bg-input border-2 transition-all duration-200 p-3',
                              !subject.name.trim() ? 'border-sl-error' : 'border-sl-border'
                            )}
                          >
                            {/* Top row: Subject name input + Remove button */}
                            <div className="flex items-center gap-2 mb-3">
                              <Input
                                value={subject.name}
                                onChange={(e) => handleSubjectChange(index, e.target.value)}
                                placeholder={index === 0 ? 'e.g., Calculus I' : ''}
                                className="bg-transparent border-0 focus:ring-0 focus:border-0 py-1 px-0 text-sm flex-1 min-w-0"
                                disabled={saving}
                                aria-label={`Subject ${index + 1}`}
                              />
                              <button
                                type="button"
                                onClick={() => handleRemoveSubject(index)}
                                disabled={saving}
                                className="text-sl-text-muted hover:text-sl-error transition-colors p-1.5 rounded-lg hover:bg-sl-error/10 flex-shrink-0"
                                aria-label={`Remove ${subject.name || 'subject'}`}
                              >
                                <X className="w-4 h-4" />
                              </button>
                            </div>
                            {/* Bottom row: Full-width 3-column segmented control */}
                            <SegmentedControl
                              items={expertiseItems}
                              value={subject.expertise}
                              onValueChange={(value: string) => handleSubjectExpertiseChange(index, value)}
                              variant="grid"
                              disabled={saving}
                              className="w-full"
                            />
                          </div>
                        </div>
                      ))}
                      {watchedSubjects.length < MAX_SUBJECTS && (
                        <button
                          type="button"
                          onClick={() => {
                            setShowSubjectSearch(true)
                            setSubjectSearch('')
                            setSubjectComboboxHighlighted(0)
                            setTimeout(() => subjectComboboxInputRef.current?.focus(), 0)
                          }}
                          disabled={saving}
                          className="w-full flex items-center justify-center gap-1.5 px-3 py-3 text-sm font-medium rounded-xl bg-sl-accent-primary/10 text-sl-accent-primary border-2 border-sl-accent-primary/30 hover:bg-sl-accent-primary/20 transition-all duration-200 min-h-[48px]"
                        >
                          <Plus className="w-4 h-4" />
                          Add Subject
                        </button>
                      )}
                    </div>

                    {/* Subject Search Combobox (custom Popover + Input) */}
                    {showSubjectSearch && (
                      <div className="mt-2 relative z-10">
                        <div className="relative">
                          <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-sl-text-muted" aria-hidden="true" />
                            <input
                              ref={subjectComboboxInputRef}
                              type="text"
                              value={subjectSearch}
                              onChange={(e) => {
                                setSubjectSearch(e.target.value)
                                setSubjectComboboxHighlighted(0)
                              }}
                              onKeyDown={(e) => {
                                const items = subjectSearchResults
                                const hasCustom = subjectSearch.trim() && !items.some((s) => s.toLowerCase() === subjectSearch.trim().toLowerCase())
                                const maxIndex = items.length + (hasCustom ? 1 : 0) - 1
                                if (e.key === 'ArrowDown') {
                                  e.preventDefault()
                                  setSubjectComboboxHighlighted((prev) => Math.min(prev + 1, maxIndex))
                                } else if (e.key === 'ArrowUp') {
                                  e.preventDefault()
                                  setSubjectComboboxHighlighted((prev) => Math.max(prev - 1, 0))
                                } else if (e.key === 'Enter') {
                                  e.preventDefault()
                                  if (hasCustom && subjectComboboxHighlighted === 0) {
                                    handleAddSubject(`__custom__:${subjectSearch.trim()}`)
                                  } else if (!hasCustom && subjectComboboxHighlighted < items.length) {
                                    handleAddSubject(items[subjectComboboxHighlighted])
                                  } else if (hasCustom && subjectComboboxHighlighted > 0) {
                                    handleAddSubject(items[subjectComboboxHighlighted - 1])
                                  }
                                } else if (e.key === 'Escape') {
                                  setShowSubjectSearch(false)
                                  setSubjectSearch('')
                                  setSubjectComboboxHighlighted(0)
                                }
                              }}
                              placeholder="Search subjects..."
                              className="w-full pl-10 pr-10 py-2.5 text-sm bg-sl-bg-input border-sl-border rounded-xl focus:outline-none focus:ring-2 focus:ring-sl-accent-primary focus:border-transparent"
                              disabled={saving}
                              autoFocus
                            />
                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 text-sl-text-muted" aria-hidden="true" />
                          </div>
                          <div className="mt-1.5 w-[320px] max-h-[300px] overflow-auto rounded-xl bg-sl-bg-card border border-sl-border shadow-xl p-1 animate-in slide-down">
                            {subjectSearchResults.length > 0 || subjectSearch.trim() ? (
                              <>
                                {/* Custom subject option when no exact match */}
                                {subjectSearch.trim() &&
                                  !subjectSearchResults.some((s) => s.toLowerCase() === subjectSearch.trim().toLowerCase()) && (
                                    <button
                                      type="button"
                                      onClick={() => handleAddSubject(`__custom__:${subjectSearch.trim()}`)}
                                      className={cn(
                                        'w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors',
                                        subjectComboboxHighlighted === 0 ? 'bg-sl-accent-primary/10 text-sl-accent-primary' : 'text-sl-accent-primary hover:bg-sl-accent-primary/10'
                                      )}
                                      aria-selected={subjectComboboxHighlighted === 0}
                                    >
                                      <Plus className="w-4 h-4 flex-shrink-0" />
                                      <span className="truncate">Add &ldquo;{subjectSearch.trim().slice(0, 50)}&rdquo;</span>
                                    </button>
                                  )}
                                {subjectSearchResults.map((subject, idx) => {
                                  const isAdded = watchedSubjects.some((s) => s.name.toLowerCase() === subject.toLowerCase())
                                  const highlightIndex = subjectSearch.trim() && !subjectSearchResults.some((s) => s.toLowerCase() === subjectSearch.trim().toLowerCase()) ? idx + 1 : idx
                                  return (
                                    <button
                                      key={subject}
                                      type="button"
                                      onClick={() => handleAddSubject(subject)}
                                      className={cn(
                                        'w-full flex items-center gap-2 px-3 py-2 text-sm rounded-lg transition-colors',
                                        highlightIndex === subjectComboboxHighlighted
                                          ? 'bg-sl-accent-primary/10 text-sl-text-primary'
                                          : 'text-sl-text-secondary hover:bg-sl-bg-secondary hover:text-sl-text-primary'
                                      )}
                                      aria-selected={highlightIndex === subjectComboboxHighlighted}
                                    >
                                      <BookOpen className="w-4 h-4 text-sl-text-muted flex-shrink-0" />
                                      <span className="truncate flex-1">{subject}</span>
                                      {isAdded && (
                                        <CheckCircle className="w-4 h-4 text-sl-accent-primary flex-shrink-0 ml-auto" />
                                      )}
                                    </button>
                                  )
                                })}
                              </>
                            ) : (
                              <div className="py-4 text-center text-sm text-sl-text-muted">
                                No matching subjects found
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    )}

                    {errors.subjects && (
                      <p className="mt-1.5 text-sm text-sl-error flex items-center gap-1" role="alert">
                        <AlertCircle className="w-3.5 h-3.5" />
                        {errors.subjects.message || 'Please check your subjects'}
                      </p>
                    )}
                    <p className="mt-1 text-xs text-sl-text-muted">Search and select subjects you can teach. Maximum {MAX_SUBJECTS} subjects.</p>
                  </div>

                  {/* Overall Expertise Section */}
                  <div>
                    <Label className="flex items-center gap-2">
                      <Target className="w-4 h-4" />
                      Overall Expertise Level
                    </Label>
                    <p className="mt-1 text-xs text-sl-text-muted">
                      This sets the default expertise for new subjects. You can adjust per-subject expertise above.
                    </p>
                    <SegmentedControl
                      items={expertiseItems}
                      value={watchedExpertise}
                      onValueChange={(value: string) => setValue('expertise', value as ExpertiseLevel, { shouldValidate: true })}
                      disabled={saving}
                      className="mt-2"
                      variant="grid"
                      aria-label="Select overall expertise level"
                    />
                    {errors.expertise && (
                      <p className="mt-1.5 text-sm text-sl-error flex items-center gap-1" role="alert">
                        <AlertCircle className="w-3.5 h-3.5" />
                        {errors.expertise.message}
                      </p>
                    )}
                  </div>
                </div>
              )}

            </div>
          </SectionCard>
        )}

        {/* Save/Cancel buttons - shared by all roles, sticky on mobile */}
        {isEditing && (
          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row gap-3 pt-3 sm:pt-4 border-t border-sl-border sticky bottom-0 bg-sl-bg-card/95 backdrop-blur-sm px-4 sm:px-0 pb-4 sm:pb-0 z-10">
              <Button
                type="submit"
                loading={saving || isSubmitting || uploading}
                disabled={saving || uploading || !dirty}
                className="min-h-[48px] w-full sm:w-auto"
              >
                <Save className="w-4 h-4 mr-2" />
                {uploading ? 'Saving & Uploading...' : 'Save Changes'}
              </Button>
              <Button
                type="button"
                variant="secondary"
                onClick={handleCancel}
                disabled={saving || uploading}
                className="min-h-[48px] w-full sm:w-auto"
              >
                Cancel
              </Button>
            </div>

            {/* Unsaved changes indicator */}
            {dirty && !saving && (
              <p className="text-xs text-sl-warning flex items-center justify-center sm:justify-start gap-1">
                <AlertCircle className="w-3.5 h-3.5" />
                You have unsaved changes
              </p>
            )}
          </div>
        )}
      </form>

      {/* Quick Links */}
      <SectionCard
        title="Quick Links"
        icon={<LinkIcon className="w-5 h-5" />}
        className="animate-in slide-up"
      >
        <Link to="/settings" className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-sl-text-secondary hover:text-sl-accent-primary hover:bg-sl-bg-secondary rounded-xl transition-all duration-200 w-full min-h-[44px]">
          <Edit className="w-4 h-4" />
          Account Settings
        </Link>
        <Link to="/my-sessions" className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-sl-text-secondary hover:text-sl-accent-primary hover:bg-sl-bg-secondary rounded-xl transition-all duration-200 w-full min-h-[44px]">
          <Calendar className="w-4 h-4" />
          My Sessions
        </Link>
        {isTutor && (
          <>
            <Link to="/my-availability" className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-sl-text-secondary hover:text-sl-accent-primary hover:bg-sl-bg-secondary rounded-xl transition-all duration-200 w-full min-h-[44px]">
              <Calendar className="w-4 h-4" />
              Manage Availability
            </Link>
            <Link to="/tutor-requests" className="flex items-center gap-3 px-3 py-2.5 text-sm font-medium text-sl-text-secondary hover:text-sl-accent-primary hover:bg-sl-bg-secondary rounded-xl transition-all duration-200 w-full min-h-[44px]">
              <BookOpen className="w-4 h-4" />
              Tutor Requests
            </Link>
          </>
        )}
      </SectionCard>
    </div>
  )
}