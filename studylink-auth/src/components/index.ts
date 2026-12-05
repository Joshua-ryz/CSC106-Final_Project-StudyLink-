// UI Components
export { Button, type ButtonProps } from './ui/button'
export { Input } from './ui/input'
export { Label } from './ui/label'
export { Checkbox } from './ui/checkbox'
export { Card, CardHeader, CardFooter, CardTitle, CardDescription, CardContent } from './ui/card'
export { ToastProvider, useToast } from './ui/toaster'
export {
  Select,
  SelectTrigger,
  SelectContent,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectGroup,
} from './ui/select'
export {
  Dialog,
  DialogPortal,
  DialogOverlay,
  DialogClose,
  DialogTrigger,
  DialogContent,
  DialogHeader,
  DialogFooter,
  DialogTitle,
  DialogDescription,
} from './ui/dialog'

export {
  Accordion,
  AccordionItem,
  AccordionTrigger,
  AccordionContent,
  ChevronDown,
} from './ui/accordion'

// Auth Components
export { AuthLayout } from './AuthLayout'
export { AuthTabs } from './AuthTabs'
export { BrandPanel } from './BrandPanel'
export { FormInput } from './FormInput'
export { PasswordInput } from './PasswordInput'
export { InputField } from './InputField'
export { SubjectCard, SubjectGrid, tutorSubjects, studentSubjects } from './SubjectCard'
export { SubjectSelector, predefinedSubjects as subjects } from './SubjectSelector'
export { YearLevelSelect } from './YearLevelSelect'
export { AvailabilityPicker, StudentAvailabilityPicker, TutorAvailabilityPicker } from './AvailabilityPicker'
export { ExpertiseSelector } from './ExpertiseSelector'
export { CollegeSelector } from './CollegeSelector'
export { RoleSelector } from './RoleSelector'
export { PrimaryButton } from './PrimaryButton'
export { ActionArea } from './ActionArea'
export { ErrorBoundary } from './ErrorBoundary'

// Route Guards
export { ProtectedRoute, PublicRoute } from './ProtectedRoute'
export { RoleProtectedRoute } from './RoleProtectedRoute'

// Context
export { MobileDrawerProvider, useMobileDrawer } from '@/context/MobileDrawerContext'

// Types re-export
export type { SubjectCardProps } from './SubjectCard'
export type { YearLevelSelectProps } from './YearLevelSelect'
export type { SubjectSelectorProps } from './SubjectSelector'
export type { ExpertiseSelectorProps } from './ExpertiseSelector'
export type { CollegeSelectorProps, College } from './CollegeSelector'