/**
 * ActionArea Component
 * Shared action bar for multi-step forms
 * Step 1: full-width Continue
 * Steps 2-4: Back (outline) + Continue/Submit (primary) in one row
 * NFR-004 NFR-011 references
 */

import { ArrowLeft, ArrowRight } from 'lucide-react'
import { Button } from './ui/button'
import { PrimaryButton } from './PrimaryButton'

interface ActionAreaProps {
  /** Current step number (1-based) */
  currentStep: number
  /** Total number of steps */
  totalSteps: number
  /** Whether a submission is in progress */
  isSubmitting: boolean
  /** Callback for Back button */
  onBack: () => void
  /** Callback for Continue/Submit button */
  onContinue: () => void
}

export function ActionArea({
  currentStep,
  totalSteps,
  isSubmitting,
  onBack,
  onContinue,
}: ActionAreaProps) {
  const isFirstStep = currentStep === 1
  const isLastStep = currentStep === totalSteps

  return (
    <div className="w-full mt-5 pt-4 border-t border-sl-border/50" role="group" aria-label="Form navigation">
      {isFirstStep ? (
        /* Step 1: Full-width Continue button */
        <Button
          type={isLastStep ? 'submit' : 'button'}
          variant="primary"
          size="md"
          onClick={onContinue}
          disabled={isSubmitting}
          iconRight={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
          className="w-full h-13 min-h-0 whitespace-nowrap"
        >
          {isLastStep ? 'Create Account' : 'Continue'}
        </Button>
      ) : (
        /* Steps 2-4: Back + Continue/Submit in one row */
        <div className="grid w-full grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-3 items-center">
          <Button
            type="button"
            variant="outline"
            size="md"
            onClick={onBack}
            disabled={isSubmitting}
            iconLeft={<ArrowLeft className="w-4 h-4" aria-hidden="true" />}
            className="w-full min-w-0 h-13 px-2 whitespace-nowrap border-slate-600 hover:border-slate-500 hover:bg-slate-800/50"
          >
            Back
          </Button>
          {isLastStep ? (
            <PrimaryButton
              type="submit"
              loading={isSubmitting}
              className="w-full min-w-0 h-13 px-2 whitespace-nowrap text-base gap-2"
            >
              Create Account
            </PrimaryButton>
          ) : (
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={onContinue}
              disabled={isSubmitting}
              iconRight={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
              className="w-full min-w-0 h-13 px-2 whitespace-nowrap"
            >
              Continue
            </Button>
          )}
        </div>
      )}
    </div>
  )
}