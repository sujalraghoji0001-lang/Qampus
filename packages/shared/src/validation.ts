import type { QuestionDefinition, ValidationRule } from './schemas.js';

export interface ValidationResult {
  valid: boolean;
  error?: string;
}

const MAX_REGEX_LENGTH = 160;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Rejects regex patterns with obvious catastrophic backtracking signatures
 * (nested quantifiers, extreme length, backreferences) before running them.
 */
export function isSafeRegexPattern(pattern: string): boolean {
  if (!pattern || pattern.length > MAX_REGEX_LENGTH) return false;
  // Disallow backreferences
  if (/\\[1-9]/.test(pattern)) return false;
  // Disallow nested quantifiers like (a+)+, (a*)*, ([a-z]+){2,}
  if (/\((?:[^()\\]|\\.)*[+*](?:[^()\\]|\\.)*\)\s*(?:[+*]|\{\d)/.test(pattern)) return false;
  try {
    new RegExp(pattern);
    return true;
  } catch {
    return false;
  }
}

export function safeRegexTest(pattern: string, value: string): { ok: boolean; matched: boolean } {
  if (!isSafeRegexPattern(pattern)) {
    return { ok: false, matched: false };
  }
  const truncated = value.slice(0, 5000);
  try {
    const re = new RegExp(pattern);
    return { ok: true, matched: re.test(truncated) };
  } catch {
    return { ok: false, matched: false };
  }
}

export function isValidUrl(val: string): boolean {
  try {
    const u = new URL(val);
    return u.protocol === 'http:' || u.protocol === 'https:';
  } catch {
    return false;
  }
}

export function validateQuestionAnswer(
  question: QuestionDefinition,
  rawAnswer: unknown
): ValidationResult {
  const isEmpty =
    rawAnswer === undefined ||
    rawAnswer === null ||
    rawAnswer === '' ||
    (Array.isArray(rawAnswer) && rawAnswer.length === 0) ||
    (typeof rawAnswer === 'object' &&
      !Array.isArray(rawAnswer) &&
      Object.values(rawAnswer as Record<string, unknown>).every(
        (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && v.length === 0)
      ));

  if (question.required && isEmpty) {
    return { valid: false, error: question.validationJson?.customError || 'This question is required.' };
  }

  if (isEmpty) {
    return { valid: true };
  }

  // Grid rules
  if (question.type === 'MULTIPLE_CHOICE_GRID' || question.type === 'CHECKBOX_GRID') {
    const opts = question.optionsJson;
    const rows = opts?.rows ?? [];
    const data = (typeof rawAnswer === 'object' && !Array.isArray(rawAnswer) ? rawAnswer : {}) as Record<
      string,
      string | string[]
    >;

    if (opts?.requireResponseInEachRow) {
      for (const row of rows) {
        const val = data[row.id];
        if (!val || (Array.isArray(val) && val.length === 0)) {
          return {
            valid: false,
            error:
              question.validationJson?.customError ||
              `Please select a response for row "${row.label}".`,
          };
        }
      }
    }

    if (opts?.limitOnePerColumn) {
      const usedCols = new Set<string>();
      for (const row of rows) {
        const val = data[row.id];
        const cols = Array.isArray(val) ? val : val ? [val] : [];
        for (const colId of cols) {
          if (usedCols.has(colId)) {
            return {
              valid: false,
              error:
                question.validationJson?.customError ||
                'Limit to one response per column is enabled.',
            };
          }
          usedCols.add(colId);
        }
      }
    }
    return { valid: true };
  }

  const rule = question.validationJson;
  if (!rule || !rule.category || !rule.operator) {
    return { valid: true };
  }

  return applyValidationRule(rule, rawAnswer);
}

export function applyValidationRule(rule: ValidationRule, rawAnswer: unknown): ValidationResult {
  const err = (fallback: string) => ({ valid: false, error: rule.customError || fallback });

  if (rule.category === 'NUMBER') {
    const num = Number(rawAnswer);
    const isNum = rawAnswer !== '' && Number.isFinite(num);
    const v1 = Number(rule.value);
    const v2 = Number(rule.value2);

    switch (rule.operator) {
      case 'IS_NUMBER':
        return isNum ? { valid: true } : err('Please enter a valid number.');
      case 'WHOLE_NUMBER':
        return isNum && Number.isInteger(num) ? { valid: true } : err('Please enter a whole number.');
      case 'GT':
        return isNum && num > v1 ? { valid: true } : err(`Must be greater than ${v1}.`);
      case 'GTE':
        return isNum && num >= v1 ? { valid: true } : err(`Must be greater than or equal to ${v1}.`);
      case 'LT':
        return isNum && num < v1 ? { valid: true } : err(`Must be less than ${v1}.`);
      case 'LTE':
        return isNum && num <= v1 ? { valid: true } : err(`Must be less than or equal to ${v1}.`);
      case 'EQ':
        return isNum && num === v1 ? { valid: true } : err(`Must equal ${v1}.`);
      case 'NEQ':
        return isNum && num !== v1 ? { valid: true } : err(`Must not equal ${v1}.`);
      case 'BETWEEN':
        return isNum && num >= v1 && num <= v2 ? { valid: true } : err(`Must be between ${v1} and ${v2}.`);
      case 'NOT_BETWEEN':
        return isNum && (num < v1 || num > v2) ? { valid: true } : err(`Must not be between ${v1} and ${v2}.`);
      default:
        return { valid: true };
    }
  }

  if (rule.category === 'TEXT') {
    const text = String(rawAnswer ?? '');
    const target = String(rule.value ?? '');
    switch (rule.operator) {
      case 'CONTAINS':
        return text.includes(target) ? { valid: true } : err(`Must contain "${target}".`);
      case 'DOES_NOT_CONTAIN':
        return !text.includes(target) ? { valid: true } : err(`Must not contain "${target}".`);
      case 'EMAIL':
        return EMAIL_RE.test(text.trim()) ? { valid: true } : err('Please enter a valid email address.');
      case 'URL':
        return isValidUrl(text.trim()) ? { valid: true } : err('Please enter a valid URL.');
      default:
        return { valid: true };
    }
  }

  if (rule.category === 'LENGTH') {
    const text = String(rawAnswer ?? '');
    const limit = Number(rule.value ?? 0);
    switch (rule.operator) {
      case 'MIN_LENGTH':
        return text.length >= limit ? { valid: true } : err(`Must be at least ${limit} characters.`);
      case 'MAX_LENGTH':
        return text.length <= limit ? { valid: true } : err(`Must be at most ${limit} characters.`);
      default:
        return { valid: true };
    }
  }

  if (rule.category === 'REGEX') {
    const text = String(rawAnswer ?? '');
    const pattern = String(rule.value ?? '');
    const res = safeRegexTest(pattern, text);
    if (!res.ok) {
      return err('Validation pattern is unsafe or invalid.');
    }
    if (rule.operator === 'MATCHES') {
      return res.matched ? { valid: true } : err('Input does not match the required pattern.');
    }
    if (rule.operator === 'DOES_NOT_MATCH') {
      return !res.matched ? { valid: true } : err('Input matches a disallowed pattern.');
    }
    return { valid: true };
  }

  if (rule.category === 'CHECKBOX_COUNT') {
    const count = Array.isArray(rawAnswer) ? rawAnswer.length : 0;
    const target = Number(rule.value ?? 0);
    switch (rule.operator) {
      case 'SELECT_AT_LEAST':
        return count >= target ? { valid: true } : err(`Select at least ${target} option(s).`);
      case 'SELECT_AT_MOST':
        return count <= target ? { valid: true } : err(`Select at most ${target} option(s).`);
      case 'SELECT_EXACTLY':
        return count === target ? { valid: true } : err(`Select exactly ${target} option(s).`);
      default:
        return { valid: true };
    }
  }

  return { valid: true };
}

export interface AutoGradeResult {
  autoScore: number;
  maxAutoScore: number;
  needsManualReview: boolean;
  perQuestion: Record<
    string,
    {
      isCorrect: boolean | null;
      pointsAwarded: number;
      maxPoints: number;
      feedback?: string;
      youtubeUrl?: string;
    }
  >;
}

const MANUAL_TYPES = new Set([
  'PARAGRAPH',
  'FILE_UPLOAD',
  'LINEAR_SCALE',
  'RATING',
  'DATE',
  'TIME_DURATION',
]);

export function autoGradeFormSubmission(
  questions: QuestionDefinition[],
  answers: Record<string, unknown>
): AutoGradeResult {
  let autoScore = 0;
  let maxAutoScore = 0;
  let needsManualReview = false;
  const perQuestion: AutoGradeResult['perQuestion'] = {};

  for (const q of questions) {
    const key = q.answerKeyJson;
    const ans = answers[q.id];
    const pts = q.points ?? 0;

    if (MANUAL_TYPES.has(q.type)) {
      if (ans !== undefined && ans !== null && ans !== '') {
        needsManualReview = true;
      }
      perQuestion[q.id] = { isCorrect: null, pointsAwarded: 0, maxPoints: pts };
      continue;
    }

    if (!key) {
      perQuestion[q.id] = { isCorrect: null, pointsAwarded: 0, maxPoints: pts };
      continue;
    }

    let isCorrect = false;

    if (q.type === 'SHORT_ANSWER') {
      const normalized = String(ans ?? '').trim().toLowerCase();
      const accepted = (key.correctValues ?? []).map((v) => v.trim().toLowerCase());
      isCorrect = accepted.length > 0 && accepted.includes(normalized);
    } else if (q.type === 'MULTIPLE_CHOICE' || q.type === 'DROPDOWN' || q.type === 'LIVE_MCQ' || q.type === 'LIVE_TRUE_FALSE') {
      const selected = String(ans ?? '');
      const correctIds = key.correctOptionIds ?? key.correctValues ?? [];
      isCorrect = correctIds.length > 0 && correctIds.includes(selected);
    } else if (q.type === 'CHECKBOXES') {
      const selected = new Set(Array.isArray(ans) ? ans.map(String) : []);
      const expected = new Set(key.correctOptionIds ?? key.correctValues ?? []);
      isCorrect = expected.size > 0 && selected.size === expected.size && [...expected].every((x) => selected.has(x));
    } else if (q.type === 'MULTIPLE_CHOICE_GRID' || q.type === 'CHECKBOX_GRID') {
      const gridAns = (typeof ans === 'object' && !Array.isArray(ans) && ans !== null ? ans : {}) as Record<
        string,
        string | string[]
      >;
      const gridKey = key.correctGrid ?? {};
      const rowIds = Object.keys(gridKey);
      if (rowIds.length > 0) {
        isCorrect = rowIds.every((rowId) => {
          const expected = new Set(gridKey[rowId] ?? []);
          const raw = gridAns[rowId];
          const got = new Set(Array.isArray(raw) ? raw.map(String) : raw ? [String(raw)] : []);
          return expected.size === got.size && [...expected].every((x) => got.has(x));
        });
      }
    }

    maxAutoScore += pts;
    const pointsAwarded = isCorrect ? pts : 0;
    autoScore += pointsAwarded;

    perQuestion[q.id] = {
      isCorrect,
      pointsAwarded,
      maxPoints: pts,
      feedback: isCorrect ? key.feedbackCorrect : key.feedbackIncorrect,
      youtubeUrl: key.feedbackYoutubeUrl || undefined,
    };
  }

  return { autoScore, maxAutoScore, needsManualReview, perQuestion };
}
