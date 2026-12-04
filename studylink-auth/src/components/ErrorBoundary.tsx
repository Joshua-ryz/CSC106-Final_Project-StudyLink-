/**
 * ErrorBoundary Component
 * Catches JavaScript errors anywhere in the child component tree
 * Logs errors and displays a friendly fallback UI with detailed error info
 */

import { Component, ErrorInfo, ReactNode, useState } from 'react'
import { AlertCircle, RefreshCw, Home, Copy, ChevronDown, ChevronUp } from 'lucide-react'
import { Link, useLocation } from 'react-router-dom'
import { Button } from './ui/button'

interface Props {
  children: ReactNode
  fallback?: ReactNode | ((error: Error, resetErrorBoundary: () => void, errorInfo: ErrorInfo) => ReactNode)
  onError?: (error: Error, errorInfo: ErrorInfo) => void
}

interface State {
  hasError: boolean
  error: Error | null
  errorInfo: ErrorInfo | null
}

export class ErrorBoundary extends Component<Props, State> {
  public state: State = {
    hasError: false,
    error: null,
    errorInfo: null,
  }

  public static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error, errorInfo: null }
  }

  public componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    // Log full error details to console for debugging (always, including production)
    const errorDetails = {
      message: error.message,
      name: error.name,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
      timestamp: new Date().toISOString(),
      url: typeof window !== 'undefined' ? window.location.href : 'unknown',
    }
    console.error('ErrorBoundary caught an error:', errorDetails)
    if (this.props.onError) {
      this.props.onError(error, errorInfo)
    }
    this.setState({ errorInfo })
  }

  private handleRetry = (): void => {
    this.setState({ hasError: false, error: null, errorInfo: null })
  }

  public render(): ReactNode {
    if (this.state.hasError) {
      if (this.props.fallback) {
        if (typeof this.props.fallback === 'function') {
          return this.props.fallback(this.state.error!, this.handleRetry, this.state.errorInfo!)
        }
        return this.props.fallback
      }

      const error = this.state.error!
      const errorInfo = this.state.errorInfo!
      const location = useLocation()

      // Format error details for display
      const errorText = [
        `Error: ${error.name}: ${error.message}`,
        `Route: ${location.pathname}`,
        `Time: ${new Date().toISOString()}`,
        '',
        'Stack trace:',
        error.stack || 'No stack trace available',
        '',
        'Component stack:',
        errorInfo.componentStack || 'No component stack available',
      ].join('\n')

      return (
        <div className="flex flex-col items-center justify-center min-h-[400px] p-4 text-center animate-in slide-up">
          <div className="w-16 h-16 rounded-full bg-sl-error/10 flex items-center justify-center mb-6">
            <AlertCircle className="w-8 h-8 text-sl-error" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-semibold text-sl-text-primary mb-3">Something went wrong</h2>
          <p className="text-sl-text-secondary mb-6 max-w-md px-4">
            Something went wrong while loading this page.
            Please try again or navigate back to the homepage.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 w-full max-w-xs mb-6">
            <Button
              variant="primary"
              size="md"
              fullWidth={true}
              onClick={this.handleRetry}
            >
              <RefreshCw className="w-4 h-4 mr-2" aria-hidden="true" />
              Try Again
            </Button>
            <Link
              to="/"
              className="inline-flex items-center justify-center w-full sm:w-auto px-6 py-3.5 text-base font-semibold text-sl-text-primary bg-sl-bg-secondary border border-sl-border rounded-xl transition-all duration-200 hover:bg-sl-bg-input hover:border-sl-accent-primary/50 hover:text-sl-accent-primary active:scale-[0.98] focus:ring-2 focus:ring-sl-accent-primary focus:ring-offset-2 focus:ring-offset-sl-bg-main disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <Home className="w-4 h-4 mr-2" aria-hidden="true" />
              Go Home
            </Link>
          </div>

          {/* Error Details - Always visible in production for now */}
          <ErrorDetailsDisplay error={error} errorText={errorText} />
        </div>
      )
    }

    return this.props.children
  }
}

// Separate component for error details to use useState
function ErrorDetailsDisplay({ error, errorText }: { error: Error; errorText: string }) {
  const [showDetails, setShowDetails] = useState(false)
  const [copied, setCopied] = useState(false)

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(errorText)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (e) {
      console.error('Failed to copy:', e)
    }
  }

  const handleToggle = () => setShowDetails(prev => !prev)

  return (
    <details open={showDetails} onToggle={handleToggle} style={{ width: '100%', maxWidth: '100%' }}>
      <summary className="cursor-pointer text-sm text-sl-text-secondary hover:text-sl-text-primary flex items-center justify-center gap-2 mb-3 p-2 bg-sl-bg-secondary rounded-lg">
        {showDetails ? (
          <>
            <ChevronUp className="w-4 h-4" aria-hidden="true" />
            Hide details
          </>
        ) : (
          <>
            <ChevronDown className="w-4 h-4" aria-hidden="true" />
            Show details
          </>
        )}
      </summary>
      <div className="w-full max-w-full p-4 bg-sl-bg-input border border-sl-border rounded-lg text-left">
        <div className="flex flex-col gap-2 mb-3">
          <div className="flex items-center gap-2 text-xs text-sl-text-muted flex-wrap">
            <span className="font-mono bg-sl-bg-card px-2 py-1 rounded">{error.name}</span>
            <span className="font-mono bg-sl-bg-card px-2 py-1 rounded">{error.message}</span>
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Button
            variant="ghost"
            size="sm"
            onClick={handleCopy}
            className="w-full justify-start gap-2 text-xs"
          >
            <Copy className="w-3 h-3" aria-hidden="true" />
            {copied ? 'Copied!' : 'Copy error'}
          </Button>
          <pre className="mt-2 p-3 bg-sl-bg-card border border-sl-border rounded text-[10px] sm:text-xs text-sl-text-secondary overflow-auto whitespace-pre-wrap break-words max-h-[300px] font-mono">
            {errorText}
          </pre>
        </div>
      </div>
    </details>
  )
}