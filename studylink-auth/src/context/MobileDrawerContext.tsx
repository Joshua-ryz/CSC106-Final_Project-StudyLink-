import { createContext, useContext, useState, ReactNode } from 'react'

interface MobileDrawerContextType {
  isOpen: boolean
  openDrawer: () => void
  closeDrawer: () => void
}

const MobileDrawerContext = createContext<MobileDrawerContextType | undefined>(undefined)

export function MobileDrawerProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false)

  const openDrawer = () => setIsOpen(true)
  const closeDrawer = () => setIsOpen(false)

  return (
    <MobileDrawerContext.Provider value={{ isOpen, openDrawer, closeDrawer }}>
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