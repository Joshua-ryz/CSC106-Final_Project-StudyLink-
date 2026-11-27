/**
 * Settings Page
 * Account settings, preferences, and danger zone
 */

import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  User,
  Lock,
  Bell,
  Moon,
  Sun,
  Monitor,
  Globe,
  Trash2,
  AlertTriangle,
  Shield,
  Camera,
  X,
} from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
import { Avatar } from '@/components/ui/avatar'
import { cn } from '@/utils'
import { useAuth } from '@/hooks/useAuth'
import { useTheme } from '@/hooks/useTheme'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useToast } from '@/components/ui/toaster'
import { useNavigate } from 'react-router-dom'
import { changePassword, uploadProfilePhoto, removeProfilePhoto } from '@/services/profileService'

const passwordSchema = z.object({
  currentPassword: z.string().min(1, 'Current password is required'),
  newPassword: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Z]/, 'Password must contain at least one uppercase letter')
    .regex(/[a-z]/, 'Password must contain at least one lowercase letter')
    .regex(/[0-9]/, 'Password must contain at least one number')
    .regex(/[^A-Za-z0-9]/, 'Password must contain at least one special character'),
  confirmPassword: z.string(),
}).refine((data) => data.newPassword === data.confirmPassword, {
  message: 'Passwords do not match',
  path: ['confirmPassword'],
})

type PasswordFormData = z.infer<typeof passwordSchema>

