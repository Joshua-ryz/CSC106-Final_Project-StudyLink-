/**
 * ErrorBoundary Component
 * Catches JavaScript errors anywhere in the child component tree
 * Logs errors and displays a friendly fallback UI
 */

import { Component, ErrorInfo, ReactNode } from 'react'
import { AlertCircle, RefreshCw, Home } from 'lucide-react'
import { Link } from 'react-router-dom'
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
    // Log full error details to console for debugging
    console.error('ErrorBoundary caught an error:', {
      message: error.message,
      stack: error.stack,
      componentStack: errorInfo.componentStack,
      timestamp: new Date().toISOString(),
    })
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

      return (
        <div className="flex flex-col items-center justify-center min-h-[400px] p-8 text-center animate-in slide-up">
          <div className="w-16 h-16 rounded-full bg-sl-error/10 flex items-center justify-center mb-6">
            <AlertCircle className="w-8 h-8 text-sl-error" aria-hidden="true" />
          </div>
          <h2 className="text-xl font-semibold text-sl-text-primary mb-3">Something went wrong</h2>
          <p className="text-sl-text-secondary mb-6 max-w-md">
            Something went wrong while loading this page.
            Please try again or navigate back to the homepage.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 w-full max-w-xs">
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
          {import.meta.env.DEV && this.state.error && (
            <details className="mt-8 w-full max-w-md text-left">
              <summary className="cursor-pointer text-sm text-sl-text-secondary hover:text-sl-text-primary">
                Error Details (Development)
              </summary>
              <pre className="mt-3 p-4 bg-sl-bg-input border border-sl-border rounded-lg text-xs text-sl-text-secondary overflow-auto">
                {this.state.error.toString()}
                {this.state.error.stack && '\n\n' + this.state.error.stack}
              </pre>
            </details>
          )}
        </div>
      )
    }

    return this.props.children
  }
}