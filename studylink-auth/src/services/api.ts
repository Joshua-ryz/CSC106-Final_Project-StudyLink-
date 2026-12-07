/**
 * API Service
 * Centralized HTTP client for backend communication
 */

const API_BASE_URL = import.meta.env.VITE_API_URL || '/api'

interface RequestOptions extends RequestInit {
  params?: Record<string, string>
  headers?: Record<string, string>
  /** Number of retry attempts for failed requests (default: 3 for production) */
  retries?: number
  /** Timeout in milliseconds (default: 30000 for production to handle cold starts) */
  timeout?: number
}

class ApiClient {
  private baseUrl: string
  private defaultHeaders: HeadersInit

  constructor(baseUrl: string = API_BASE_URL) {
    // Normalize base URL: remove trailing slash, ensure no duplicate /api
    this.baseUrl = this.normalizeBaseUrl(baseUrl)
    this.defaultHeaders = {
      'Content-Type': 'application/json',
    }
  }

  /**
   * Normalize base URL to avoid duplicate /api segments
   * - If baseUrl already ends with /api, use as-is
   * - If baseUrl is a full URL without /api, append /api
   * - If baseUrl is /api (relative), use as-is for Vite proxy
   */
  private normalizeBaseUrl(url: string): string {
    // Remove trailing slash
    const normalized = url.replace(/\/+$/, '')

    // If it's a relative path (starts with /), return as-is for Vite proxy
    if (normalized.startsWith('/')) {
      return normalized
    }

    // If it's an absolute URL, ensure it has /api path
    try {
      const parsed = new URL(normalized)
      if (!parsed.pathname.endsWith('/api') && parsed.pathname !== '/') {
        parsed.pathname = parsed.pathname.replace(/\/+$/, '') + '/api'
      } else if (parsed.pathname === '/') {
        parsed.pathname = '/api'
      }
      return parsed.toString().replace(/\/+$/, '')
    } catch {
      // If URL parsing fails, return as-is
      return normalized
    }
  }

  private buildUrl(endpoint: string, params?: Record<string, string>): string {
    const url = new URL(`${this.baseUrl}${endpoint}`, window.location.origin)
    if (params) {
      Object.entries(params).forEach(([key, value]) => {
        url.searchParams.append(key, value)
      })
    }
    return url.toString()
  }

