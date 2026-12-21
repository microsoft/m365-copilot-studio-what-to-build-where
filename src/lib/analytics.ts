import type { QuestionId, SolutionId } from '../data/guidance';

export type WizardEvent =
  | `wizard_step_${QuestionId}`
  | `wizard_answer_${QuestionId}_${string}`
  | `wizard_validation_${QuestionId}`
  | `wizard_result_${SolutionId}`
  | 'wizard_back'
  | 'wizard_reset';

declare global {
  interface Window {
    clarity?: {
      (command: 'event', name: WizardEvent): void;
      q?: ArrayLike<unknown>[];
    };
  }
}

export function trackWizardEvent(name: WizardEvent): void {
  window.clarity?.('event', name);
}