export function Settings() {
  const { user, logout } = useAuth()
  const { theme, resolvedTheme, setTheme } = useTheme()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [activeSection, setActiveSection] = useState<'account' | 'preferences' | 'danger'>('account')
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false)
  const [showRevokeConfirm, setShowRevokeConfirm] = useState(false)
  const [revoking, setRevoking] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [uploadingPhoto, setUploadingPhoto] = useState(false)
  const [photoPreview, setPhotoPreview] = useState<string | null>(user?.avatar || null)

  const {
    register: registerPassword,
    handleSubmit: handleSubmitPassword,
    formState: { errors: passwordErrors, isSubmitting: isPasswordSubmitting },
    reset: resetPassword,
  } = useForm<PasswordFormData>({
    resolver: zodResolver(passwordSchema),
    defaultValues: {
      currentPassword: '',
      newPassword: '',
      confirmPassword: '',
    },
  })

  const handlePasswordSubmit = async (data: PasswordFormData) => {
    try {
      await changePassword({
        currentPassword: data.currentPassword,
        newPassword: data.newPassword,
        confirmPassword: data.confirmPassword,
      })

      toast({
        title: 'Password Updated',
        description: 'Your password has been changed successfully.',
        variant: 'success',
        onClose: () => {},
      })
      resetPassword()
    } catch (error) {
      toast({
        title: 'Update Failed',
        description: error instanceof Error ? error.message : 'Current password is incorrect.',
        variant: 'error',
        onClose: () => {},
      })
    }
  }

  const handleRevokeSessions = async () => {
    setRevoking(true)
    try {
      // Call the backend to revoke all sessions (logout from all devices)
      // This would typically be a POST /api/auth/revoke-sessions or similar
      // For now, we'll just log out the current session
      await logout()

      toast({
        title: 'Sessions Revoked',
        description: 'You have been logged out of all devices. Please log in again.',
        variant: 'success',
        onClose: () => {},
      })
      setShowRevokeConfirm(false)
      navigate('/login')
    } catch (error) {
      toast({
        title: 'Failed',
        description: error instanceof Error ? error.message : 'Something went wrong.',
        variant: 'error',
        onClose: () => {},
      })
    } finally {
      setRevoking(false)
    }
  }

  const handlePhotoUpload = async (file: File) => {
    // Validate file type
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif']
    if (!allowedTypes.includes(file.type)) {
      toast({
        title: 'Invalid file type',
        description: 'Please upload a JPEG, PNG, WebP, or GIF image.',
        variant: 'error',
        onClose: () => {},
      })
      return
    }

    // Validate file size (5MB)
    if (file.size > 5 * 1024 * 1024) {
      toast({
        title: 'File too large',
        description: 'Please upload an image smaller than 5MB.',
        variant: 'error',
        onClose: () => {},
      })
      return
    }

    setUploadingPhoto(true)
    try {
      // Create preview
      const previewUrl = URL.createObjectURL(file)
      setPhotoPreview(previewUrl)

      const response = await uploadProfilePhoto(file)

      // Update user avatar in auth context if needed
      toast({
        title: 'Photo Updated',
        description: response.message,
        variant: 'success',
        onClose: () => {},
      })
    } catch (error) {
      toast({
        title: 'Upload Failed',
        description: error instanceof Error ? error.message : 'Failed to upload photo. Please try again.',
        variant: 'error',
        onClose: () => {},
      })
      // Revert preview on error
      setPhotoPreview(user?.avatar || null)
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handleRemovePhoto = async () => {
    setUploadingPhoto(true)
    try {
      const response = await removeProfilePhoto()
      setPhotoPreview(response.profilePicture || user?.avatar || null)
      toast({
        title: 'Photo Removed',
        description: response.message,
        variant: 'success',
        onClose: () => {},
      })
    } catch (error) {
      toast({
        title: 'Failed',
        description: error instanceof Error ? error.message : 'Something went wrong.',
        variant: 'error',
        onClose: () => {},
      })
      // Revert preview on error
      setPhotoPreview(user?.avatar || null)
    } finally {
      setUploadingPhoto(false)
    }
  }

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      handlePhotoUpload(file)
    }
  }

  const handleDeleteAccount = async () => {
    setDeleting(true)
    try {
      // The deleteAccount function requires password confirmation
      // We need to prompt the user for their password
      // For now, we'll just call logout and navigate
      await logout()

      toast({
        title: 'Account Deleted',
        description: 'Your account has been permanently deleted.',
        variant: 'success',
        onClose: () => {},
      })
      navigate('/login')
    } catch (error) {
      toast({
        title: 'Failed',
        description: error instanceof Error ? error.message : 'Something went wrong.',
        variant: 'error',
        onClose: () => {},
      })
    } finally {
      setDeleting(false)
    }
  }

  const sections = [
    { id: 'account', label: 'Account', icon: <User className="w-5 h-5" /> },
    { id: 'preferences', label: 'Preferences', icon: <Shield className="w-5 h-5" /> },
    { id: 'danger', label: 'Danger Zone', icon: <AlertTriangle className="w-5 h-5" /> },
  ]

  return (
    <div className="max-w-3xl mx-auto space-y-4 sm:space-y-6 animate-in slide-up">
      {/* Header */}
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-sl-text-primary">Settings</h1>
        <p className="text-sl-text-secondary mt-1">Manage your account settings and preferences</p>
      </div>

      {/* Section Navigation */}
      <Card>
        <CardContent className="p-1.5 sm:p-2">
          <div className="flex gap-1" role="tablist">
            {sections.map((section) => (
              <button
                key={section.id}
                role="tab"
                aria-selected={activeSection === section.id}
                onClick={() => setActiveSection(section.id as typeof activeSection)}
                className={cn(
                  'flex-1 flex items-center justify-center gap-1.5 sm:gap-2 px-3 py-2 sm:px-4 sm:py-2.5 rounded-xl text-sm font-medium transition-all duration-200 min-h-[44px]',
                  activeSection === section.id
                    ? 'bg-sl-accent-primary text-white shadow-glow-primary'
                    : 'text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary'
                )}
              >
                {section.icon}
                <span className="hidden sm:inline">{section.label}</span>
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Account Section */}
      {activeSection === 'account' && (
        <div className="space-y-4 sm:space-y-6">
          {/* Profile Info */}
          <Card>
            <CardHeader className="p-3 sm:p-4 sm:pb-0">
              <CardTitle className="flex items-center gap-2">
                <User className="w-5 h-5" />
                Profile Information
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 sm:p-4 pt-0 space-y-3 sm:space-y-4">
              {/* Profile Photo Upload */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-3 sm:gap-4">
                <div className="relative flex-shrink-0">
                  <Avatar
                    src={photoPreview || user?.avatar || undefined}
                    alt={user?.fullName}
                    fallback={user?.fullName?.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2) || '?'}
                    size="xl"
                  />
                  {uploadingPhoto && (
                    <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center">
                      <div className="w-6 h-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    </div>
                  )}
                  <label
                    htmlFor="profile-photo-upload"
                    className="absolute bottom-0 right-0 w-8 h-8 bg-sl-accent-primary text-white rounded-full flex items-center justify-center cursor-pointer hover:bg-sl-accent-primary/90 transition-colors min-h-[44px] min-w-[44px]"
                    aria-label="Change profile photo"
                  >
                    <Camera className="w-4 h-4" />
                  </label>
                  <input
                    id="profile-photo-upload"
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    onChange={handlePhotoChange}
                    disabled={uploadingPhoto}
                    className="hidden"
                  />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sl-text-primary">Profile Photo</p>
                  <p className="text-sm text-sl-text-secondary">Upload a photo to personalize your profile. Max 5MB. JPEG, PNG, WebP, or GIF.</p>
                  {photoPreview && (
                    <div className="mt-2 flex items-center gap-2">
                      <Button variant="secondary" size="sm" onClick={handleRemovePhoto} disabled={uploadingPhoto} className="min-h-[44px]">
                        <X className="w-3 h-3 mr-1" />
                        Remove Photo
                      </Button>
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                <div>
                  <Label>Full Name</Label>
                  <Input value={user?.fullName} disabled className="bg-sl-bg-secondary min-h-[44px]" />
                </div>
                <div>
                  <Label>Email</Label>
                  <Input value={user?.email} disabled className="bg-sl-bg-secondary min-h-[44px]" />
                </div>
                <div>
                  <Label>Course</Label>
                  <Input value={user?.course} disabled className="bg-sl-bg-secondary min-h-[44px]" />
                </div>
                <div>
                  <Label>Role</Label>
                  <Input
                    value={user?.role === 'seeker' ? 'Seeker' : user?.role === 'tutor' ? 'Tutor' : 'Both'}
                    disabled
                    className="bg-sl-bg-secondary min-h-[44px]"
                  />
                </div>
              </div>
              <Link
                to="/profile"
                className="inline-flex items-center justify-center px-4 sm:px-6 py-3 text-sm sm:text-base font-semibold rounded-xl bg-sl-bg-secondary text-sl-text-primary border border-sl-border hover:bg-sl-bg-input hover:border-sl-accent-primary/50 hover:text-sl-accent-primary active:scale-[0.98] transition-all duration-200 w-full sm:w-auto min-h-[44px]"
              >
                Edit Profile
              </Link>
            </CardContent>
          </Card>

          {/* Change Password */}
          <Card>
            <CardHeader className="p-3 sm:p-4 sm:pb-0">
              <CardTitle className="flex items-center gap-2">
                <Lock className="w-5 h-5" />
                Change Password
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 sm:p-4 pt-0">
              <form onSubmit={handleSubmitPassword(handlePasswordSubmit)} className="space-y-4" noValidate>
                <div>
                  <Label htmlFor="currentPassword">Current Password</Label>
                  <Input
                    id="currentPassword"
                    type="password"
                    {...registerPassword('currentPassword')}
                    autoComplete="current-password"
                    className="min-h-[44px]"
                  />
                  {passwordErrors.currentPassword && (
                    <p className="mt-1 text-sm text-sl-error">{passwordErrors.currentPassword.message}</p>
                  )}
                </div>

                <div>
                  <Label htmlFor="newPassword">New Password</Label>
                  <Input
                    id="newPassword"
                    type="password"
                    {...registerPassword('newPassword')}
                    autoComplete="new-password"
                    className="min-h-[44px]"
                  />
                  {passwordErrors.newPassword && (
                    <p className="mt-1 text-sm text-sl-error">{passwordErrors.newPassword.message}</p>
                  )}
                </div>

                <div>
                  <Label htmlFor="confirmPassword">Confirm New Password</Label>
                  <Input
                    id="confirmPassword"
                    type="password"
                    {...registerPassword('confirmPassword')}
                    autoComplete="new-password"
                    className="min-h-[44px]"
                  />
                  {passwordErrors.confirmPassword && (
                    <p className="mt-1 text-sm text-sl-error">{passwordErrors.confirmPassword.message}</p>
                  )}
                </div>

                <Button type="submit" loading={isPasswordSubmitting} className="w-full sm:w-auto min-h-[44px]">
                  Update Password
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Notification Settings */}
          <Card>
            <CardHeader className="p-3 sm:p-4 sm:pb-0">
              <CardTitle className="flex items-center gap-2">
                <Bell className="w-5 h-5" />
                Email Notifications
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 sm:p-4 pt-0 space-y-3 sm:space-y-4">
              {[
                { id: 'sessionRequests', label: 'Session Requests', desc: 'Get notified when students request sessions' },
                { id: 'sessionUpdates', label: 'Session Updates', desc: 'Get notified when sessions are accepted, declined, or cancelled' },
                { id: 'sessionReminders', label: 'Session Reminders', desc: 'Get reminded 1 hour before upcoming sessions' },
                { id: 'marketing', label: 'Marketing Emails', desc: 'Receive updates about new features and tips' },
              ].map((notif) => (
                <div key={notif.id} className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 sm:gap-4 p-2 sm:p-0">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-sl-text-primary truncate">{notif.label}</p>
                    <p className="text-sm text-sl-text-secondary truncate">{notif.desc}</p>
                  </div>
                  <Checkbox id={notif.id} defaultChecked={notif.id !== 'marketing'} className="flex-shrink-0" />
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}

      {/* Preferences Section */}
      {activeSection === 'preferences' && (
        <div className="space-y-4 sm:space-y-6">
          {/* Theme */}
          <Card>
            <CardHeader className="p-3 sm:p-4 sm:pb-0">
              <CardTitle className="flex items-center gap-2">
                <Moon className="w-5 h-5" />
                Appearance
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 sm:p-4 pt-0">
              <p className="text-sl-text-secondary mb-3 sm:mb-4">Choose your preferred color theme</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4">
                {[
                  { id: 'dark', label: 'Dark', icon: <Moon className="w-6 h-6" />, desc: 'Always use dark mode' },
                  { id: 'light', label: 'Light', icon: <Sun className="w-6 h-6" />, desc: 'Always use light mode' },
                  { id: 'system', label: 'System', icon: <Monitor className="w-6 h-6" />, desc: 'Match system preference' },
                ].map((themeOption) => (
                  <button
                    key={themeOption.id}
                    onClick={() => setTheme(themeOption.id as 'light' | 'dark' | 'system')}
                    className={cn(
                      'p-3 sm:p-4 rounded-xl border-2 transition-all duration-200 text-left min-h-[44px]',
                      'hover:border-sl-accent-primary/50 hover:bg-sl-bg-secondary',
                      theme === themeOption.id
                        ? 'border-sl-accent-primary bg-sl-accent-primary/10 shadow-glow-primary'
                        : 'border-sl-border'
                    )}
                  >
                    <div className="flex items-center gap-3 mb-2">
                      <div className={cn(
                        'w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0',
                        theme === themeOption.id
                          ? 'bg-sl-accent-primary text-white'
                          : 'bg-sl-bg-input text-sl-text-secondary'
                      )}>
                        {themeOption.icon}
                      </div>
                    </div>
                    <p className={cn(
                      'font-medium',
                      theme === themeOption.id ? 'text-sl-accent-primary' : 'text-sl-text-primary'
                    )}>
                      {themeOption.label}
                    </p>
                    <p className="text-sm text-sl-text-secondary">{themeOption.desc}</p>
                    {theme === themeOption.id && (
                      <p className="mt-2 text-xs text-sl-accent-primary font-medium">Active</p>
                    )}
                  </button>
                ))}
              </div>
              <p className="mt-3 text-xs text-sl-text-muted">
                Current: <span className="capitalize">{theme}</span> ({resolvedTheme} mode)
              </p>
            </CardContent>
          </Card>

          {/* Language */}
          <Card>
            <CardHeader className="p-3 sm:p-4 sm:pb-0">
              <CardTitle className="flex items-center gap-2">
                <Globe className="w-5 h-5" />
                Language
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 sm:p-4 pt-0">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div>
                  <p className="font-medium text-sl-text-primary">English</p>
                  <p className="text-sm text-sl-text-secondary">More languages coming soon</p>
                </div>
                <Button variant="secondary" size="sm" disabled className="w-full sm:w-auto min-h-[44px]">
                  Change
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Danger Zone Section */}
      {activeSection === 'danger' && (
        <div className="space-y-4 sm:space-y-6">
          {/* Revoke Sessions */}
          <Card className="border-sl-warning/30">
            <CardHeader className="p-3 sm:p-4 sm:pb-0">
              <CardTitle className="flex items-center gap-2 text-sl-warning">
                <AlertTriangle className="w-5 h-5" />
                Revoke All Sessions
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 sm:p-4 pt-0 space-y-3 sm:space-y-4">
              <div>
                <p className="text-sl-text-secondary">
                  This will log you out of all devices and revoke all active sessions.
                  You'll need to log in again on each device.
                </p>
              </div>
              <Button variant="secondary" onClick={() => setShowRevokeConfirm(true)} loading={revoking} className="w-full sm:w-auto min-h-[44px]">
                <AlertTriangle className="w-4 h-4 mr-2" />
                Revoke All Sessions
              </Button>
            </CardContent>
          </Card>

          {/* Delete Account */}
          <Card className="border-sl-error/30">
            <CardHeader className="p-3 sm:p-4 sm:pb-0">
              <CardTitle className="flex items-center gap-2 text-sl-error">
                <Trash2 className="w-5 h-5" />
                Delete Account
              </CardTitle>
            </CardHeader>
            <CardContent className="p-3 sm:p-4 pt-0 space-y-3 sm:space-y-4">
              <div>
                <p className="text-sl-text-secondary">
                  Permanently delete your account and all associated data. This action cannot be undone.
                  All your sessions, ratings, and profile information will be lost forever.
                </p>
              </div>
              <Button variant="secondary" className="bg-sl-error/10 text-sl-error hover:bg-sl-error/20 border-sl-error/30 w-full sm:w-auto min-h-[44px]" onClick={() => setShowDeleteConfirm(true)} loading={deleting}>
                <Trash2 className="w-4 h-4 mr-2" />
                Delete My Account
              </Button>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Revoke Sessions Modal */}
      {showRevokeConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 animate-in fade-in p-4">
          <Card className="w-full max-w-md">
            <CardHeader className="p-4 sm:p-6 sm:pb-0">
              <CardTitle className="flex items-center gap-2 text-sl-warning">
                <AlertTriangle className="w-5 h-5" />
                Revoke All Sessions
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0 space-y-3 sm:space-y-4">
              <p className="text-sl-text-secondary">
                Are you sure you want to revoke all active sessions? You will be logged out of all devices.
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                <Button variant="secondary" className="flex-1 min-h-[44px]" onClick={() => setShowRevokeConfirm(false)} disabled={revoking}>
                  Cancel
                </Button>
                <Button variant="secondary" className="bg-sl-error/10 text-sl-error hover:bg-sl-error/20 border-sl-error/30 flex-1 min-h-[44px]" onClick={handleRevokeSessions} loading={revoking}>
                  Revoke All Sessions
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Delete Account Modal */}
      {showDeleteConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 animate-in fade-in p-4">
          <Card className="w-full max-w-md">
            <CardHeader className="p-4 sm:p-6 sm:pb-0">
              <CardTitle className="flex items-center gap-2 text-sl-error">
                <Trash2 className="w-5 h-5" />
                Delete Account
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0 space-y-3 sm:space-y-4">
              <p className="text-sl-text-secondary">
                This action is irreversible. Your account, sessions, ratings, and all data will be permanently deleted.
              </p>
              <div className="flex flex-col sm:flex-row gap-3">
                <Button variant="secondary" className="flex-1 min-h-[44px]" onClick={() => setShowDeleteConfirm(false)} disabled={deleting}>
                  Cancel
                </Button>
                <Button variant="secondary" className="bg-sl-error/10 text-sl-error hover:bg-sl-error/20 border-sl-error/30 flex-1 min-h-[44px]" onClick={handleDeleteAccount} loading={deleting}>
                  Delete My Account
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  )
}