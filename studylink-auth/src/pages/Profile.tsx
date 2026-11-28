/**
 * Profile Page
 * View and edit user profile information
 */

import { useState, useEffect } from 'react'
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
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { cn, getInitials } from '@/utils'
import { useAuth } from '@/hooks/useAuth'
import { useForm, useFieldArray, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useToast } from '@/components/ui/toaster'
import { getProfile, updateProfile, updateTutorProfile, type UserProfile, type UpdateProfileRequest, type UpdateTutorProfileRequest } from '@/services/profileService'
import { ExpertiseSelector } from '@/components/ExpertiseSelector'

// Color coding for expertise levels
const expertiseColors: Record<string, { bg: string; text: string; border: string; icon: string }> = {
  beginner: { bg: 'bg-emerald-500/15', text: 'text-emerald-400', border: 'border-emerald-500/30', icon: '🌱' },
  intermediate: { bg: 'bg-amber-500/15', text: 'text-amber-400', border: 'border-amber-500/30', icon: '⚡' },
  advanced: { bg: 'bg-rose-500/15', text: 'text-rose-400', border: 'border-rose-500/30', icon: '🔥' },
}

const profileSchema = z.object({
  fullName: z.string().min(2, 'Full name must be at least 2 characters').max(100),
  course: z.string().min(2, 'Course must be at least 2 characters').max(100),
  bio: z.string().max(500, 'Bio must be less than 500 characters').optional(),
  subjects: z.string().optional(),
  expertise: z.enum(['beginner', 'intermediate', 'advanced']).optional(),
  expertiseLevels: z.record(z.enum(['beginner', 'intermediate', 'advanced'])).optional(),
})

type ProfileFormData = z.infer<typeof profileSchema>

const expertiseOptions = [
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
]

