import type { FormSectionDefinition, QuestionDefinition } from './schemas.js';

export type StepId = string; // question.id or section.id or 'SUBMIT'

/**
 * Deterministic branching path computation for Mode 2 forms.
 * Supports both PER_QUESTION (default) and PER_SECTION views.
 */
export function computeActivePath(
  sections: FormSectionDefinition[],
  questions: QuestionDefinition[],
  answers: Record<string, unknown>,
  viewMode: 'PER_QUESTION' | 'PER_SECTION' = 'PER_QUESTION'
): string[] {
  const sortedSections = [...sections].sort((a, b) => a.orderIndex - b.orderIndex);
  const sortedQuestions = [...questions].sort((a, b) => a.orderIndex - b.orderIndex);

  if (sortedSections.length === 0) {
    // No sections: linear question path, respecting any 'SUBMIT' branch
    const path: string[] = [];
    for (const q of sortedQuestions) {
      path.push(q.id);
      const ans = answers[q.id];
      const target =
        typeof ans === 'string' && q.branchingJson ? q.branchingJson[ans] : undefined;
      if (target === 'SUBMIT') break;
    }
    return path;
  }

  const sectionMap = new Map(sortedSections.map((s) => [s.id, s]));
  const sectionOrder = sortedSections.map((s) => s.id);
  const visitedSections = new Set<string>();
  const activePath: string[] = [];

  let currentSectionId: string | null = sortedSections[0]?.id ?? null;

  while (currentSectionId && !visitedSections.has(currentSectionId)) {
    const section = sectionMap.get(currentSectionId);
    if (!section) break;
    visitedSections.add(currentSectionId);

    const secQuestions = sortedQuestions.filter((q) => q.sectionId === section.id);
    if (viewMode === 'PER_SECTION') {
      activePath.push(section.id);
    } else {
      for (const q of secQuestions) {
        activePath.push(q.id);
      }
    }

    // Determine next section from any branching MC/Dropdown question in this section
    let nextTarget: string | null = null;
    for (const q of secQuestions) {
      if ((q.type === 'MULTIPLE_CHOICE' || q.type === 'DROPDOWN') && q.branchingJson) {
        const ans = answers[q.id];
        if (typeof ans === 'string' && q.branchingJson[ans]) {
          nextTarget = q.branchingJson[ans];
        }
      }
    }

    if (nextTarget === 'SUBMIT') {
      break;
    }

    if (nextTarget && sectionMap.has(nextTarget)) {
      currentSectionId = nextTarget;
      continue;
    }

    if (section.defaultNextSectionId === 'SUBMIT') {
      break;
    }
    if (section.defaultNextSectionId && sectionMap.has(section.defaultNextSectionId)) {
      currentSectionId = section.defaultNextSectionId;
      continue;
    }

    const idx = sectionOrder.indexOf(section.id);
    currentSectionId = idx >= 0 && idx + 1 < sectionOrder.length ? (sectionOrder[idx + 1] ?? null) : null;
  }

  return activePath;
}

/**
 * Removes stored answers belonging to questions that are no longer reachable
 * after a respondent backtracks and changes a branching answer.
 */
export function pruneStaleBranchAnswers(
  sections: FormSectionDefinition[],
  questions: QuestionDefinition[],
  answers: Record<string, unknown>
): Record<string, unknown> {
  const activeQuestionIds = new Set(computeActivePath(sections, questions, answers, 'PER_QUESTION'));
  const pruned: Record<string, unknown> = {};
  for (const [qId, value] of Object.entries(answers)) {
    if (activeQuestionIds.has(qId)) {
      pruned[qId] = value;
    }
  }
  return pruned;
}

/**
 * Route guard: if the URL step is unreachable given current answers,
 * returns the furthest valid reachable step.
 */
export function guardStepDeepLink(
  requestedStep: string | null | undefined,
  activePath: string[]
): string | null {
  if (activePath.length === 0) return null;
  if (requestedStep && activePath.includes(requestedStep)) {
    return requestedStep;
  }
  return activePath[activePath.length - 1] ?? activePath[0] ?? null;
}
