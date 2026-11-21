/**
 * Messages Page
 * Conversation list on left, chat view on right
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
        onClose: () => {},
      })
    } finally {
      setIsLoadingConversations(false)
    }
  }, [user, toast])

  // Fetch messages for selected conversation
  const fetchMessages = useCallback(async (conversationId: string) => {
    try {
      setIsLoadingMessages(true)
      const res = await getMessages(conversationId, { limit: 100 })
      setMessages(res.data)
      // Mark as read
      await markMessagesAsRead(conversationId)
      // Update local unread count
      setConversations(prev =>
        prev.map(c =>
          c.id === conversationId ? { ...c, unreadCount: 0 } : c
        )
      )
    } catch (error) {
      console.error('Failed to fetch messages:', error)
    } finally {
      setIsLoadingMessages(false)
    }
  }, [])

  // Load conversations on mount
  useEffect(() => {
    fetchConversations()
  }, [fetchConversations])

  // When conversationId changes from URL, select that conversation
  useEffect(() => {
    if (conversationIdFromUrl) {
      const conv = conversations.find(c => c.id === conversationIdFromUrl)
      if (conv) {
        setSelectedConversation(conv)
        fetchMessages(conv.id)
        // Update URL without navigation
        navigate(`/messages/${conv.id}`, { replace: true })
      } else {
        // Conversation not in list, maybe need to create it
        // For now, just clear selection
        setSelectedConversation(null)
      }
    }
  }, [conversationIdFromUrl, conversations, fetchMessages, navigate])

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
        onClose: () => {},
      })
      setNewMessage(content) // Restore message on error
    } finally {
      setIsSending(false)
    }
  }

  // Handle starting a new conversation (placeholder - would need a user picker)
  const handleNewConversation = () => {
    toast({
      title: 'Coming soon',
      description: 'Start a new conversation from a tutor request or session',
      variant: 'default',
      onClose: () => {},
    })
  }

  // Filter conversations by search query
  const filteredConversations = conversations.filter(conv =>
    conv.participant?.fullName.toLowerCase().includes(searchQuery.toLowerCase()) ||
    conv.lastMessage?.content.toLowerCase().includes(searchQuery.toLowerCase())
  )

  // Get other participant's initials for avatar fallback
  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2)
  }

  // Mobile view: show either conversation list or chat
  const isMobile = window.innerWidth < 1024

  if (isMobile && !selectedConversation) {
    setShowMobileConversations(true)
  }

  return (
    <div className="h-full flex flex-col lg:flex-row bg-sl-bg-main">
            <aside
        className={cn(
          'flex flex-col border-r border-sl-border bg-sl-bg-card lg:w-96',
          isMobile && !showMobileConversations && 'hidden'
        )}
        style={{ minWidth: isMobile ? '100%' : '384px' }}
      >
                <div className="flex items-center justify-between h-16 px-4 border-b border-sl-border">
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

                <div className="p-4 border-b border-sl-border">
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

                <div className="flex-1 overflow-y-auto">
          {isLoadingConversations ? (
            <div className="p-8 text-center text-sl-text-secondary">
              <div className="animate-spin rounded-full h-6 w-6 border-2 border-sl-accent-primary border-t-transparent mx-auto" />
              <p className="mt-2 text-sm">Loading conversations...</p>
            </div>
          ) : filteredConversations.length === 0 ? (
            <div className="p-8 text-center text-sl-text-secondary">
              <MessageSquare className="w-12 h-12 mx-auto opacity-30" />
              <p className="mt-3 text-sm">No conversations yet</p>
              <p className="text-xs mt-1">Start messaging from a confirmed session</p>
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
                        'w-full px-4 py-3 text-left transition-colors',
                        'hover:bg-sl-bg-secondary',
                        isSelected && 'bg-sl-accent-primary/10'
                      )}
                      style={{ borderLeft: isSelected ? '3px solid var(--color-sl-accent-primary)' : '3px solid transparent' }}
                    >
                      <div className="flex items-start gap-3">
                        // Avatar
                        <div className="relative flex-shrink-0">
                          <Avatar
                            src={otherUser?.avatar || undefined}
                            alt={otherUser?.fullName || 'User'}
                            fallback={otherUser ? getInitials(otherUser.fullName) : '?'}
                            size="md"
                          />
                          {conversation.unreadCount > 0 && (
                            <span className="absolute -bottom-1 -right-1 w-5 h-5 bg-sl-accent-primary text-white text-[10px] font-medium rounded-full flex items-center justify-center">
                              {conversation.unreadCount > 9 ? '9+' : conversation.unreadCount}
                            </span>
                          )}
                        </div>

                        // Conversation Info
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center justify-between">
                            <p className={cn(
                              'font-medium truncate',
                              isSelected ? 'text-sl-text-primary' : 'text-sl-text-primary',
                              conversation.unreadCount > 0 && 'font-semibold'
                            )}>
                              {otherUser?.fullName || 'Unknown User'}
                            </p>
                            <p className={cn(
                              'text-xs flex-shrink-0 ml-2',
                              isSelected ? 'text-sl-accent-primary' : 'text-sl-text-muted'
                            )}>
                              {conversation.lastMessage ? formatConversationTime(conversation.lastMessage.sentAt) : ''}
                            </p>
                          </div>
                          <div className="flex items-center justify-between mt-1">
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

            <div className={cn(
        'flex-1 flex flex-col min-w-0',
        isMobile && !selectedConversation && 'hidden'
      )}>
        {selectedConversation ? (
          <>
                        <div className="flex items-center justify-between h-16 px-4 border-b border-sl-border bg-sl-bg-card">
              <div className="flex items-center gap-3">
                <Avatar
                  src={selectedConversation.participant?.avatar || undefined}
                  alt={selectedConversation.participant?.fullName || 'User'}
                  fallback={selectedConversation.participant ? getInitials(selectedConversation.participant.fullName) : '?'}
                  size="md"
                />
                <div>
                  <p className="font-medium text-sl-text-primary">
                    {selectedConversation.participant?.fullName || 'Unknown User'}
                  </p>
                  <p className="text-xs text-sl-text-secondary capitalize">
                    {selectedConversation.participant?.role}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <Button variant="ghost" size="sm" className="hidden md:flex" aria-label="Call">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z" />
                  </svg>
                </Button>
                <Button variant="ghost" size="sm" className="hidden md:flex" aria-label="Video call">
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
                  </svg>
                </Button>
                <Button variant="ghost" size="sm" aria-label="More options">
                  <MoreVertical className="w-5 h-5" />
                </Button>
              </div>
            </div>

                        <div className="flex-1 overflow-y-auto p-4 space-y-4" role="log" aria-live="polite">
              {isLoadingMessages ? (
                <div className="flex justify-center items-center h-full">
                  <div className="animate-spin rounded-full h-8 w-8 border-2 border-sl-accent-primary border-t-transparent" />
                </div>
              ) : messages.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-full text-sl-text-muted">
                  <MessageSquare className="w-16 h-16 opacity-20" />
                  <p className="mt-4 text-sm">No messages yet</p>
                  <p className="text-xs mt-1">Start the conversation!</p>
                </div>
              ) : (
                <>
                  {messages.map((message) => {
                    const isOwn = message.senderId === user?.id
                    return (
                      <div
                        key={message.id}
                        className={cn(
                          'flex gap-2 max-w-[70%]',
                          isOwn ? 'justify-end' : 'justify-start'
                        )}
                      >
                        {!isOwn && (
                          <Avatar
                            src={message.sender?.avatar || undefined}
                            alt={message.sender?.fullName || 'User'}
                            fallback={message.sender ? getInitials(message.sender.fullName) : '?'}
                            size="sm"
                          />
                        )}
                        <div className={cn(
                          'flex flex-col',
                          isOwn ? 'items-end' : 'items-start'
                        )}>
                          {!isOwn && message.sender && (
                            <p className="text-xs text-sl-text-muted mb-1 ml-1">
                              {message.sender.fullName}
                            </p>
                          )}
                          <div
                            className={cn(
                              'px-4 py-2 rounded-2xl',
                              isOwn
                                ? 'bg-sl-accent-primary text-white rounded-br-md'
                                : 'bg-sl-bg-secondary text-sl-text-primary rounded-bl-md'
                            )}
                          >
                            <p className="text-sm whitespace-pre-wrap">{message.content}</p>
                          </div>
                          <p className={cn(
                            'text-xs mt-1 px-1',
                            isOwn ? 'text-sl-accent-primary/70' : 'text-sl-text-muted'
                          )}>
                            {formatMessageTime(message.sentAt)}
                            {isOwn && message.isRead && ' • Read'}
                          </p>
                        </div>
                        {isOwn && (
                          <Avatar
                            src={user?.fullName ? undefined : undefined}
                            alt={user?.fullName || 'You'}
                            fallback={user ? getInitials(user.fullName) : '?'}
                            size="sm"
                          />
                        )}
                      </div>
                    )
                  })}
                  <div ref={messagesEndRef} />
                </>
              )}
            </div>

            // Message Input
            <div className="p-4 border-t border-sl-border bg-sl-bg-card">
              <form onSubmit={handleSendMessage} className="flex items-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="p-2"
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
                  className="p-2"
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
                >
                  <Send className="w-5 h-5" />
                </Button>
              </form>
            </div>
          </>
        ) : (
          // Empty State
          <div className="flex-1 flex flex-col items-center justify-center text-sl-text-muted">
            <MessageSquare className="w-24 h-24 opacity-20" />
            <h3 className="mt-6 text-lg font-medium text-sl-text-secondary">Select a conversation</h3>
            <p className="mt-2 text-sm">Choose a conversation from the list to start messaging</p>
          </div>
        )}
      </div>
    </div>
  )
}