export function Profile() {
  const { user, updateUser } = useAuth()
  const { toast } = useToast()
  const [isEditing, setIsEditing] = useState(false)
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [profileData, setProfileData] = useState<UserProfile | null>(null)

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
    reset,
  } = useForm<ProfileFormData>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: '',
      course: '',
      bio: '',
      subjects: '',
      expertise: 'intermediate',
      expertiseLevels: { beginner: false, intermediate: false, advanced: false },
    },
  })

  const isTutor = user?.role === 'tutor' || user?.role === 'both'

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
          subjects: profile.tutorProfile?.subjects.join(', ') || '',
          expertise: profile.tutorProfile?.expertise || 'intermediate',
          expertiseLevels: profile.tutorProfile?.expertiseLevels || { beginner: false, intermediate: false, advanced: false },
        })
      } catch (err) {
        console.error('Failed to load profile:', err)
        toast({
          title: 'Error',
          description: 'Failed to load profile. Please refresh the page.',
          variant: 'error',
          onClose: () => {},
        })
      } finally {
        setLoading(false)
      }
    }
    loadProfile()
  }, [reset, toast])

  const onSubmit = async (data: ProfileFormData) => {
    setSaving(true)
    try {
      // Update basic profile
      const profileUpdate: UpdateProfileRequest = {
        fullName: data.fullName,
        course: data.course,
      }
      await updateProfile(profileUpdate)

      // Update local auth state
      updateUser({
        fullName: data.fullName,
        course: data.course,
      })

      // Update tutor profile if applicable
      if (isTutor) {
        const tutorUpdate: UpdateTutorProfileRequest = {
          subjects: (data.subjects || '').split(',').map(s => s.trim()).filter(Boolean),
          expertise: data.expertise as 'beginner' | 'intermediate' | 'advanced',
          expertiseLevels: data.expertiseLevels,
          bio: data.bio,
        }
        await updateTutorProfile(tutorUpdate)
      }

      setIsEditing(false)
      setSaving(false)
      toast({
        title: 'Profile Updated',
        description: 'Your profile has been saved successfully.',
        variant: 'success',
        onClose: () => {},
      })
    } catch (error) {
      setSaving(false)
      toast({
        title: 'Update Failed',
        description: error instanceof Error ? error.message : 'Something went wrong. Please try again.',
        variant: 'error',
        onClose: () => {},
      })
    }
  }

  const handleCancel = () => {
    if (profileData) {
      reset({
        fullName: profileData.fullName || '',
        course: profileData.course || '',
        bio: profileData.tutorProfile?.bio || profileData.bio || '',
        subjects: profileData.tutorProfile?.subjects.join(', ') || '',
        expertise: profileData.tutorProfile?.expertise || 'intermediate',
        expertiseLevels: profileData.tutorProfile?.expertiseLevels || { beginner: false, intermediate: false, advanced: false },
      })
    }
    setIsEditing(false)
    setAvatarPreview(null)
  }

  const handleAvatarChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (file) {
      const reader = new FileReader()
      reader.onload = (e) => {
        setAvatarPreview(e.target?.result as string)
      }
      reader.readAsDataURL(file)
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
      <Card>
        <CardContent className="p-4 sm:p-6">
          <div className="flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
            {/* Avatar */}
            <div className="relative flex-shrink-0">
              <div className={cn(
                'w-20 h-20 sm:w-24 sm:h-24 rounded-2xl flex items-center justify-center text-2xl sm:text-3xl font-bold',
                avatarPreview
                  ? 'bg-cover bg-center'
                  : 'bg-sl-accent-primary/20 text-sl-accent-primary'
              )}>
                {avatarPreview ? (
                  <img
                    src={avatarPreview}
                    alt={user?.fullName || 'Avatar'}
                    className="w-full h-full rounded-2xl object-cover"
                  />
                ) : (
                  initials
                )}
              </div>
              {isEditing && (
                <label className="absolute bottom-0 right-0 w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-sl-accent-primary flex items-center justify-center cursor-pointer hover:bg-sl-accent-primary/90 transition-colors">
                  <Camera className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarChange}
                    className="sr-only"
                  />
                </label>
              )}
            </div>

            {/* Basic Info */}
            <div className="flex-1 text-center sm:text-left min-w-0">
              <div className="flex items-center justify-center sm:justify-start gap-2 sm:gap-3 mb-2 sm:mb-3 flex-wrap">
                <h2 className="text-xl sm:text-2xl font-bold text-sl-text-primary truncate">{user?.fullName}</h2>
                {isEditing && (
                  <Button variant="ghost" size="sm" onClick={handleCancel} className="min-h-[44px]">
                    <X className="w-4 h-4 mr-1" />
                    Cancel
                  </Button>
                )}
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

            {isEditing && !avatarPreview && (
              <Button variant="secondary" onClick={() => document.getElementById('avatar-input')?.click()} className="min-h-[44px]">
                <Camera className="w-4 h-4 mr-2" />
                Change Photo
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Editable Profile Form */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between p-3 sm:p-4 sm:pb-0">
          <CardTitle className="flex items-center gap-2">
            <User className="w-5 h-5" />
            Profile Information
          </CardTitle>
          {isEditing ? (
            <Button type="submit" form="profile-form" loading={saving || isSubmitting} disabled={saving} className="min-h-[44px]">
              <Save className="w-4 h-4 mr-2" />
              Save Changes
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setIsEditing(true)} className="min-h-[44px]">
              <Edit className="w-4 h-4 mr-1" />
              Edit Profile
            </Button>
          )}
        </CardHeader>
        <CardContent className="p-3 sm:p-4 pt-0">
          <form id="profile-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4 sm:space-y-6" noValidate>
            {/* Basic Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 sm:gap-6">
              <div>
                <Label htmlFor="fullName">Full Name</Label>
                <Input
                  id="fullName"
                  {...register('fullName')}
                  disabled={!isEditing || saving}
                  className={cn(!isEditing ? 'bg-sl-bg-secondary' : '', 'min-h-[44px]')}
                />
                {errors.fullName && <p className="mt-1 text-sm text-sl-error">{errors.fullName.message}</p>}
              </div>

              <div>
                <Label htmlFor="email">Email Address</Label>
                <Input
                  id="email"
                  type="email"
                  value={user?.email}
                  disabled
                  className="bg-sl-bg-secondary cursor-not-allowed min-h-[44px]"
                />
                <p className="mt-1 text-xs text-sl-text-muted">Email cannot be changed</p>
              </div>

              <div>
                <Label htmlFor="course">Course / Program</Label>
                <Input
                  id="course"
                  {...register('course')}
                  disabled={!isEditing || saving}
                  className={cn(!isEditing ? 'bg-sl-bg-secondary' : '', 'min-h-[44px]')}
                />
                {errors.course && <p className="mt-1 text-sm text-sl-error">{errors.course.message}</p>}
              </div>

              <div>
                <Label htmlFor="role">Role</Label>
                <Input
                  id="role"
                  value={
                    user?.role === 'seeker' ? 'I need tutoring' :
                    user?.role === 'tutor' ? 'I want to be a tutor' : 'Both'
                  }
                  disabled
                  className="bg-sl-bg-secondary cursor-not-allowed min-h-[44px]"
                />
                <p className="mt-1 text-xs text-sl-text-muted">Change role in Settings</p>
              </div>
            </div>

            {/* Tutor-specific fields */}
            {isTutor && (
              <div className="border-t border-sl-border pt-4 sm:pt-6">
                <h3 className="text-base sm:text-lg font-semibold text-sl-text-primary mb-3 sm:mb-4 flex items-center gap-2">
                  <BookOpen className="w-5 h-5" />
                  Tutor Profile
                </h3>

                <div className="space-y-3 sm:space-y-4">
                  <div>
                    <Label htmlFor="bio">Bio</Label>
                    <Textarea
                      id="bio"
                      placeholder="Tell students about yourself, your teaching style, and experience..."
                      {...register('bio')}
                      rows={4}
                      disabled={!isEditing || saving}
                      className={cn(!isEditing ? 'bg-sl-bg-secondary' : '', 'min-h-[44px]')}
                    />
                    <p className="mt-1 text-xs text-sl-text-muted">Max 500 characters</p>
                    {errors.bio && <p className="mt-1 text-sm text-sl-error">{errors.bio.message}</p>}
                  </div>

                  <div>
                    <Label htmlFor="subjects">Subjects (comma-separated)</Label>
                    <Input
                      id="subjects"
                      placeholder="e.g., Calculus I, Physics, Chemistry"
                      {...register('subjects')}
                      disabled={!isEditing || saving}
                      className={cn(!isEditing ? 'bg-sl-bg-secondary' : '', 'min-h-[44px]')}
                    />
                    <p className="mt-1 text-xs text-sl-text-muted">Separate subjects with commas</p>
                  </div>

                  <div>
                    <Label htmlFor="expertiseLevels">Expertise Levels per Subject</Label>
                    <p className="mt-1 text-xs text-sl-text-muted mb-2">Select expertise levels for each subject you teach</p>
                    <ExpertiseSelector
                      value={watch('expertiseLevels') || { beginner: false, intermediate: false, advanced: false }}
                      onChange={(expertise) => setValue('expertiseLevels', expertise)}
                      disabled={!isEditing || saving}
                      ariaLabel="Select expertise levels per subject"
                    />
                    {errors.expertiseLevels && <p className="mt-1 text-sm text-sl-error">{errors.expertiseLevels.message}</p>}
                  </div>
                </div>
              </div>
            )}

            {/* Read-only view for tutor fields when not editing */}
            {isTutor && !isEditing && profileData?.tutorProfile && (
              <div className="border-t border-sl-border pt-4 sm:pt-6 space-y-3 sm:space-y-4">
                <h3 className="text-base sm:text-lg font-semibold text-sl-text-primary mb-3 sm:mb-4 flex items-center gap-2">
                  <BookOpen className="w-5 h-5" />
                  Tutor Profile
                </h3>
                <div className="space-y-3 sm:space-y-4 text-sm">
                  <div>
                    <p className="text-sl-text-muted">Bio</p>
                    <p className="text-sl-text-primary">{profileData.tutorProfile.bio || 'Not set'}</p>
                  </div>
                  <div>
                    <p className="text-sl-text-muted">Subjects</p>
                    <p className="text-sl-text-primary">{profileData.tutorProfile.subjects.join(', ') || 'Not set'}</p>
                  </div>
                  <div>
                    <p className="text-sl-text-muted">Expertise Levels</p>
                    <div className="flex flex-wrap gap-2 mt-1">
                      {profileData.tutorProfile.subjects.map((subject) => {
                        const subjectExpertise = profileData.tutorProfile.expertiseLevels?.[subject] || profileData.tutorProfile.expertise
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
                    </div>
                  </div>
                </div>
              </div>
            )}

            {isEditing && (
              <div className="flex flex-col sm:flex-row gap-3 pt-3 sm:pt-4 border-t border-sl-border">
                <Button type="submit" loading={saving || isSubmitting} disabled={saving} className="min-h-[44px] w-full sm:w-auto">
                  <Save className="w-4 h-4 mr-2" />
                  Save Changes
                </Button>
                <Button type="button" variant="secondary" onClick={handleCancel} disabled={saving} className="min-h-[44px] w-full sm:w-auto">
                  Cancel
                </Button>
              </div>
            )}
          </form>
        </CardContent>
      </Card>

      {/* Quick Links */}
      <Card>
        <CardHeader className="p-3 sm:p-4 sm:pb-0">
          <CardTitle className="flex items-center gap-2">
            <LinkIcon className="w-5 h-5" />
            Quick Links
          </CardTitle>
        </CardHeader>
        <CardContent className="p-3 sm:p-4 pt-0 space-y-2">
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
        </CardContent>
      </Card>
    </div>
  )
}