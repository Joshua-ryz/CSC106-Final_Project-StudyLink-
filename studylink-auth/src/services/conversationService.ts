/**
 * Conversation Service
 * Handles all conversation/messaging-related API calls
 *
 * BACKEND INTEGRATION POINTS:
 * - getConversations() → GET /api/conversations
 * - getUnreadCount() → GET /api/conversations/unread-count
 * - createConversation() → POST /api/conversations
 * - getMessages() → GET /api/conversations/:id/messages
 * - sendMessage() → POST /api/conversations/:id/messages
 * - markAsRead() → PATCH /api/conversations/:id/read
 */

import { api, ApiError } from './api'

export interface ConversationParticipant {
  id: string
  fullName: string
  avatar: string | null
  role: 'seeker' | 'tutor' | 'both'
  tutorProfileId: string | null
}

export interface Conversation {
  id: string
  participant: ConversationParticipant | null
  lastMessage: {
    id: string
    content: string
    senderId: string
    sentAt: string
    isRead: boolean
  } | null
  unreadCount: number
  updatedAt: string
  requestId: string | null
}

export interface Message {
  id: string
  conversationId: string
  senderId: string
  content: string
  sentAt: string
  isRead: boolean
  sender: {
    id: string
    fullName: string
    avatar: string | null
  } | null
}

export interface ConversationsResponse {
  data: Conversation[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export interface MessagesResponse {
  data: Message[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

export interface UnreadCountResponse {
  unreadCount: number
}

export interface CreateConversationRequest {
  participantId: string
  requestId?: string
}

export interface SendMessageRequest {
  content: string
}

interface SingleConversationResponse {
  data: Conversation
}

interface SingleMessageResponse {
  data: Message
}

/**
 * Get all conversations for the current user
 */
export async function getConversations(params?: {
  page?: number
  limit?: number
}): Promise<ConversationsResponse> {
  try {
    const searchParams = new URLSearchParams()
    if (params?.page) searchParams.set('page', String(params.page))
    if (params?.limit) searchParams.set('limit', String(params.limit))

    const response = await api.get<ConversationsResponse>(
      `/conversations${searchParams.toString() ? `?${searchParams.toString()}` : ''}`
    )
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch conversations')
  }
}

/**
 * Get total unread message count across all conversations
 */
export async function getConversationsUnreadCount(): Promise<UnreadCountResponse> {
  try {
    const response = await api.get<UnreadCountResponse>('/conversations/unread-count')
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch unread count')
  }
}

/**
 * Create or get existing conversation with another user
 */
export async function createConversation(data: CreateConversationRequest): Promise<SingleConversationResponse> {
  try {
    const response = await api.post<SingleConversationResponse>('/conversations', data)
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to create conversation')
  }
}

/**
 * Get messages in a conversation
 */
export async function getMessages(conversationId: string, params?: {
  page?: number
  limit?: number
  before?: string
}): Promise<MessagesResponse> {
  try {
    const searchParams = new URLSearchParams()
    if (params?.page) searchParams.set('page', String(params.page))
    if (params?.limit) searchParams.set('limit', String(params.limit))
    if (params?.before) searchParams.set('before', params.before)

    const response = await api.get<MessagesResponse>(
      `/conversations/${conversationId}/messages${searchParams.toString() ? `?${searchParams.toString()}` : ''}`
    )
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to fetch messages')
  }
}

/**
 * Send a new message in a conversation
 */
export async function sendMessage(conversationId: string, data: SendMessageRequest): Promise<SingleMessageResponse> {
  try {
    const response = await api.post<SingleMessageResponse>(`/conversations/${conversationId}/messages`, data)
    return response
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to send message')
  }
}

/**
 * Mark all messages in a conversation as read
 */
export async function markMessagesAsRead(conversationId: string): Promise<void> {
  try {
    await api.patch(`/conversations/${conversationId}/read`, {})
  } catch (error) {
    if (error instanceof ApiError) {
      throw new Error(error.message)
    }
    throw new Error('Failed to mark messages as read')
  }
}

/**
 * Format timestamp for display in conversation list
 */
export function formatConversationTime(dateString: string): string {
  const date = new Date(dateString)
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffDays = Math.floor(diffMs / 86400000)

  if (diffDays === 0) {
    // Today - show time
    return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
  } else if (diffDays === 1) {
    return 'Yesterday'
  } else if (diffDays < 7) {
    return date.toLocaleDateString(undefined, { weekday: 'short' })
  } else {
    return date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
  }
}

/**
 * Format timestamp for display in chat messages
 */
export function formatMessageTime(dateString: string): string {
  const date = new Date(dateString)
  return date.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' })
}