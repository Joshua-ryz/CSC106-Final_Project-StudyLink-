import { createContext, useContext, useState, useEffect, ReactNode } from 'react'

// Width constants (matching Sidebar: w-64 expanded, w-16 collapsed)
const SIDEBAR_WIDTH_EXPANDED = 256 // w-64 = 16rem = 256px
const SIDEBAR_WIDTH_COLLAPSED = 64 // w-16 = 4rem = 64px
const MOBILE_BREAKPOINT = 1024 // lg: breakpoint

interface SidebarContextValue {
  collapsed: boolean
  setCollapsed: (collapsed: boolean) => void
  toggleCollapsed: () => void
  isMobile: boolean
}

const SidebarContext = createContext<SidebarContextValue | null>(null)

export function SidebarProvider({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false)
  const [isMobile, setIsMobile] = useState(false)

  // Track mobile viewport
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < MOBILE_BREAKPOINT)
    checkMobile()
    window.addEventListener('resize', checkMobile)
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  // Reset collapsed state when switching to mobile
  useEffect(() => {
    if (isMobile) {
      setCollapsed(false)
    }
  }, [isMobile])

  const toggleCollapsed = () => {
    if (!isMobile) {
      setCollapsed((prev) => !prev)
    }
  }

  return (
    <SidebarContext.Provider
      value={{
        collapsed,
        setCollapsed,
        toggleCollapsed,
        isMobile,
      }}
    >
      {children}
    </SidebarContext.Provider>
  )
}

export function useSidebar() {
  const context = useContext(SidebarContext)
  if (!context) {
    throw new Error('useSidebar must be used within a SidebarProvider')
  }
  return context
}

// Export width constants for components that need them
export { SIDEBAR_WIDTH_EXPANDED, SIDEBAR_WIDTH_COLLAPSED, MOBILE_BREAKPOINT }