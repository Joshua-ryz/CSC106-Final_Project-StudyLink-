/**
 * Profile Page
 * View and edit user profile information
 */

import { useState, useEffect, useRef, useCallback } from 'react'
import { Link } from 'react-router-dom'
import * as SelectPrimitive from '@radix-ui/react-select'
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
} from 'lucide-react'
import { SectionCard } from '@/components/ui/section-card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Avatar } from '@/components/ui/avatar'
import { ToggleGroup as SegmentedControl, type SegmentedControlItem } from '@/components/ui/segmented-control'
import { Select, SelectTrigger, SelectContent, SelectItem, SelectGroup, SelectScrollUpButton, SelectScrollDownButton, SelectLabel } from '@/components/ui/select'
import { cn, getInitials } from '@/utils'
import { useAuth } from '@/hooks/useAuth'
import { useForm, useFieldArray, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useToast } from '@/components/ui/toaster'
import imageCompression from 'browser-image-compression'
import { getProfile, updateProfile, updateTutorProfile, uploadProfilePhoto, removeProfilePhoto, type UserProfile, type UpdateProfileRequest, type UpdateTutorProfileRequest } from '@/services/profileService'
import { getSubjects } from '@/services/tutorService'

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
  bio: z.string().max(MAX_BIO_LENGTH, `Bio must be less than ${MAX_BIO_LENGTH} characters`).optional(),
  subjects: z.array(subjectSchema).optional(),
  expertise: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
})

type ProfileFormData = z.infer<typeof profileSchema>

