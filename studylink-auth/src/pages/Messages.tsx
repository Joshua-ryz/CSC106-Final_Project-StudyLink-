/**
 * Messages Page
 * Conversation list on left, chat view on right (desktop)
 * One pane at a time with a back button (mobile)
 *
 * The selected conversation comes from the URL (/messages/:conversationId),
 * so there is a single source of truth and no re-select loops.
 */

import { useState, useEffect, useRef, useCallback, useMemo, forwardRef } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import {
  MessageSquare,
  Send,
  Search,
  ChevronLeft,
  MoreVertical,
  Paperclip,
  Smile,
  CheckCheck,
  Loader2,
  Sparkles,
  User,
  Flag,
  Trash2,
  AlertCircle,
  RefreshCw,
  ChevronDown,
} from 'lucide-react'
import { cn } from '@/utils'
import { useAuth } from '@/hooks/useAuth'
import { useToast } from '@/components/ui/toaster'
import {
  getConversations,
  getMessages,
  sendMessage,
  markMessagesAsRead,
  formatConversationTime,
  formatMessageTime,
  createConversation,
  type Conversation,
  type Message,
} from '@/services/conversationService'
import { Button } from '@/components/ui/button'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

/* ------------------------------------------------------------------ */
/* Safe helpers: these can never throw, even with missing/bad data     */
/* ------------------------------------------------------------------ */

const getInitials = (name?: string | null) => {
  if (!name || typeof name !== 'string') return '?'
  const initials = name
    .trim()
    .split(/\s+/)
    .map(n => n[0] || '')
    .join('')
    .toUpperCase()
    .slice(0, 2)
  return initials || '?'
}

const safeConversationTime = (value?: string | null) => {
  if (!value) return ''
  try {
    return formatConversationTime(value)
  } catch {
    return ''
  }
}

const safeMessageTime = (value?: string | null) => {
  if (!value) return ''
  try {
    return formatMessageTime(value)
  } catch {
    return ''
  }
}

/** Format date in Asia/Manila timezone for date separators */
const formatManilaDate = (dateString: string): string => {
  try {
    const date = new Date(dateString)
    const manilaDate = new Date(date.toLocaleString('en-US', { timeZone: 'Asia/Manila' }))
    const now = new Date()
    const manilaNow = new Date(now.toLocaleString('en-US', { timeZone: 'Asia/Manila' }))
    const today = new Date(manilaNow.getFullYear(), manilaNow.getMonth(), manilaNow.getDate())
    const yesterday = new Date(today)
    yesterday.setDate(yesterday.getDate() - 1)
    const msgDay = new Date(manilaDate.getFullYear(), manilaDate.getMonth(), manilaDate.getDate())

    if (msgDay.getTime() === today.getTime()) return 'Today'
    if (msgDay.getTime() === yesterday.getTime()) return 'Yesterday'
    return manilaDate.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
  } catch {
    return ''
  }
}

const roleBadgeVariants: Record<string, 'default' | 'secondary' | 'outline'> = {
  tutor: 'default',
  seeker: 'secondary',
  both: 'outline',
}

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback

/* ------------------------------------------------------------------ */
/* Auto-growing textarea component                                     */
/* ------------------------------------------------------------------ */

interface MessageTextareaProps {
  value: string
  onChange: (value: string) => void
  onKeyDown?: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void
  disabled?: boolean
  placeholder?: string
  ref?: React.RefObject<HTMLTextAreaElement | null>
}

const MessageTextarea = forwardRef<HTMLTextAreaElement, MessageTextareaProps>(
  ({ value, onChange, onKeyDown, disabled, placeholder = 'Type a message...' }, ref) => {
    const textareaRef = useRef<HTMLTextAreaElement>(null)

    const adjustHeight = useCallback(() => {
      const el = textareaRef.current
      if (!el) return
      el.style.height = 'auto'
      const maxHeight = 128 // 4 lines * 32px
      const newHeight = Math.min(el.scrollHeight, maxHeight)
      el.style.height = `${newHeight}px`
    }, [])

    useEffect(() => {
      adjustHeight()
    }, [value, adjustHeight])

    return (
      <textarea
        ref={ref || textareaRef}
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={onKeyDown}
        disabled={disabled}
        placeholder={placeholder}
        rows={1}
        className={cn(
          'w-full px-4 py-3 bg-sl-bg-input border border-sl-border rounded-2xl text-sl-text-primary placeholder-sl-text-secondary/60',
          'text-sm resize-none transition-all duration-200',
          'focus:border-sl-accent-primary focus:ring-2 focus:ring-sl-accent-primary/20 focus:outline-none',
          'max-h-32 min-h-[48px]',
          disabled && 'opacity-50 cursor-not-allowed'
        )}
        style={{ overflowY: 'hidden' }}
      />
    )
  }
)
MessageTextarea.displayName = 'MessageTextarea'

