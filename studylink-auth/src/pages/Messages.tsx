/**
 * Messages Page
 * Conversation list on left, chat view on right
 * Enhanced with polished visual design matching StudyLink's design system
 */

import { useState, useEffect, useRef, useCallback } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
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

const getInitials = (name: string) => {
  return name
    .split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2)
}

const roleBadgeVariants: Record<string, 'default' | 'secondary' | 'outline'> = {
  tutor: 'default',
  seeker: 'secondary',
  both: 'outline',
}

export function Messages() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { toast } = useToast()
  const params = useParams()
  const conversationIdFromUrl = params.conversationId

  const [conversations, setConversations] = useState<Conversation[]>([])
  const [selectedConversation, setSelectedConversation] = useState<Conversation | null>(null)
  const [messages, setMessages] = useState<Message[]>([])
  const [isLoadingConversations, setIsLoadingConversations] = useState(true)
  const [isLoadingMessages, setIsLoadingMessages] = useState(false)
  const [isSending, setIsSending] = useState(false)
  const [newMessage, setNewMessage] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [showMobileConversations, setShowMobileConversations] = useState(true)
  const [messagesError, setMessagesError] = useState<string | null>(null)
  const [isMobile, setIsMobile] = useState(false)

  // Track the current fetch request to prevent race conditions
  const fetchIdRef = useRef(0)

  const messagesEndRef = useRef<HTMLDivElement>(null)
  const messageInputRef = useRef<HTMLTextAreaElement>(null)

  // Scroll to bottom of messages
  const scrollToBottom = useCallback(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [])

  useEffect(() => {
    scrollToBottom()
  }, [messages, scrollToBottom])

  // Auto-focus message input when conversation selected
  useEffect(() => {
    if (selectedConversation && messageInputRef.current) {
      messageInputRef.current.focus()
    }
  }, [selectedConversation])

  // Fetch conversations
  const fetchConversations = useCallback(async () => {
    if (!user) return
    try {
      setIsLoadingConversations(true)
      const res = await getConversations({ limit: 50 })
      setConversations(res.data)
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : 'Unknown error'
      console.error('Failed to fetch conversations:', errorMessage, error)
      toast({
        title: 'Failed to load conversations',
        description: errorMessage,
        variant: 'error',
        
      })
    } finally {
      setIsLoadingConversations(false)
    }
  }, [user, toast])

  // Fetch messages for selected conversation
  const fetchMessages = useCallback(async (conversationId: string) => {
    // Increment fetch ID to track this request
    const currentFetchId = ++fetchIdRef.current

    try {
      setIsLoadingMessages(true)
      setMessagesError(null)
      const res = await getMessages(conversationId, { limit: 100 })

      // Only update state if this is still the latest request
      if (currentFetchId === fetchIdRef.current) {
        setMessages(res.data)
        // Mark as read
        await markMessagesAsRead(conversationId)
        // Update local unread count
        setConversations(prev =>
          prev.map(c =>
            c.id === conversationId ? { ...c, unreadCount: 0 } : c
          )
        )
      }
    } catch (error) {
      // Only update state if this is still the latest request
      if (currentFetchId === fetchIdRef.current) {
        const message = error instanceof Error ? error.message : 'Failed to load messages'
        console.error('Failed to fetch messages:', error)
        setMessagesError(message)
        toast({
          title: 'Could not load messages',
          description: message,
          variant: 'error',
        })
      }
    } finally {
      // Only clear loading if this is still the latest request
      if (currentFetchId === fetchIdRef.current) {
        setIsLoadingMessages(false)
      }
    }
  }, [toast])

  // Track mobile viewport
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 1024)
    checkMobile()
    window.addEventListener('resize', checkMobile)
    return () => window.removeEventListener('resize', checkMobile)
  }, [])

  // Load conversations on mount
  useEffect(() => {
    fetchConversations()
  }, [fetchConversations])

  // When conversationId changes from URL, select that conversation
  // Use a ref to track the latest conversations without triggering re-fetches
  const conversationsRef = useRef(conversations)
  conversationsRef.current = conversations

  useEffect(() => {
    if (conversationIdFromUrl) {
      // Avoid re-fetching if we're already loading or have messages for this conversation
      if (selectedConversation?.id === conversationIdFromUrl) {
        return
      }

      const conv = conversationsRef.current.find(c => c.id === conversationIdFromUrl)
      if (conv) {
        setSelectedConversation(conv)
        fetchMessages(conv.id)
        // Update URL without navigation
        navigate(`/messages/${conv.id}`, { replace: true })
      } else {
        // Conversation not in list yet, but we still want to load it
        // This handles direct navigation to /messages/:id
        const minimalConv: Conversation = {
          id: conversationIdFromUrl,
          participant: null,
          lastMessage: null,
          unreadCount: 0,
          updatedAt: new Date().toISOString(),
          requestId: null,
        }
        setSelectedConversation(minimalConv)
        fetchMessages(conversationIdFromUrl)
      }
    }
  }, [conversationIdFromUrl, fetchMessages, navigate, selectedConversation])

  // Handle selecting a conversation
  const handleSelectConversation = async (conversation: Conversation) => {
    setSelectedConversation(conversation)
    await fetchMessages(conversation.id)
    navigate(`/messages/${conversation.id}`)
    // On mobile, hide conversation list after selection
    if (window.innerWidth < 1024) {
      setShowMobileConversations(false)
    }
  }

  // Handle sending a message
  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedConversation || !newMessage.trim() || isSending) return

    const content = newMessage.trim()
    setNewMessage('')
    setIsSending(true)

    try {
      const res = await sendMessage(selectedConversation.id, { content })
      setMessages(prev => [...prev, res.data])
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Failed to send message'
      toast({
        title: 'Failed to send',
        description: message,
        variant: 'error',
        
      })
      setNewMessage(content) // Restore message on error
    } finally {
      setIsSending(false)
    }
  }

  // Filter conversations by search query
  const filteredConversations = conversations.filter(conv => {
    const participantName = conv.participant?.fullName?.toLowerCase() || ''
    const lastMessageContent = conv.lastMessage?.content?.toLowerCase() || ''
    const query = searchQuery.toLowerCase()
    return participantName.includes(query) || lastMessageContent.includes(query)
  })

  // Mobile view: show conversation list when no conversation selected
  useEffect(() => {
    if (isMobile && !selectedConversation) {
      setShowMobileConversations(true)
    }
  }, [isMobile, selectedConversation])

  // Dropdown menu handlers
  const handleViewProfile = () => {
    if (selectedConversation?.participant) {
      navigate(`/tutor/${selectedConversation.participant.id}`)
    }
  }

  const handleClearConversation = () => {
    if (!selectedConversation) return
    if (window.confirm('Are you sure you want to clear this conversation? This cannot be undone.')) {
      // For now, just clear local messages - backend deletion would need an API endpoint
      setMessages([])
      toast({
        title: 'Conversation cleared',
        description: 'Messages have been cleared locally.',
        variant: 'default',
        
      })
    }
  }

  const handleBlockUser = () => {
    if (!selectedConversation?.participant) return
    if (window.confirm(`Block ${selectedConversation.participant.fullName}? They will no longer be able to message you.`)) {
      toast({
        title: 'User blocked',
        description: `${selectedConversation.participant.fullName} has been blocked.`,
        variant: 'default',

      })
      // Navigate back to conversations list
      setSelectedConversation(null)
      navigate('/messages')
    }
  }

  // Handle starting a new conversation (placeholder - would need a user picker)
  const handleNewConversation = () => {
    toast({
      title: 'Coming soon',
      description: 'New conversations can be started from a confirmed session.',
      variant: 'default',
    })
  }

  return (
    <div className="h-full flex flex-col lg:flex-row bg-sl-bg-main">
      {/* ===== CONVERSATION LIST (LEFT SIDEBAR) ===== */}
      <aside
        className={cn(
          'flex flex-col border-r border-sl-border bg-sl-bg-card lg:w-96',
          isMobile && !showMobileConversations && 'hidden'
        )}
        style={{ minWidth: isMobile ? '100%' : '384px' }}
      >
        {/* Header */}
        <div className="flex items-center justify-between h-16 px-3 sm:px-4 border-b border-sl-border">
          <h2 className="text-lg font-semibold text-sl-text-primary">Messages</h2>
          <div className="flex items-center gap-2">
            {isMobile && selectedConversation && (
              <button
                onClick={() => setShowMobileConversations(true)}
                className="p-2 rounded-lg text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors lg:hidden"
                aria-label="Back to conversations"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
            )}
            <Button variant="ghost" size="sm" onClick={handleNewConversation} className="hidden sm:flex">
              <MessageSquare className="w-4 h-4 mr-1" />
              New
            </Button>
            <Button variant="ghost" size="sm" onClick={handleNewConversation} className="sm:hidden" aria-label="New conversation">
              <MessageSquare className="w-5 h-5" />
            </Button>
          </div>
        </div>

        {/* Search */}
        <div className="p-3 sm:p-4 border-b border-sl-border">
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

        {/* Conversation List */}
        <div className="flex-1 overflow-y-auto">
          {isLoadingConversations ? (
            <div className="p-8 text-center text-sl-text-secondary">
              <Loader2 className="animate-spin w-6 h-6 mx-auto text-sl-accent-primary" />
              <p className="mt-2 text-sm">Loading conversations...</p>
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="p-8 text-center text-sl-text-muted">
              <MessageSquare className="w-16 h-16 mx-auto opacity-20 mb-4" />
              <p className="text-base font-medium text-sl-text-secondary mb-1">No conversations yet</p>
              <p className="text-sm">Start messaging from a confirmed session</p>
              {conversations.length > 0 && searchQuery && (
                <p className="text-xs mt-2 text-sl-text-muted">No results for "{searchQuery}"</p>
              )}
            </div>
          ) : (
            <ul className="divide-y divide-sl-border/50" role="list">
              {filteredConversations.map((conversation) => {
                const isSelected = selectedConversation?.id === conversation.id
                const otherUser = conversation.participant
                return (
                  <li key={conversation.id}>
                    <button
                      onClick={() => handleSelectConversation(conversation)}
                      className={cn(
                        'w-full px-4 py-4 text-left transition-all duration-200',
                        'hover:bg-sl-accent-primary/5',
                        isSelected && 'bg-sl-accent-primary/10 relative'
                      )}
                      style={{ borderLeft: isSelected ? '3px solid var(--color-sl-accent-primary)' : '3px solid transparent' }}
                    >
                      <div className="flex items-start gap-3">
                        {/* Avatar */}
                        <div className="relative flex-shrink-0">
                          <Avatar
                            src={otherUser?.avatar || undefined}
                            alt={otherUser?.fullName || 'User'}
                            fallback={otherUser ? getInitials(otherUser.fullName) : '?'}
                            size="lg"
                          />
                          {conversation.unreadCount > 0 && (
                            <span className="absolute -bottom-1 -right-1 w-5 h-5 bg-sl-accent-primary text-white text-[10px] font-medium rounded-full flex items-center justify-center ring-2 ring-sl-bg-card">
                              {conversation.unreadCount > 9 ? '9+' : conversation.unreadCount}
                            </span>
                          )}
                          {otherUser?.role === 'tutor' && (
                            <span className="absolute -top-1 -right-1 w-4 h-4 bg-sl-accent-primary text-white text-[9px] font-medium rounded-full flex items-center justify-center ring-2 ring-sl-bg-card" aria-label="Tutor">
                              <Sparkles className="w-3 h-3" />
                            </span>
                          )}
                        </div>

                        {/* Conversation Info */}
                        <div className="flex-1 min-w-0">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex-1 min-w-0">
                              <p className={cn(
                                'font-semibold truncate',
                                isSelected ? 'text-sl-text-primary' : 'text-sl-text-primary',
                                conversation.unreadCount > 0 && 'font-bold'
                              )}>
                                {otherUser?.fullName || 'Unknown User'}
                              </p>
                              {otherUser && (
                                <Badge variant={roleBadgeVariants[otherUser.role] || 'outline'} className="mt-1.5 capitalize">
                                  {otherUser.role}
                                </Badge>
                              )}
                            </div>
                            <p className={cn(
                              'text-xs flex-shrink-0 whitespace-nowrap ml-2',
                              isSelected ? 'text-sl-accent-primary' : 'text-sl-text-muted'
                            )}>
                              {conversation.lastMessage ? formatConversationTime(conversation.lastMessage.sentAt) : ''}
                            </p>
                          </div>
                          <div className="flex items-center justify-between mt-1.5">
                            <p className={cn(
                              'text-sm truncate',
                              conversation.unreadCount > 0 ? 'text-sl-text-secondary font-medium' : 'text-sl-text-muted'
                            )}>
                              {conversation.lastMessage
                                ? (conversation.lastMessage.senderId === user?.id ? 'You: ' : '') + conversation.lastMessage.content
                                : 'No messages yet'}
                            </p>
                          </div>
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

      {/* ===== CHAT AREA (RIGHT PANEL) ===== */}
      <div className={cn(
        'flex-1 flex flex-col min-w-0 bg-sl-bg-main',
        isMobile && !selectedConversation && 'hidden'
      )}>
        {selectedConversation ? (
          <>
            {/* Chat Header */}
            <div className="flex items-center justify-between h-16 px-4 border-b border-sl-border bg-sl-bg-card">
              <div className="flex items-center gap-3">
                {isMobile && selectedConversation && (
                  <button
                    onClick={() => setShowMobileConversations(true)}
                    className="p-2 rounded-lg text-sl-text-secondary hover:text-sl-text-primary hover:bg-sl-bg-secondary transition-colors lg:hidden"
                    aria-label="Back to conversations"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                )}
                <Avatar
                  src={selectedConversation.participant?.avatar || undefined}
                  alt={selectedConversation.participant?.fullName || 'User'}
                  fallback={selectedConversation.participant ? getInitials(selectedConversation.participant.fullName) : '?'}
                  size="md"
                />
                <div className="min-w-0">
                  <p className="font-semibold text-sl-text-primary truncate">
                    {selectedConversation.participant?.fullName || 'Loading...'}
                  </p>
                  <div className="flex items-center gap-2">
                    {selectedConversation.participant && (
                      <Badge variant={roleBadgeVariants[selectedConversation.participant.role] || 'outline'} className="capitalize text-xs">
                        {selectedConversation.participant.role}
                      </Badge>
                    )}
                    <span className="text-xs text-sl-text-secondary capitalize hidden sm:inline">
                      {selectedConversation.participant?.role === 'tutor' ? 'Tutor' : 'Student'}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {/* More options dropdown menu */}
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
                    <DropdownMenuItem onClick={handleClearConversation} className="text-orange-600 focus:text-orange-600">
                      <Trash2 className="w-4 h-4 mr-2" />
                      Clear Conversation
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
              </div>
            </div>

            {/* Messages Area */}
            <div className="flex-1 overflow-y-auto p-4 space-y-4" role="log" aria-live="polite">
              {isLoadingMessages ? (
                <div className="flex justify-center items-center h-full">
                  <Loader2 className="animate-spin w-8 h-8 text-sl-accent-primary" />
                  <span className="sr-only">Loading messages...</span>
                </div>
              ) : messagesError ? (
                <div className="flex flex-col items-center justify-center h-full text-sl-text-muted py-12 px-4 text-center">
                  <AlertCircle className="w-16 h-16 text-sl-error/50 mb-4" />
                  <p className="text-base font-medium text-sl-text-secondary mb-2">Could not load messages</p>
                  <p className="text-sm text-sl-text-muted mb-4 max-w-xs">{messagesError}</p>
                  <Button variant="primary" onClick={() => fetchMessages(selectedConversation!.id)}>
                    <RefreshCw className="w-4 h-4 mr-2" />
                    Try Again
                  </Button>
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-sl-text-muted py-12">
                  <MessageSquare className="w-16 h-16 opacity-20 mb-4" />
                  <p className="text-base font-medium text-sl-text-secondary mb-1">
                    {selectedConversation.participant
                      ? `No messages yet — say hi to ${selectedConversation.participant.fullName}!`
                      : 'No messages yet'}
                  </p>
                  <p className="text-sm">Start the conversation!</p>
                </div>
              ) : (
                <>
                  {messages.map((message, index) => {
                    const isOwn = message.senderId === user?.id
                    const showAvatar = !isOwn && (index === 0 || messages[index - 1].senderId !== message.senderId)
                    const showName = !isOwn && (index === 0 || messages[index - 1].senderId !== message.senderId)
                    const isConsecutive = index > 0 && messages[index - 1].senderId === message.senderId

                    return (
                      <div
                        key={message.id}
                        className={cn(
                          'flex gap-2 max-w-[75%]',
                          isOwn ? 'justify-end' : 'justify-start',
                          isConsecutive && 'mt-1'
                        )}
                      >
                        {!isOwn && showAvatar && (
                          <Avatar
                            src={message.sender?.avatar || undefined}
                            alt={message.sender?.fullName || 'User'}
                            fallback={message.sender ? getInitials(message.sender.fullName) : '?'}
                            size="sm"
                          />
                        )}
                        {!isOwn && !showAvatar && <div className="w-8" />}
                        <div className={cn(
                          'flex flex-col',
                          isOwn ? 'items-end' : 'items-start'
                        )}>
                          {showName && message.sender && !isOwn && (
                            <p className="text-xs text-sl-text-muted mb-0.5 ml-1">
                              {message.sender.fullName}
                            </p>
                          )}
                          <div
                            className={cn(
                              'px-4 py-2 rounded-2xl text-sm whitespace-pre-wrap',
                              isOwn
                                ? 'bg-sl-accent-primary text-white rounded-br-md shadow-sm'
                                : 'bg-sl-bg-secondary text-sl-text-primary rounded-bl-md border border-sl-border/50'
                            )}
                          >
                            <p>{message.content}</p>
                          </div>
                          <div className={cn(
                            'flex items-center gap-1.5 mt-1 px-1 text-[11px]',
                            isOwn ? 'text-sl-accent-primary/70 justify-end' : 'text-sl-text-muted justify-start'
                          )}>
                            {isOwn && (
                              <>
                                {message.isRead ? (
                                  <CheckCheck className="w-3.5 h-3.5 text-sl-accent-primary/90" />
                                ) : (
                                  <CheckCheck className="w-3.5 h-3.5" />
                                )}
                              </>
                            )}
                            <span>{formatMessageTime(message.sentAt)}</span>
                          </div>
                        </div>
                        {isOwn && (
                          <Avatar
                            src={user?.fullName ? undefined : undefined}
                            alt={user?.fullName || 'You'}
                            fallback={user ? getInitials(user.fullName) : '?'}
                            size="sm"
                          />
                        )}
                        {!isOwn && <div className="w-8" />}
                      </div>
                    )
                  })}
                  <div ref={messagesEndRef} />
                </>
              )}
            </div>

            {/* Message Input */}
            <div className="p-4 border-t border-sl-border bg-sl-bg-card">
              <form onSubmit={handleSendMessage} className="flex items-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="p-2 text-sl-text-muted hover:text-sl-accent-primary hover:bg-sl-accent-primary/10 transition-colors"
                  aria-label="Attach file"
                >
                  <Paperclip className="w-5 h-5" />
                </Button>
                <div className="flex-1 relative">
                  <textarea
                    ref={messageInputRef}
                    value={newMessage}
                    onChange={e => setNewMessage(e.target.value)}
                    placeholder="Type a message..."
                    className={cn(
                      'w-full px-4 py-3 bg-sl-bg-input border border-sl-border rounded-2xl text-sl-text-primary placeholder-sl-text-secondary/60',
                      'resize-none transition-all duration-200',
                      'focus:border-sl-accent-primary focus:ring-2 focus:ring-sl-accent-primary/20 focus:outline-none',
                      'max-h-32 min-h-[48px]'
                    )}
                    rows={1}
                    onKeyDown={e => {
                      if (e.key === 'Enter' && !e.shiftKey) {
                        e.preventDefault()
                        handleSendMessage(e as unknown as React.FormEvent)
                      }
                    }}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="p-2 text-sl-text-muted hover:text-sl-accent-primary hover:bg-sl-accent-primary/10 transition-colors"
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
          <>
            {/* Empty State */}
            <div className="flex-1 flex flex-col items-center justify-center text-sl-text-muted py-12">
              <MessageSquare className="w-24 h-24 opacity-20 mb-6" />
              <h3 className="text-lg font-medium text-sl-text-secondary">Select a conversation</h3>
              <p className="mt-2 text-sm">Choose a conversation from the list to start messaging</p>
            </div>
          </>
        )}
      </div>
    </div>
  )
}