function generateId(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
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
  const fileInputRef = useRef<HTMLInputElement>(null)
  const subjectSearchRef = useRef<HTMLButtonElement>(null)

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

  const { fields: subjectFields, append, remove } = useFieldArray<ProfileFormData>({
    control,
    name: 'subjects',
  })

  const watchedSubjects = useWatch({ control, name: 'subjects' }) || []
  const watchedBio = useWatch({ control, name: 'bio' }) || ''
  const watchedExpertise = useWatch({ control, name: 'expertise' }) || 'intermediate'

  const isTutor = user?.role === 'tutor' || user?.role === 'both'

  // Track dirty state
  useEffect(() => {
    if (isEditing && profileData) {
      const hasChanges =
        watchedBio !== (profileData.tutorProfile?.bio || profileData.bio || '') ||
        JSON.stringify(watchedSubjects.sort()) !== JSON.stringify((profileData.tutorProfile?.subjects || []).sort()) ||
        watchedExpertise !== (profileData.tutorProfile?.expertise || 'intermediate')
      setDirty(hasChanges)
    }
  }, [watchedBio, watchedSubjects, watchedExpertise, isEditing, profileData])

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

  // Debounced subject search
  const debouncedSearch = useCallback(
    ((query: string) => {
      if (!query.trim()) {
        setSubjectSearchResults(availableSubjects.filter((s: string) => !watchedSubjects.includes(s)))
        return
      }
      const filtered = availableSubjects
        .filter((s: string) => !watchedSubjects.includes(s))
        .filter((s: string) => s.toLowerCase().includes(query.toLowerCase()))
      setSubjectSearchResults(filtered)
    }) as (query: string) => void,
    [availableSubjects, watchedSubjects]
  )

  // Simple debounce implementation

  useEffect(() => {
    debouncedSearch(subjectSearch)
  }, [subjectSearch, debouncedSearch])

  // Load profile data on mount
  useEffect(() => {
    const loadProfile = async () => {
      setLoading(true)
      try {
        const profile = await getProfile()
        setProfileData(profile)
        // Set form values
        reset({
          fullName: profile.fullName || '',
          course: profile.course || '',
          bio: profile.tutorProfile?.bio || profile.bio || '',
          subjects: profile.tutorProfile?.subjects || [],
          expertise: profile.tutorProfile?.expertise || 'intermediate',
        })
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


  const handleAddSubject = (subjectName: string) => {
    if (watchedSubjects.length >= MAX_SUBJECTS) return
    if (watchedSubjects.some((s: any) => s.name === subjectName)) return
    append({ id: generateId(), name: subjectName, expertise: watchedExpertise })
    setSubjectSearch('')
    setShowSubjectSearch(false)
    subjectSearchRef.current?.blur()
  }

  const handleSubjectChange = (index: number, value: string) => {
    const subjects = [...watchedSubjects]
    subjects[index] = { ...subjects[index], name: value }
    setValue('subjects', subjects, { shouldValidate: true })
  }

  const handleRemoveSubject = (index: number) => {
        }
      }
      toast({
        title: 'Update Failed',
        description: errorMessage,
        variant: 'error',
      })
    }
  }
  }


  const handleCancel = () => {
    if (profileData) {
      reset({
        fullName: profileData.fullName || '',
        course: profileData.course || '',
        bio: profileData.tutorProfile?.bio || profileData.bio || '',
        subjects: profileData.tutorProfile?.subjects || [],
        expertise: profileData.tutorProfile?.expertise || 'intermediate',
      })
    }
    setIsEditing(false)
    setAvatarPreview(profileData?.profilePicture || null)
    setAvatarFile(null)
    setUploadProgress(0)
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
  const bioColor = bioLength >= MAX_BIO_LENGTH ? 'text-sl-error' : bioLength >= 400 ? 'text-sl-warning' : 'text-sl-text-muted'

  return (
    <div className="max-w-3xl mx-auto space-y-4 sm:space-y-6 animate-in slide-up">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-sl-text-primary">My Profile</h1>
          <p className="text-sl-text-secondary mt-1">Manage your personal information and preferences</p>
        </div>
      </div>

      {/* Profile Header Card */}
      <SectionCard
        title="Profile Information"
        icon={<User className="w-5 h-5" />}
        className="animate-in slide-up"
      >
        <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
          {/* Avatar */}
          <div className="relative flex-shrink-0">
            <div className="relative">
              <Avatar
                src={avatarSrc}
                alt={user?.fullName || 'Avatar'}
                fallback={initials}
                size="xl"
                className="ring-4 ring-sl-bg-card shadow-[0_0_0_1px_rgba(119,117,245,0.2)] transition-all duration-300"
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
          <div className="flex-1 text-center sm:text-left min-w-0">
            {isEditing ? (
              <div className="space-y-3 w-full sm:w-auto">
                <div className="flex items-center justify-center sm:justify-start gap-2 flex-wrap">
                  <h2 className="text-xl sm:text-2xl font-bold text-sl-text-primary truncate">
                    <Input
                      {...register('fullName')}
                      className="bg-transparent border-0 focus:ring-0 focus:border-0 text-xl sm:text-2xl font-bold text-sl-text-primary truncate min-w-[150px]"
                      disabled={saving}
                    />
                  </h2>
                  <Button variant="ghost" size="sm" onClick={handleCancel} className="min-h-[44px]" disabled={saving}>
                    <X className="w-4 h-4 mr-1" />
                    Cancel
                  </Button>
                </div>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 sm:gap-2">
                  <Input
                    {...register('course')}
                    placeholder="Course / Program"
                    className="bg-sl-bg-input border-sl-border min-w-[150px] max-w-[250px] text-sm"
                    disabled={saving}
                  />
                </div>
              </div>
            ) : (
              <div>
                <div className="flex items-center justify-center sm:justify-start gap-2 sm:gap-3 mb-2 sm:mb-3 flex-wrap">
                  <h2 className="text-xl sm:text-2xl font-bold text-sl-text-primary truncate">{user?.fullName}</h2>
                  <Button variant="ghost" size="sm" onClick={() => setIsEditing(true)} className="min-h-[44px]">
                    <Edit className="w-4 h-4 mr-1" />
                    Edit Profile
                  </Button>
                </div>
                <p className="text-sm sm:text-base text-sl-text-secondary truncate">{user?.email}</p>
                <div className="flex flex-wrap items-center justify-center sm:justify-start gap-1.5 sm:gap-2 mt-2 sm:mt-3">
                  <Badge variant="outline" className="gap-1.5">
                    <GraduationCap className="w-3 h-3" />
                    {user?.course}
                  </Badge>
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
              </div>
            )}
          </div>
        </div>
      </SectionCard>

      {/* Editable Profile Form - Tutor Profile Section */}
      {isTutor && (
        <SectionCard
          title="Tutor Profile"
          icon={<BookOpen className="w-5 h-5" />}
          className="animate-in slide-up"
        >
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 sm:space-y-6" noValidate>
            {/* Read-only view when not editing */}
            {!isEditing && profileData?.tutorProfile && (
              <div className="space-y-4 sm:space-y-5 text-sm">
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sl-text-muted">Bio</p>
                    <Button variant="ghost" size="sm" onClick={() => setIsEditing(true)} className="min-h-[44px]">
                      <Edit className="w-3.5 h-3.5 mr-1" />
                      Edit
                    </Button>
                  </div>
                  <p className="text-sl-text-primary whitespace-pre-wrap min-h-[60px]">
                    {profileData.tutorProfile.bio || (
                      <span className="text-sl-text-muted italic">No bio yet. Add one to help students get to know you!</span>
                    )}
                  </p>
                </div>
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sl-text-muted">Subjects & Expertise</p>
                    <Button variant="ghost" size="sm" onClick={() => setIsEditing(true)} className="min-h-[44px]">
                      <Edit className="w-3.5 h-3.5 mr-1" />
                      Edit
                    </Button>
                  </div>
                  {profileData.tutorProfile.subjects.length > 0 ? (
                    <div className="flex flex-wrap gap-2">
                      {profileData.tutorProfile.subjects.map((subject) => {
                        const tutorProfile = profileData.tutorProfile!
                        const subjectExpertise = tutorProfile.expertiseLevels?.[subject] || tutorProfile.expertise
                        const colors = expertiseColors[subjectExpertise] || expertiseColors.intermediate
                        return (
                          <span
                            key={subject}
                            className={cn(
                              'inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-xl',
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
                    <div className="absolute bottom-2 right-2 flex items-center gap-1 text-xs font-medium" style={{ color: bioColor }}>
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

                  {/* Subject chips with per-subject expertise */}
                  <div className="mt-2 flex flex-wrap gap-2 min-h-[44px] items-start">
                    {(subjectFields as { id: string }[]).map((field, index) => (
                      <div key={field.id} className="flex items-center gap-1.5">
                        <div className={cn(
                          'inline-flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-xl bg-sl-bg-input border-2 transition-all duration-200',
                          errors.subjects?.message && index >= watchedSubjects.filter(s => s.trim()).length ? 'border-sl-error' : 'border-sl-border'
                        )}>
                          {/* Subject name input */}
                          <Input
                            {...register(`subjects.${index}`)}
                            value={watchedSubjects[index] || ''}
                            onChange={(e) => handleSubjectChange(index, e.target.value)}
                            placeholder={index === 0 ? 'e.g., Calculus I' : ''}
                            className="bg-transparent border-0 focus:ring-0 focus:border-0 py-0 px-2 min-w-[120px] max-w-[180px] text-sm"
                            disabled={saving}
                            aria-label={`Subject ${index + 1}`}
                          />
                          {/* Per-subject expertise selector */}
                          <SegmentedControl
                            items={expertiseItems}
                            value={watchedExpertise}
                            onValueChange={() => {
                              // For now, overall expertise applies to all subjects
                              // In future, could store per-subject expertise
                            }}
                            variant="grid"
                            disabled={saving}
                            className="ml-1"
                          />
                          <button
                            type="button"
                            onClick={() => handleRemoveSubject(index)}
                            disabled={saving}
                            className="text-sl-text-muted hover:text-sl-error transition-colors p-1 rounded-lg hover:bg-sl-error/10"
                            aria-label={`Remove ${watchedSubjects[index] || 'subject'}`}
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                    {watchedSubjects.length < MAX_SUBJECTS && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowSubjectSearch(true)
                          setSubjectSearch('')
                          setTimeout(() => subjectSearchRef.current?.focus(), 0)
                        }}
                        disabled={saving}
                        className="flex items-center gap-1.5 px-3 py-2 text-sm font-medium rounded-xl bg-sl-accent-primary/10 text-sl-accent-primary border-2 border-sl-accent-primary/30 hover:bg-sl-accent-primary/20 transition-all duration-200 min-h-[44px]"
                      >
                        <Plus className="w-4 h-4" />
                        Add Subject
                      </button>
                    )}
                  </div>

                  {/* Subject Search Combobox */}
                  {showSubjectSearch && (
                    <div className="mt-2 relative z-10">
                      <Select onOpenChange={(open: boolean) => {
                        if (!open) {
                          setShowSubjectSearch(false)
                          setSubjectSearch('')
                        }
                      }}>
                        <SelectTrigger
                          ref={subjectSearchRef}
                          placeholder="Search subjects..."
                          className="w-full"
                        >
                          <SelectPrimitive.Icon>
                            <Search className="h-4 w-4 text-sl-text-muted" />
                          </SelectPrimitive.Icon>
                        </SelectTrigger>
                        <SelectContent position="popper" sideOffset={4} className="w-[320px] max-h-[300px]">
                          <SelectScrollUpButton />
                          <SelectPrimitive.Viewport className="p-1">
                            <SelectGroup>
                              <SelectLabel>Available Subjects</SelectLabel>
                              {subjectSearchResults.length > 0 ? (
                                subjectSearchResults.map((subject) => (
                                  <SelectItem
                                    key={subject}
                                    value={subject}
                                    onSelect={() => handleAddSubject(subject)}
                                  >
                                    <div className="flex items-center gap-2">
                                      <BookOpen className="w-4 h-4 text-sl-text-muted" />
                                      <span>{subject}</span>
                                      <CheckCircle className="w-4 h-4 text-sl-accent-primary ml-auto" />
                                    </div>
                                  </SelectItem>
                                ))
                              ) : (
                                <SelectItem value="" disabled className="py-4 text-center text-sl-text-muted">
                                  No matching subjects found
                                </SelectItem>
                              )}
                            </SelectGroup>
                          </SelectPrimitive.Viewport>
                          <SelectScrollDownButton />
                        </SelectContent>
                      </Select>
                    </div>
                  )}

                  {errors.subjects && (
                    <p className="mt-1.5 text-sm text-sl-error flex items-center gap-1" role="alert">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {errors.subjects.message}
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
                    onValueChange={(value: string) => setValue('expertise', value as 'beginner' | 'intermediate' | 'advanced', { shouldValidate: true })}
                    disabled={saving}
                    className="mt-2"
                    aria-label="Select overall expertise level"
                  />
                  {errors.expertise && (
                    <p className="mt-1.5 text-sm text-sl-error flex items-center gap-1" role="alert">
                      <AlertCircle className="w-3.5 h-3.5" />
                      {errors.expertise.message}
                    </p>
                  )}
                </div>

                {/* Save/Cancel buttons - Sticky on mobile */}
                <div className="flex flex-col sm:flex-row gap-3 pt-3 sm:pt-4 border-t border-sl-border sticky bottom-0 bg-sl-bg-card/95 backdrop-blur-sm -mx-4 sm:mx-0 px-4 sm:px-0 pb-4 sm:pb-0 z-10">
                  <Button type="submit" loading={saving || isSubmitting || uploading} disabled={saving || uploading || !dirty} className="min-h-[48px] w-full sm:w-auto">
                    <Save className="w-4 h-4 mr-2" />
                    {uploading ? 'Saving & Uploading...' : 'Save Changes'}
                  </Button>
                  <Button type="button" variant="secondary" onClick={handleCancel} disabled={saving || uploading} className="min-h-[48px] w-full sm:w-auto">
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

            {/* Edit button when not editing */}
            {!isEditing && (
              <div className="pt-3 border-t border-sl-border">
                <Button variant="ghost" size="sm" onClick={() => setIsEditing(true)} className="min-h-[44px] w-full sm:w-auto">
                  <Edit className="w-4 h-4 mr-1" />
                  Edit Tutor Profile
                </Button>
              </div>
            )}
          </form>
        </SectionCard>
      )}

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