  /**
   * Sleep utility for retry delays
   */
  private sleep(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms))
  }

  /**
   * Check if an error is retryable (network error, timeout, 503, 504)
   */
  private isRetryableError(error: unknown, status?: number): boolean {
    if (error instanceof TypeError && error.message.includes('fetch')) {
      // Network error (likely cold start or connection issue)
      return true
    }
    if (error instanceof DOMException && error.name === 'AbortError') {
      // Timeout
      return true
    }
    if (status) {
      // Server errors that might resolve on retry
      return status === 503 || status === 504 || status === 502
    }
    return false
  }

  private async request<T>(endpoint: string, options: RequestOptions = {}): Promise<T> {
    const { params, headers, retries = import.meta.env.PROD ? 3 : 0, timeout = import.meta.env.PROD ? 30000 : 0, ...fetchOptions } = options

    const url = this.buildUrl(endpoint, params)
    const isProduction = import.meta.env.PROD

    if (isProduction) {
      console.log('[API Client] Request:', {
        method: fetchOptions.method || 'GET',
        url: url.replace(/^https:\/\/[^/]+\//, '/'),
        hasAuthHeader: !!headers?.Authorization,
        credentials: 'include',
        retries,
        timeout,
      })
    }

    let lastError: unknown
    let attempt = 0
    const maxAttempts = retries + 1

    while (attempt < maxAttempts) {
      attempt++

      // Create abort controller for timeout
      const controller = new AbortController()
      const timeoutId = timeout > 0 ? setTimeout(() => controller.abort(), timeout) : null

      try {
        // Don't set Content-Type for FormData - let browser set it with boundary
        const isFormData = fetchOptions.body instanceof FormData
        const requestHeaders = isFormData
          ? { ...headers }
          : { ...this.defaultHeaders, ...headers }

        const response = await fetch(url, {
          ...fetchOptions,
          headers: requestHeaders,
          credentials: 'include',
          signal: controller.signal,
        })

        if (timeoutId) clearTimeout(timeoutId)

        const contentType = response.headers.get('content-type')
        const isJson = contentType?.includes('application/json')

        let data: unknown
        if (isJson) {
          data = await response.json()
        } else {
          data = await response.text()
        }

        if (!response.ok) {
          const error = isJson
            ? (data as { message?: string; errors?: Record<string, string[]> })
            : { message: data as string }

          if (isProduction) {
            console.error('[API Client] Request failed:', {
              status: response.status,
              statusText: response.statusText,
              url: url.replace(/^https:\/\/[^/]+\//, '/'),
              error,
              attempt,
              maxAttempts,
            })
          }

          // Check if we should retry
          if (attempt < maxAttempts && this.isRetryableError(null, response.status)) {
            const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10000) // Exponential backoff: 1s, 2s, 4s, max 10s
            if (isProduction) {
              console.log('[API Client] Retrying in', delay, 'ms...')
            }
            await this.sleep(delay)
            continue
          }

          throw new ApiError(
            error.message || `Request failed with status ${response.status}`,
            response.status,
            error.errors
          )
        }

        if (isProduction) {
          console.log('[API Client] Response:', {
            status: response.status,
            url: url.replace(/^https:\/\/[^/]+\//, '/'),
            attempt,
          })
        }

        return data as T

      } catch (error) {
        lastError = error

        if (timeoutId) clearTimeout(timeoutId)

        if (isProduction) {
          console.error('[API Client] Request error:', {
            error: error instanceof Error ? error.message : String(error),
            name: error instanceof Error ? error.name : 'Unknown',
            url: url.replace(/^https:\/\/[^/]+\//, '/'),
            attempt,
            maxAttempts,
          })
        }

        // Check if we should retry
        if (attempt < maxAttempts && this.isRetryableError(error)) {
          const delay = Math.min(1000 * Math.pow(2, attempt - 1), 10000)
          if (isProduction) {
            console.log('[API Client] Retrying in', delay, 'ms...')
          }
          await this.sleep(delay)
          continue
        }

        // If it's already an ApiError, re-throw
        if (error instanceof ApiError) {
          throw error
        }

        // Convert to ApiError
        const message = error instanceof Error ? error.message : 'Network error'
        const status = error instanceof DOMException && error.name === 'AbortError' ? 408 : 0
        throw new ApiError(message, status)
      }
    }

    // Should not reach here, but TypeScript needs it
    throw lastError instanceof Error ? lastError : new Error('Request failed after retries')
  }

  async get<T>(endpoint: string, params?: Record<string, string>): Promise<T> {
    return this.request<T>(endpoint, { method: 'GET', params })
  }

  async post<T>(endpoint: string, body: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: JSON.stringify(body),
    })
  }

  async put<T>(endpoint: string, body: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'PUT',
      body: JSON.stringify(body),
    })
  }

  async patch<T>(endpoint: string, body: unknown): Promise<T> {
    // Handle FormData: don't stringify, let browser set Content-Type with boundary
    const isFormData = body instanceof FormData
    return this.request<T>(endpoint, {
      method: 'PATCH',
      body: isFormData ? body : JSON.stringify(body),
      headers: isFormData ? {} : undefined,
    })
  }

  async delete<T>(endpoint: string): Promise<T> {
    return this.request<T>(endpoint, { method: 'DELETE' })
  }

  async deleteWithBody<T>(endpoint: string, body: unknown): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'DELETE',
      body: JSON.stringify(body),
    })
  }

  /**
   * Upload file via multipart/form-data
   * Does NOT set Content-Type (browser sets it with boundary)
   * Does NOT JSON.stringify the FormData
   */
  async upload<T>(endpoint: string, formData: FormData): Promise<T> {
    return this.request<T>(endpoint, {
      method: 'POST',
      body: formData,
      // Don't set Content-Type - let browser set multipart/form-data with boundary
      headers: {},
    })
  }
}

export class ApiError extends Error {
  constructor(
    message: string,
    public statusCode: number,
    public errors?: Record<string, string[]>
  ) {
    super(message)
    this.name = 'ApiError'
  }
}

export const api = new ApiClient()

/**
 * Health check endpoint
 */
export async function healthCheck(): Promise<{ status: string; timestamp: string }> {
  return api.get('/health')
}