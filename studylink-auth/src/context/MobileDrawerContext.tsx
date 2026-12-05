import { createContext, useContext, useState, useCallback, useMemo, ReactNode } from 'react'

interface MobileDrawerContextType {
  isOpen: boolean
  openDrawer: () => void
  closeDrawer: () => void
}

const MobileDrawerContext = createContext<MobileDrawerContextType | undefined>(undefined)

export function MobileDrawerProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)

  const openDrawer = useCallback(() => setIsOpen(true), [])
  const closeDrawer = useCallback(() => setIsOpen(false), [])

  const value = useMemo(() => ({ isOpen, openDrawer, closeDrawer }), [isOpen, openDrawer, closeDrawer])

  return (
    <MobileDrawerContext.Provider value={value}>
      {children}
    </MobileDrawerContext.Provider>
  )
}

export function useMobileDrawer() {
  const context = useContext(MobileDrawerContext)
  if (!context) {
    throw new Error('useMobileDrawer must be used within a MobileDrawerProvider')
  }
  return context
}