/* ------------------------------------------------------------------ */
/* Jump to latest button                                               */
/* ------------------------------------------------------------------ */

interface JumpToLatestProps {
  onClick: () => void
  className?: string
}

function JumpToLatest({ onClick, className }: JumpToLatestProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'fixed bottom-20 lg:bottom-8 right-4 z-20 flex items-center gap-1.5 px-3 py-2 rounded-full',
        'bg-sl-accent-primary text-white text-sm font-medium shadow-glow-primary',
        'hover:bg-sl-accent-primary/90 transition-all duration-200',
        'animate-in slide-up',
        className
      )}
      aria-label="Jump to latest message"
    >
      <ChevronDown className="w-4 h-4" />
      <span className="hidden sm:inline">Jump to latest</span>
    </button>
  )
}

/* ------------------------------------------------------------------ */
/* Date separator                                                      */
/* ------------------------------------------------------------------ */

interface DateSeparatorProps {
  date: string
}

function DateSeparator({ date }: DateSeparatorProps) {
  return (
    <div className="flex items-center gap-2 w-full my-4" role="separator" aria-label={date}>
      <div className="flex-1 h-px bg-sl-border" />
      <span className="px-2 text-xs font-medium text-sl-text-muted bg-sl-bg-main whitespace-nowrap">
        {date}
      </span>
      <div className="flex-1 h-px bg-sl-border" />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Message bubble group (consecutive messages from same sender)        */
/* ------------------------------------------------------------------ */

interface MessageGroupProps {
  messages: Message[]
  isOwn: boolean
  participantName: string
  participantAvatar: string | undefined
}

function MessageGroup({ messages, isOwn, participantName, participantAvatar }: MessageGroupProps) {
  return (
    <div className={cn('flex w-full items-end gap-2', isOwn ? 'justify-end' : 'justify-start')}>
      {!isOwn && (
        <div className="w-8 shrink-0">
          <Avatar
            src={participantAvatar}
            alt={participantName || 'User'}
            fallback={getInitials(participantName)}
            size="sm"
          />
        </div>
      )}
      {/* Bubbles wrap at ~70% of the chat area instead of being squeezed narrow */}
      <div className={cn('flex flex-col min-w-0 max-w-[70%]', isOwn ? 'items-end' : 'items-start')}>
        {!isOwn && (
          <p className="text-xs text-sl-text-muted mb-1 ml-1">{participantName}</p>
        )}
        {messages.map((message, msgIndex) => (
          <div key={message.id} className="min-w-0">
            <div
              className={cn(
                'px-4 py-2 rounded-2xl text-[15px] leading-relaxed whitespace-pre-wrap break-words',
                isOwn
                  ? 'bg-sl-accent-primary text-white rounded-br-md shadow-sm'
                  : 'bg-sl-bg-secondary text-sl-text-primary rounded-bl-md border border-sl-border/50',
                msgIndex > 0 && !isOwn
                  ? 'rounded-tl-md'
                  : msgIndex > 0 && isOwn
                  ? 'rounded-tr-md'
                  : ''
              )}
            >
              {message.content}
            </div>
            {msgIndex === messages.length - 1 && (
              <div
                className={cn(
                  'flex items-center gap-1.5 mt-1 px-1 text-xs',
                  isOwn ? 'text-sl-accent-primary/70 justify-end' : 'text-sl-text-muted justify-start'
                )}
              >
                {isOwn && (
                  <CheckCheck
                    className={cn('w-4 h-4', message.isRead && 'text-sl-accent-primary/90')}
                  />
                )}
                <span>{safeMessageTime(message.sentAt)}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Main Messages component                                             */
/* ------------------------------------------------------------------ */

export function Messages() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()
  const params = useParams()
  const [searchParams] = useSearchParams()
  const selectedId = params.conversationId || null
  const requestIdFromUrl = searchParams.get('requestId')

  // Keep the latest toast function in a ref
  const toastRef = useRef(toast)
  useEffect(() => { toastRef.current = toast }, [toast])

  const [conversations, setConversations] = useState<Conversation[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [isLoadingConversations, setIsLoadingConversations] = useState(true)
  const [conversationsError, setConversationsError] = useState<string | null>(null)
  const [isLoadingMessages, setIsLoadingMessages] = useState(false)
  const [messagesError, setMessagesError] = useState<string | null>(null)
  const [isSending, setIsSending] = useState(false)
  const [newMessage, setNewMessage] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [isMobile, setIsMobile] = useState(
    () => typeof window !== 'undefined' && window.innerWidth < 1024
  )
  const [showJumpToLatest, setShowJumpToLatest] = useState(false)
  const [isNearBottom, setIsNearBottom] = useState(true)
  const [pendingMessage, setPendingMessage] = useState<string | null>(null)

  // Prevents an older request from overwriting a newer one
  const fetchIdRef = useRef(0)
  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const messageInputRef = useRef<HTMLTextAreaElement>(null)
  const isSendingRef = useRef(false)

  /* ---------------------------------------------------------------- */
  /* Selected conversation (derived from the URL, never stored twice)  */
  /* ---------------------------------------------------------------- */

  const selectedConversation = useMemo<Conversation | null>(() => {
    if (!selectedId) return null
    const found = conversations.find(c => c.id === selectedId)
    if (found) return found
    const fallbackUpdatedAt = new Date().toISOString()
    return {
      id: selectedId,
      participant: null,
      lastMessage: null,
      unreadCount: 0,
      updatedAt: fallbackUpdatedAt,
      requestId: null,
    }
  }, [selectedId, conversations])

  // On phones, show exactly one pane: the chat if one is open, else the list
  const showList = !isMobile || !selectedConversation
  const showChat = !isMobile || !!selectedConversation

  /* ---------------------------------------------------------------- */
  /* Viewport tracking                                                 */
  /* ---------------------------------------------------------------- */

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 1024)
    checkMobile()
    window.addEventListener('resize', checkMobile)
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  // On-screen keyboard inset (phones): the layout viewport does not shrink when
  // the keyboard opens, so track the visual viewport and expose the keyboard
  // height. The shell subtracts it (padding-bottom) so the message input row
  // always stays visible above the keyboard instead of hidden behind it.
  const [keyboardInset, setKeyboardInset] = useState(0)
  useEffect(() => {
    const vv = window.visualViewport
    if (!vv) return
    const update = () => {
      const shrink = window.innerHeight - vv.height
      // Only treat a large shrink as a keyboard (ignore browser-bar changes)
      setKeyboardInset(shrink > 150 ? Math.round(shrink) : 0)
    }
    update()
    vv.addEventListener('resize', update)
    vv.addEventListener('scroll', update)
    return () => {
      vv.removeEventListener('resize', update)
      vv.removeEventListener('scroll', update)
    }
  }, [])

  // When the keyboard shrinks the panel, keep the newest message in view
  // (only if the user was already at the bottom)
  useEffect(() => {
    const el = messagesContainerRef.current
    if (keyboardInset > 0 && isNearBottom && el) {
      requestAnimationFrame(() => {
        el.scrollTop = el.scrollHeight
      })
    }
  }, [keyboardInset, isNearBottom])

  /* ---------------------------------------------------------------- */
  /* Data loading                                                      */
  /* ---------------------------------------------------------------- */

  const fetchConversations = useCallback(async () => {
    try {
      setIsLoadingConversations(true)
      setConversationsError(null)
      const res = await getConversations({ limit: 50 })
      setConversations(Array.isArray(res?.data) ? res.data : [])
    } catch (error) {
      const message = getErrorMessage(error, 'Failed to load conversations')
      console.error('Failed to fetch conversations:', error)
      setConversationsError(message)
    } finally {
      setIsLoadingConversations(false)
    }
  }, [])

  const fetchMessages = useCallback(async (conversationId: string) => {
    const currentFetchId = ++fetchIdRef.current

    try {
      setIsLoadingMessages(true)
      setMessagesError(null)
      const res = await getMessages(conversationId, { limit: 100 })
      if (currentFetchId !== fetchIdRef.current) return

      setMessages(Array.isArray(res?.data) ? res.data : [])
      setIsLoadingMessages(false)

      // Mark as read
      try {
        await markMessagesAsRead(conversationId)
        setConversations(prev =>
          prev.map(c => (c.id === conversationId ? { ...c, unreadCount: 0 } : c))
        )
      } catch (readError) {
        console.warn('Could not mark messages as read:', readError)
      }
    } catch (error) {
      if (currentFetchId !== fetchIdRef.current) return
      const message = getErrorMessage(error, 'Failed to load messages')
      console.error('Failed to fetch messages:', error)
      setMessagesError(message)
      setIsLoadingMessages(false)
    }
  }, [])

  // Load the conversation list once
  useEffect(() => {
    fetchConversations()
  }, [fetchConversations])

  // Handle requestId from URL - find/create conversation with the other participant
  useEffect(() => {
    if (!requestIdFromUrl || selectedId) return
    if (!user) return

    let cancelled = false

    const handleRequestId = async () => {
      try {
        const { getRequestById } = await import('@/services/requestService')
        const request = await getRequestById(requestIdFromUrl)

        if (!request || cancelled) return

        const currentUserId = parseInt(user.id, 10)
        const studentId = parseInt(request.student.id, 10)
        const otherUserId = studentId === currentUserId
          ? parseInt(request.tutor.id, 10)
          : studentId

        if (isNaN(otherUserId) || cancelled) return

        const { data: conversation } = await createConversation({
          participantId: String(otherUserId),
          requestId: requestIdFromUrl,
        })

        if (!cancelled && conversation?.id) {
          navigate(`/messages/${conversation.id}`, { replace: true })
        }
      } catch (error) {
        console.error('Failed to create conversation from requestId:', error)
      }
    }

    handleRequestId()
    return () => { cancelled = true }
  }, [requestIdFromUrl, user, navigate, selectedId])

  // Load messages whenever the selected conversation (URL) changes
  useEffect(() => {
    if (!selectedId) {
      fetchIdRef.current++
      setMessages([])
      setMessagesError(null)
      setIsLoadingMessages(false)
      return
    }
    setMessages([])
    setShowJumpToLatest(false)
    setIsNearBottom(true)
    fetchMessages(selectedId)
  }, [selectedId, fetchMessages])

  /* ---------------------------------------------------------------- */
  /* Scroll handling - smart auto-scroll                               */
  /* ---------------------------------------------------------------- */

  const scrollToBottom = useCallback(() => {
    const el = messagesContainerRef.current
    if (el) {
      el.scrollTop = el.scrollHeight
      setIsNearBottom(true)
      setShowJumpToLatest(false)
    }
  }, [])

  const handleScroll = useCallback(() => {
    const el = messagesContainerRef.current
    if (!el) return
    const { scrollTop, scrollHeight, clientHeight } = el
    const distanceFromBottom = scrollHeight - scrollTop - clientHeight
    const nearBottom = distanceFromBottom < 100
    setIsNearBottom(nearBottom)
    if (!nearBottom && messages.length > 0) {
      setShowJumpToLatest(true)
    }
  }, [messages.length])

  // Auto-scroll only when near bottom or new conversation selected
  useEffect(() => {
    if (isNearBottom || isLoadingMessages) {
      const el = messagesContainerRef.current
      if (el) {
        // Small delay to ensure DOM is updated
        requestAnimationFrame(() => {
          el.scrollTop = el.scrollHeight
        })
      }
    }
  }, [messages, isLoadingMessages, selectedId, isNearBottom])

  // Auto-focus on desktop only
  useEffect(() => {
    if (!isMobile && selectedId && messageInputRef.current) {
      messageInputRef.current.focus()
    }
  }, [isMobile, selectedId])

  /* ---------------------------------------------------------------- */
  /* Handlers                                                          */
  /* ---------------------------------------------------------------- */

  const handleSelectConversation = (conversation: Conversation) => {
    navigate(`/messages/${conversation.id}`)
  }

  const handleBackToList = () => {
    navigate('/messages')
  }

  const handleSendMessage = useCallback(async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!selectedConversation || !newMessage.trim() || isSendingRef.current) return

    const content = newMessage.trim()
    setNewMessage('')
    isSendingRef.current = true
    setIsSending(true)
    setPendingMessage(content)

    try {
      const res = await sendMessage(selectedConversation.id, { content })
      setPendingMessage(null)
      if (res?.data) {
        setMessages(prev => [...prev, res.data])
      } else {
        await fetchMessages(selectedConversation.id)
      }
    } catch (error) {
      setPendingMessage(null)
      toastRef.current({
        title: 'Failed to send',
        description: getErrorMessage(error, 'Failed to send message'),
        variant: 'error',
      })
      setNewMessage(content) // Restore the text so nothing is lost
    } finally {
      isSendingRef.current = false
      setIsSending(false)
    }
  }, [selectedConversation, fetchMessages, newMessage])

  const handleRetrySend = useCallback(() => {
    if (pendingMessage) {
      const content = pendingMessage
      setNewMessage(content)
      setPendingMessage(null)
      handleSendMessage()
    }
  }, [handleSendMessage])

  const filteredConversations = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return conversations
    return conversations.filter(conv => {
      const participantName = conv.participant?.fullName?.toLowerCase() || ''
      const lastMessageContent = conv.lastMessage?.content?.toLowerCase() || ''
      return participantName.includes(query) || lastMessageContent.includes(query)
    })
  }, [conversations, searchQuery])

  const handleViewProfile = () => {
    if (selectedConversation?.participant) {
      const participant = selectedConversation.participant
      // If participant is a tutor (or both), use tutorProfileId for the tutor profile page
      if ((participant.role === 'tutor' || participant.role === 'both') && participant.tutorProfileId) {
        navigate(`/tutor/${participant.tutorProfileId}`)
      }
      // For seekers (tutees) without tutor profile, we don't navigate (View Profile is hidden)
    }
  }

  const handleClearConversation = () => {
    if (!selectedConversation) return
    if (window.confirm('Are you sure you want to clear this conversation? This cannot be undone.')) {
      setMessages([])
      toastRef.current({
        title: 'Conversation cleared',
        description: 'Messages have been cleared locally.',
        variant: 'default',
      })
    }
  }

  const handleBlockUser = () => {
    if (!selectedConversation?.participant) return
    const name = selectedConversation.participant.fullName || 'this user'
    if (window.confirm(`Block ${name}? They will no longer be able to message you.`)) {
      toastRef.current({
        title: 'User blocked',
        description: `${name} has been blocked.`,
        variant: 'default',
      })
      navigate('/messages')
    }
  }

  const handleNewConversation = () => {
    toastRef.current({
      title: 'Coming soon',
      description: 'New conversations can be started from a confirmed session.',
      variant: 'default',
    })
  }

  const participant = selectedConversation?.participant ?? null

  /* ---------------------------------------------------------------- */
  /* Group consecutive messages by sender                              */
  /* ---------------------------------------------------------------- */

  const groupedMessages = useMemo(() => {
    const groups: Array<{
      messages: Message[]
      isOwn: boolean
      senderName: string
      senderAvatar: string | undefined
    }> = []

    messages.forEach((message, index) => {
      const isOwn = message.senderId === user?.id
      const senderName = message.sender?.fullName || participant?.fullName || 'Unknown'
      const senderAvatar = (message.sender?.avatar ?? participant?.avatar ?? undefined) as string | undefined

      if (index === 0 || groups[groups.length - 1].isOwn !== isOwn) {
        groups.push({
          messages: [message],
          isOwn,
          senderName,
          senderAvatar,
        })
      } else {
        groups[groups.length - 1].messages.push(message)
      }
    })

    return groups
  }, [messages, user?.id, participant])

  /* ---------------------------------------------------------------- */
  /* Render                                                            */
  /* ---------------------------------------------------------------- */

  // This page fills the viewport below the sticky topbar. The reserved height
  // (--messages-reserve) covers the topbar (h-16 = 64px), the DashboardLayout
  // <main> padding for each breakpoint, and the safe-area insets. On phones an
  // open keyboard is subtracted as padding-bottom so the input row stays above it.
  return (
    <div
      className={cn(
        'flex flex-col min-h-0 overflow-hidden',
        '[--messages-reserve:5.75rem] sm:[--messages-reserve:9rem] lg:[--messages-reserve:9.5rem] xl:[--messages-reserve:10rem]',
        'h-[calc(100dvh-var(--messages-reserve)-env(safe-area-inset-top,0px)-env(safe-area-inset-bottom,0px))]'
      )}
      style={isMobile && keyboardInset > 0 ? { paddingBottom: `${keyboardInset}px` } : undefined}
    >
      {/* Bordered panel: list + chat side by side on desktop, one pane at a time on phones */}
      <div className="m-3 flex-1 flex flex-col lg:flex-row min-h-0 bg-sl-bg-card border border-sl-border rounded-2xl overflow-hidden">
        {/* ===== CONVERSATION LIST (left pane on desktop, full on mobile when no chat) ===== */}
        {showList && (
          <aside className="flex flex-col flex-1 min-h-0 w-full lg:flex-none lg:w-[340px] lg:shrink-0 lg:border-r lg:border-sl-border overflow-hidden">
            {/* Header */}
            <div className="flex items-center justify-between h-16 shrink-0 px-3 sm:px-4 border-b border-sl-border">
              <h2 className="text-lg font-semibold text-sl-text-primary">Messages</h2>
              <Button variant="ghost" size="sm" onClick={handleNewConversation} aria-label="New conversation">
                <MessageSquare className="w-4 h-4 sm:mr-1" />
                <span className="hidden sm:inline">New</span>
              </Button>
            </div>

            {/* Search - single bordered box, equal padding, fits inside the panel */}
            <div className="p-3 sm:p-4 shrink-0 border-b border-sl-border">
              <div className="flex items-center gap-3 h-12 px-3 sm:px-4 rounded-xl border border-sl-border bg-sl-bg-input focus-within:ring-2 focus-within:ring-sl-accent-primary/50 focus-within:border-sl-accent-primary transition-all duration-200">
                <Search className="shrink-0 w-4 h-4 text-sl-text-muted" aria-hidden="true" />
                <input
                  type="text"
                  placeholder="Search conversations..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  className="flex-1 min-w-0 bg-transparent border-0 p-0 text-sm text-sl-text-primary placeholder:text-sl-text-secondary/60 focus:outline-none"
                />
              </div>
            </div>

            {/* List */}
            <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain custom-scrollbar">
              {isLoadingConversations ? (
                <div className="flex-1 flex flex-col items-center justify-center text-sl-text-secondary">
                  <Loader2 className="animate-spin w-6 h-6 mx-auto text-sl-accent-primary" />
                  <p className="mt-2 text-sm">Loading conversations...</p>
                </div>
              ) : conversationsError ? (
                <div className="flex-1 flex flex-col items-center justify-center text-sl-text-muted p-4">
                  <AlertCircle className="w-12 h-12 mx-auto text-sl-error/50 mb-3" />
                  <p className="text-base font-medium text-sl-text-secondary mb-1">
                    Could not load conversations
                  </p>
                  <p className="text-sm mb-4 break-words text-center">{conversationsError}</p>
                  <Button variant="primary" onClick={fetchConversations}>
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Try Again
                  </Button>
                </div>
              ) : filteredConversations.length === 0 ? (
                <div className="flex-1 flex flex-col items-center justify-center text-sl-text-muted p-4">
                  <MessageSquare className="w-16 h-16 mx-auto opacity-20 mb-4" />
                  {conversations.length > 0 && searchQuery ? (
                    <p className="text-base font-medium text-sl-text-secondary mb-1 break-words">
                      No results for &quot;{searchQuery}&quot;
                    </p>
                  ) : (
                    <>
                      <p className="text-base font-medium text-sl-text-secondary mb-1">
                        No messages yet
                      </p>
                      <p className="text-sm">Start messaging from a confirmed session</p>
                    </>
                  )}
                </div>
              ) : (
                <ul className="divide-y divide-sl-border/50" role="list">
                  {filteredConversations.map(conversation => {
                    const isSelected = selectedId === conversation.id
                    const otherUser = conversation.participant
                    const lastMessage = conversation.lastMessage
                    return (
                      <li key={conversation.id}>
                        <button
                          type="button"
                          onClick={() => handleSelectConversation(conversation)}
                          className={cn(
                            'w-full px-4 py-4 text-left transition-all duration-200',
                            'hover:bg-sl-accent-primary/5',
                            isSelected && 'bg-sl-accent-primary/10 relative'
                          )}
                          style={{
                            borderLeft: isSelected
                              ? '3px solid var(--color-sl-accent-primary)'
                              : '3px solid transparent',
                          }}
                        >
                          <div className="flex items-start gap-3">
                            {/* Avatar */}
                            <div className="relative flex-shrink-0">
                              <Avatar
                                src={otherUser?.avatar || undefined}
                                alt={otherUser?.fullName || 'User'}
                                fallback={getInitials(otherUser?.fullName)}
                                size="lg"
                              />
                              {conversation.unreadCount > 0 && (
                                <span className="absolute -bottom-1 -right-1 w-5 h-5 bg-sl-accent-primary text-white text-[10px] font-medium rounded-full flex items-center justify-center ring-2 ring-sl-bg-card">
                                  {conversation.unreadCount > 9 ? '9+' : conversation.unreadCount}
                                </span>
                              )}
                            </div>

                            {/* Info */}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <div className="flex-1 min-w-0">
                                  {/* Tutor marker sits beside the name so it never covers the avatar */}
                                  <div className="flex items-center gap-1.5 min-w-0">
                                    <p
                                      className={cn(
                                        'font-semibold truncate text-sl-text-primary',
                                        conversation.unreadCount > 0 && 'font-bold'
                                      )}
                                    >
                                      {otherUser?.fullName || 'Unknown User'}
                                    </p>
                                    {otherUser?.role === 'tutor' && (
                                      <Sparkles className="w-3.5 h-3.5 shrink-0 text-sl-accent-primary" aria-hidden="true" />
                                    )}
                                  </div>
                                  {otherUser?.role && (
                                    <Badge
                                      variant={roleBadgeVariants[otherUser.role] || 'outline'}
                                      className="mt-1.5 capitalize"
                                    >
                                      {otherUser.role}
                                    </Badge>
                                  )}
                                </div>
                                <p
                                  className={cn(
                                    'text-xs flex-shrink-0 whitespace-nowrap ml-2',
                                    isSelected ? 'text-sl-accent-primary' : 'text-sl-text-muted'
                                  )}
                                >
                                  {lastMessage ? safeConversationTime(lastMessage.sentAt) : ''}
                                </p>
                              </div>
                              <p
                                className={cn(
                                  'text-sm truncate mt-1.5',
                                  conversation.unreadCount > 0
                                    ? 'text-sl-text-secondary font-medium'
                                    : 'text-sl-text-muted'
                                )}
                              >
                                {lastMessage
                                  ? (lastMessage.senderId === user?.id ? 'You: ' : '') +
                                    (lastMessage.content || '')
                                  : 'No messages yet'}
                              </p>
                            </div>
                          </div>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </aside>
        )}

        {/* ===== CHAT AREA (right pane on desktop, full on mobile when chat open) ===== */}
        {showChat && (
          <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-sl-bg-main overflow-hidden">
            {selectedConversation ? (
              <>
                {/* Chat Header - avatar, name and role on one row, menu on the right */}
                <div className="flex items-center justify-between gap-2 h-16 shrink-0 px-2 sm:px-4 border-b border-sl-border bg-sl-bg-card">
                  <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={handleBackToList}
                      className="p-2 shrink-0 rounded-lg text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors lg:hidden"
                      aria-label="Back to conversations"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <Avatar
                      src={participant?.avatar || undefined}
                      alt={participant?.fullName || 'User'}
                      fallback={getInitials(participant?.fullName)}
                      size="md"
                    />
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="font-semibold text-sl-text-primary truncate">
                        {participant?.fullName || (isLoadingConversations ? 'Loading...' : 'Conversation')}
                      </p>
                      {participant?.role && (
                        <Badge
                          variant={roleBadgeVariants[participant.role] || 'outline'}
                          className="capitalize text-xs shrink-0"
                        >
                          {participant.role}
                        </Badge>
                      )}
                    </div>
                  </div>

                  <div className="shrink-0">
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="sm" aria-label="More options">
                        <MoreVertical className="w-5 h-5" />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="w-48">
                      {participant && ((participant.role === 'tutor' || participant.role === 'both') && participant.tutorProfileId) && (
                        <>
                          <DropdownMenuItem onClick={handleViewProfile}>
                            <User className="w-4 h-4 mr-2" />
                            View Profile
                          </DropdownMenuItem>
                          <DropdownMenuSeparator />
                        </>
                      )}
                      <DropdownMenuItem onClick={handleBlockUser} className="text-sl-error focus:text-sl-error">
                        <Flag className="w-4 h-4 mr-2" />
                        Block User
                      </DropdownMenuItem>
                      <DropdownMenuItem
                        onClick={handleClearConversation}
                        className="text-sl-warning focus:text-sl-warning"
                      >
                        <Trash2 className="w-4 h-4 mr-2" />
                        Clear Conversation
                      </DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                  </div>
                </div>

                {/* Messages */}
                <div
                  ref={messagesContainerRef}
                  onScroll={handleScroll}
                  className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 sm:p-4 custom-scrollbar"
                  role="log"
                  aria-live="polite"
                >
                  {isLoadingMessages ? (
                    <div className="flex justify-center items-center h-full">
                      <Loader2 className="animate-spin w-8 h-8 text-sl-accent-primary" />
                      <span className="sr-only">Loading messages...</span>
                    </div>
                  ) : messagesError ? (
                    <div className="flex flex-col items-center justify-center h-full text-sl-text-muted py-12 px-4 text-center">
                      <AlertCircle className="w-16 h-16 text-sl-error/50 mb-4" />
                      <p className="text-base font-medium text-sl-text-secondary mb-2">
                        Could not load messages
                      </p>
                      <p className="text-sm text-sl-text-muted mb-4 max-w-xs break-words">
                        {messagesError}
                      </p>
                      <Button variant="primary" onClick={() => fetchMessages(selectedConversation.id)}>
                        <RefreshCw className="w-4 h-4 mr-2" />
                        Try Again
                      </Button>
                    </div>
                  ) : messages.length === 0 ? (
                    <div className="flex flex-col items-center justify-center h-full text-sl-text-muted py-12 px-4 text-center">
                      <MessageSquare className="w-16 h-16 opacity-20 mb-4" />
                      <p className="text-base font-medium text-sl-text-secondary mb-1">
                        {participant?.fullName
                          ? `No messages yet. Say hi to ${participant.fullName}!`
                          : 'No messages yet'}
                      </p>
                      <p className="text-sm">Start the conversation!</p>
                    </div>
                  ) : (
                    <>
                      {groupedMessages.map((group, groupIndex) => {
                        const firstMsg = group.messages[0]
                        const previousGroup = groupIndex > 0 ? groupedMessages[groupIndex - 1] : null
                        const showDateSeparator = !previousGroup ||
                          formatManilaDate(firstMsg.sentAt) !== formatManilaDate(previousGroup.messages[previousGroup.messages.length - 1].sentAt)

                        return (
                          <div key={groupIndex}>
                            {showDateSeparator && <DateSeparator date={formatManilaDate(firstMsg.sentAt)} />}
                            <MessageGroup
                              messages={group.messages}
                              isOwn={group.isOwn}
                              participantName={group.senderName}
                              participantAvatar={group.senderAvatar}
                            />
                          </div>
                        )
                      })}

                      {/* Bottom anchor for scroll */}
                      <div ref={el => { if (el) el.scrollIntoView({ behavior: 'instant' }) }} />
                    </>
                  )}

                  {/* Jump to latest button */}
                  {showJumpToLatest && (
                    <JumpToLatest onClick={scrollToBottom} />
                  )}
                </div>

                {/* Message Input */}
                <div className="p-2 sm:p-4 shrink-0 border-t border-sl-border bg-sl-bg-card pb-safe">
                  <form onSubmit={handleSendMessage} className="flex items-end gap-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="inline-flex shrink-0 p-2 text-sl-text-muted hover:text-sl-accent-primary hover:bg-sl-accent-primary/10 transition-colors min-h-[44px] min-w-[44px]"
                      aria-label="Attach file"
                    >
                      <Paperclip className="w-5 h-5" />
                    </Button>
                    <div className="flex-1 min-w-0">
                      <MessageTextarea
                        ref={messageInputRef}
                        value={newMessage}
                        onChange={setNewMessage}
                        onKeyDown={e => {
                          if (e.key === 'Enter' && !e.shiftKey && !isMobile) {
                            e.preventDefault()
                            handleSendMessage()
                          }
                        }}
                        disabled={isSending}
                        placeholder="Type a message..."
                      />
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="inline-flex shrink-0 p-2 text-sl-text-muted hover:text-sl-accent-primary hover:bg-sl-accent-primary/10 transition-colors min-h-[44px] min-w-[44px]"
                      aria-label="Add emoji"
                    >
                      <Smile className="w-5 h-5" />
                    </Button>
                    <Button
                      type="submit"
                      variant="primary"
                      size="sm"
                      loading={isSending}
                      disabled={!newMessage.trim() || isSending}
                      aria-label="Send message"
                      className="h-12 w-12 shrink-0 p-0 transition-all duration-200"
                    >
                      <Send className="w-5 h-5" />
                    </Button>
                  </form>
                  {pendingMessage && (
                    <div className="mt-2 flex items-center gap-2 text-sm text-sl-error">
                      <AlertCircle className="w-4 h-4" />
                      <span>Failed to send. Tap to retry.</span>
                      <Button variant="ghost" size="sm" onClick={handleRetrySend} className="h-8 px-3">
                        Retry
                      </Button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-sl-text-muted py-12">
                <MessageSquare className="w-24 h-24 opacity-20 mb-6" />
                <h3 className="text-lg font-medium text-sl-text-secondary">Select a conversation</h3>
                <p className="mt-2 text-sm">Choose a conversation from the list to start messaging</p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}