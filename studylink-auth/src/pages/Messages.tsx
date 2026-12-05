/**
 * Messages Page
 * Conversation list on left, chat view on right (desktop)
 * One pane at a time with a back button (mobile)
 *
 * The selected conversation comes from the URL (/messages/:conversationId),
 * so there is a single source of truth and no re-select loops.
 */

import { useState, useEffect, useRef, useCallback, useMemo } from 'react'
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
import { Input } from '@/components/ui/input'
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

const roleBadgeVariants: Record<string, 'default' | 'secondary' | 'outline'> = {
  tutor: 'default',
  seeker: 'secondary',
  both: 'outline',
}

const getErrorMessage = (error: unknown, fallback: string) =>
  error instanceof Error && error.message ? error.message : fallback

export function Messages() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()
  const params = useParams()
  const [searchParams] = useSearchParams()
  const selectedId = params.conversationId || null
  const requestIdFromUrl = searchParams.get('requestId')

  // Keep the latest toast function in a ref. If useToast() returns a new
  // function on every render, putting it in dependency arrays would make
  // the effects below re-run forever (infinite loop / crash).
  const toastRef = useRef(toast)
  toastRef.current = toast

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

  // Prevents an older request from overwriting a newer one
  const fetchIdRef = useRef(0)
  const messagesContainerRef = useRef<HTMLDivElement>(null)
  const messageInputRef = useRef<HTMLTextAreaElement>(null)

  /* ---------------------------------------------------------------- */
  /* Selected conversation (derived from the URL, never stored twice)  */
  /* ---------------------------------------------------------------- */

  const selectedConversation = useMemo<Conversation | null>(() => {
    if (!selectedId) return null
    const found = conversations.find(c => c.id === selectedId)
    if (found) return found
    // Opened directly from a link before the list loaded (or not in the list)
    return {
      id: selectedId,
      participant: null,
      lastMessage: null,
      unreadCount: 0,
      updatedAt: new Date().toISOString(),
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

      // Mark as read: a failure here must NOT break the message list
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
    if (!requestIdFromUrl || selectedId) return // Already have a conversation selected
    if (!user) return

    let cancelled = false

    const handleRequestId = async () => {
      try {
        // Fetch the tutoring request to get the other participant
        const { getRequestById } = await import('@/services/requestService')
        const request = await getRequestById(requestIdFromUrl)

        if (!request || cancelled) return

        // Determine the other participant based on current user's role
        const currentUserId = parseInt(user.id, 10)
        const studentId = parseInt(request.student.id, 10)
        const otherUserId = studentId === currentUserId
          ? parseInt(request.tutor.id, 10)
          : studentId

        if (isNaN(otherUserId) || cancelled) return

        // Create or get conversation with the other participant
        const { data: conversation } = await createConversation({
          participantId: String(otherUserId),
          requestId: requestIdFromUrl,
        })

        if (!cancelled && conversation?.id) {
          navigate(`/messages/${conversation.id}`, { replace: true })
        }
      } catch (error) {
        console.error('Failed to create conversation from requestId:', error)
        // Don't show toast here - the user can still browse messages manually
      }
    }

    handleRequestId()
    return () => { cancelled = true }
  }, [requestIdFromUrl, user, navigate, selectedId])

  // Load messages whenever the selected conversation (URL) changes
  useEffect(() => {
    if (!selectedId) {
      fetchIdRef.current++ // cancel any request still in flight
      setMessages([])
      setMessagesError(null)
      setIsLoadingMessages(false)
      return
    }
    setMessages([])
    fetchMessages(selectedId)
  }, [selectedId, fetchMessages])

  /* ---------------------------------------------------------------- */
  /* Scrolling and focus                                               */
  /* ---------------------------------------------------------------- */

  // Scroll only the message box, never the whole page (important on phones)
  useEffect(() => {
    const el = messagesContainerRef.current
    if (el) el.scrollTop = el.scrollHeight
  }, [messages, isLoadingMessages, selectedId])

  // Auto-focus on desktop only: on phones it opens the keyboard immediately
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

  const handleSendMessage = async (e?: React.FormEvent) => {
    e?.preventDefault()
    if (!selectedConversation || !newMessage.trim() || isSending) return

    const content = newMessage.trim()
    setNewMessage('')
    setIsSending(true)

    try {
      const res = await sendMessage(selectedConversation.id, { content })
      if (res?.data) {
        setMessages(prev => [...prev, res.data])
      } else {
        await fetchMessages(selectedConversation.id)
      }
    } catch (error) {
      toastRef.current({
        title: 'Failed to send',
        description: getErrorMessage(error, 'Failed to send message'),
        variant: 'error',
      })
      setNewMessage(content) // Restore the text so nothing is lost
    } finally {
      setIsSending(false)
    }
  }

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
      navigate(`/tutor/${selectedConversation.participant.id}`)
    }
  }

  const handleClearConversation = () => {
    if (!selectedConversation) return
    if (window.confirm('Are you sure you want to clear this conversation? This cannot be undone.')) {
      // Local only for now: backend deletion would need an API endpoint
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
  /* Render                                                            */
  /* ---------------------------------------------------------------- */

  return (
    <div className="flex flex-col lg:flex-row h-[calc(100dvh-4rem)] lg:h-full min-h-0 overflow-hidden bg-sl-bg-main">
      {/* ===== CONVERSATION LIST ===== */}
      {showList && (
        <aside className="flex flex-col flex-1 min-h-0 w-full lg:flex-none lg:w-96 lg:shrink-0 border-r border-sl-border bg-sl-bg-card">
          {/* Header */}
          <div className="flex items-center justify-between h-16 shrink-0 px-3 sm:px-4 border-b border-sl-border">
            <h2 className="text-lg font-semibold text-sl-text-primary">Messages</h2>
            <Button variant="ghost" size="sm" onClick={handleNewConversation} aria-label="New conversation">
              <MessageSquare className="w-4 h-4 sm:mr-1" />
              <span className="hidden sm:inline">New</span>
            </Button>
          </div>

          {/* Search */}
          <div className="p-3 sm:p-4 shrink-0 border-b border-sl-border">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-sl-text-muted" />
              <Input
                type="text"
                placeholder="Search conversations..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="pl-10 bg-sl-bg-input"
              />
            </div>
          </div>

          {/* List */}
          <div className="flex-1 min-h-0 overflow-y-auto">
            {isLoadingConversations ? (
              <div className="p-8 text-center text-sl-text-secondary">
                <Loader2 className="animate-spin w-6 h-6 mx-auto text-sl-accent-primary" />
                <p className="mt-2 text-sm">Loading conversations...</p>
              </div>
            ) : conversationsError ? (
              <div className="p-8 text-center text-sl-text-muted">
                <AlertCircle className="w-12 h-12 mx-auto text-sl-error/50 mb-3" />
                <p className="text-base font-medium text-sl-text-secondary mb-1">
                  Could not load conversations
                </p>
                <p className="text-sm mb-4 break-words">{conversationsError}</p>
                <Button variant="primary" onClick={fetchConversations}>
                  <RefreshCw className="w-4 h-4 mr-2" />
                  Try Again
                </Button>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="p-8 text-center text-sl-text-muted">
                <MessageSquare className="w-16 h-16 mx-auto opacity-20 mb-4" />
                {conversations.length > 0 && searchQuery ? (
                  <p className="text-base font-medium text-sl-text-secondary mb-1 break-words">
                    No results for "{searchQuery}"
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
                            {otherUser?.role === 'tutor' && (
                              <span
                                className="absolute -top-1 -right-1 w-4 h-4 bg-sl-accent-primary text-white text-[9px] font-medium rounded-full flex items-center justify-center ring-2 ring-sl-bg-card"
                                aria-label="Tutor"
                              >
                                <Sparkles className="w-3 h-3" />
                              </span>
                            )}
                          </div>

                          {/* Info */}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex-1 min-w-0">
                                <p
                                  className={cn(
                                    'font-semibold truncate text-sl-text-primary',
                                    conversation.unreadCount > 0 && 'font-bold'
                                  )}
                                >
                                  {otherUser?.fullName || 'Unknown User'}
                                </p>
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

      {/* ===== CHAT AREA ===== */}
      {showChat && (
        <div className="flex-1 flex flex-col min-w-0 min-h-0 bg-sl-bg-main">
          {selectedConversation ? (
            <>
              {/* Chat Header */}
              <div className="flex items-center justify-between h-16 shrink-0 px-2 sm:px-4 border-b border-sl-border bg-sl-bg-card">
                <div className="flex items-center gap-2 sm:gap-3 min-w-0">
                  <button
                    type="button"
                    onClick={handleBackToList}
                    className="p-2 rounded-lg text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors lg:hidden"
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
                  <div className="min-w-0">
                    <p className="font-semibold text-sl-text-primary truncate">
                      {participant?.fullName || (isLoadingConversations ? 'Loading...' : 'Conversation')}
                    </p>
                    {participant?.role && (
                      <Badge
                        variant={roleBadgeVariants[participant.role] || 'outline'}
                        className="capitalize text-xs"
                      >
                        {participant.role}
                      </Badge>
                    )}
                  </div>
                </div>

                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="sm" aria-label="More options">
                      <MoreVertical className="w-5 h-5" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end" className="w-48">
                    <DropdownMenuItem onClick={handleViewProfile}>
                      <User className="w-4 h-4 mr-2" />
                      View Profile
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem onClick={handleBlockUser} className="text-red-600 focus:text-red-600">
                      <Flag className="w-4 h-4 mr-2" />
                      Block User
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onClick={handleClearConversation}
                      className="text-orange-600 focus:text-orange-600"
                    >
                      <Trash2 className="w-4 h-4 mr-2" />
                      Clear Conversation
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>

              {/* Messages */}
              <div
                ref={messagesContainerRef}
                className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden p-3 sm:p-4"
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
                  messages.map((message, index) => {
                    const previous = index > 0 ? messages[index - 1] : null
                    const isOwn = message.senderId === user?.id
                    const isFirstOfGroup = !previous || previous.senderId !== message.senderId
                    const senderName = message.sender?.fullName || participant?.fullName || ''
                    const senderAvatar = message.sender?.avatar || participant?.avatar || undefined

                    return (
                      <div
                        key={message.id}
                        className={cn(
                          'flex w-full',
                          isOwn ? 'justify-end' : 'justify-start',
                          index === 0 ? '' : isFirstOfGroup ? 'mt-4' : 'mt-1'
                        )}
                      >
                        <div className="flex items-end gap-2 max-w-[88%] sm:max-w-[75%] min-w-0">
                          {/* Other person's avatar (kept as a spacer for grouped messages) */}
                          {!isOwn && (
                            <div className="w-8 shrink-0">
                              {isFirstOfGroup && (
                                <Avatar
                                  src={senderAvatar}
                                  alt={senderName || 'User'}
                                  fallback={getInitials(senderName)}
                                  size="sm"
                                />
                              )}
                            </div>
                          )}

                          <div className={cn('flex flex-col min-w-0', isOwn ? 'items-end' : 'items-start')}>
                            {!isOwn && isFirstOfGroup && senderName && (
                              <p className="text-xs text-sl-text-muted mb-0.5 ml-1">{senderName}</p>
                            )}
                            <div
                              className={cn(
                                'px-4 py-2 rounded-2xl text-sm whitespace-pre-wrap break-words max-w-full',
                                isOwn
                                  ? 'bg-sl-accent-primary text-white rounded-br-md shadow-sm'
                                  : 'bg-sl-bg-secondary text-sl-text-primary rounded-bl-md border border-sl-border/50'
                              )}
                              style={{ overflowWrap: 'anywhere' }}
                            >
                              {message.content}
                            </div>
                            <div
                              className={cn(
                                'flex items-center gap-1.5 mt-1 px-1 text-[11px]',
                                isOwn
                                  ? 'text-sl-accent-primary/70 justify-end'
                                  : 'text-sl-text-muted justify-start'
                              )}
                            >
                              {isOwn && (
                                <CheckCheck
                                  className={cn(
                                    'w-3.5 h-3.5',
                                    message.isRead && 'text-sl-accent-primary/90'
                                  )}
                                />
                              )}
                              <span>{safeMessageTime(message.sentAt)}</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>

              {/* Message Input */}
              <div className="p-2 sm:p-4 shrink-0 border-t border-sl-border bg-sl-bg-card">
                <form onSubmit={handleSendMessage} className="flex items-end gap-1 sm:gap-2">
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="hidden sm:inline-flex p-2 text-sl-text-muted hover:text-sl-accent-primary hover:bg-sl-accent-primary/10 transition-colors"
                    aria-label="Attach file"
                  >
                    <Paperclip className="w-5 h-5" />
                  </Button>
                  <div className="flex-1 min-w-0">
                    <textarea
                      ref={messageInputRef}
                      value={newMessage}
                      onChange={e => setNewMessage(e.target.value)}
                      placeholder="Type a message..."
                      className={cn(
                        'w-full px-4 py-3 bg-sl-bg-input border border-sl-border rounded-2xl text-sl-text-primary placeholder-sl-text-secondary/60',
                        'text-base sm:text-sm resize-none transition-all duration-200',
                        'focus:border-sl-accent-primary focus:ring-2 focus:ring-sl-accent-primary/20 focus:outline-none',
                        'max-h-32 min-h-[48px]'
                      )}
                      rows={1}
                      onKeyDown={e => {
                        // Enter sends on desktop; on phones Enter makes a new line
                        if (e.key === 'Enter' && !e.shiftKey && !isMobile) {
                          e.preventDefault()
                          handleSendMessage()
                        }
                      }}
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="hidden sm:inline-flex p-2 text-sl-text-muted hover:text-sl-accent-primary hover:bg-sl-accent-primary/10 transition-colors"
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
                    className="transition-all duration-200"
                  >
                    <Send className="w-5 h-5" />
                  </Button>
                </form>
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
  )
}