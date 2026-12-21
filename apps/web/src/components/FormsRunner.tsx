'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { AnimatePresence, m } from 'motion/react';
import {
  computeActivePath,
  guardStepDeepLink,
  pruneStaleBranchAnswers,
  validateQuestionAnswer,
  type FormSectionDefinition,
  type QuestionDefinition,
} from '@quiz/shared';
import { ClassicButton } from './ClassicButton';
import { WaxSealEnvelopeLoader } from './Loaders';

interface Props {
  event: {
    id: string;
    customTitle: string;
    slug: string;
    settingsJson: {
      isQuiz?: boolean;
      viewMode?: 'PER_QUESTION' | 'PER_SECTION';
      confirmationMessage?: string;
    };
  };
  sections: FormSectionDefinition[];
  questions: QuestionDefinition[];
}

const DRAFT_VERSION = 1;

export function FormsRunner({ event, sections, questions }: Props) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const draftKey = `quiz-form-draft:${event.id}:v${DRAFT_VERSION}`;

  const [viewMode, setViewMode] = useState<'PER_QUESTION' | 'PER_SECTION'>(
    event.settingsJson.viewMode ?? 'PER_QUESTION'
  );
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [draftOffer, setDraftOffer] = useState<Record<string, unknown> | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [receipt, setReceipt] = useState<{
    submissionId: string;
    autoScore: number | null;
    maxAutoScore: number | null;
    gradingStatus: string;
    confirmationMessage: string;
  } | null>(null);

  // Check for saved versioned draft in localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(draftKey);
      if (raw) {
        const parsed = JSON.parse(raw) as { answers?: Record<string, unknown> };
        if (parsed.answers && Object.keys(parsed.answers).length > 0) {
          setDraftOffer(parsed.answers);
        }
      }
    } catch {
      // ignore storage errors
    }
  }, [draftKey]);

  const activePath = useMemo(
    () => computeActivePath(sections, questions, answers, viewMode),
    [sections, questions, answers, viewMode]
  );

  const requestedStep = searchParams.get('step');
  const currentStepId =
    requestedStep && activePath.includes(requestedStep)
      ? requestedStep
      : activePath[0] ?? null;

  // Guard unreachable deep links on mount/path change
  useEffect(() => {
    if (requestedStep && activePath.length > 0 && !activePath.includes(requestedStep)) {
      const safeStep = guardStepDeepLink(requestedStep, activePath);
      if (safeStep) {
        router.replace(`/e/${event.slug}?step=${encodeURIComponent(safeStep)}`);
      }
    }
  }, [requestedStep, activePath, router, event.slug]);

  const stepIndex = currentStepId ? activePath.indexOf(currentStepId) : 0;
  const isLastStep = stepIndex >= activePath.length - 1;

  const stepQuestions = useMemo(() => {
    if (!currentStepId) return [];
    if (viewMode === 'PER_SECTION') {
      return questions.filter((q) => q.sectionId === currentStepId);
    }
    const q = questions.find((item) => item.id === currentStepId);
    return q ? [q] : [];
  }, [currentStepId, questions, viewMode]);

  const currentSection = useMemo(() => {
    if (viewMode === 'PER_SECTION') return sections.find((s) => s.id === currentStepId) ?? null;
    const secId = stepQuestions[0]?.sectionId;
    return sections.find((s) => s.id === secId) ?? null;
  }, [sections, stepQuestions, viewMode, currentStepId]);

  function updateAnswer(qId: string, value: unknown) {
    setError(null);
    setAnswers((prev) => {
      const nextRaw = { ...prev, [qId]: value };
      // Automatically prune stale answers when a branching choice changes
      const pruned = pruneStaleBranchAnswers(sections, questions, nextRaw);
      try {
        localStorage.setItem(draftKey, JSON.stringify({ answers: pruned }));
      } catch {
        // ignore quota errors
      }
      return pruned;
    });
  }

  function goToStep(stepId: string) {
    router.push(`/e/${event.slug}?step=${encodeURIComponent(stepId)}`);
    setTimeout(() => headingRef.current?.focus(), 60);
  }

  function handleBack() {
    // Back navigation NEVER validates and NEVER erases entered values
    setError(null);
    if (stepIndex > 0) {
      const prevStep = activePath[stepIndex - 1];
      if (prevStep) goToStep(prevStep);
    }
  }

  async function handleNextOrSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    // Validate only current visible step questions when moving forward
    for (const q of stepQuestions) {
      const res = validateQuestionAnswer(q, answers[q.id]);
      if (!res.valid) {
        setError(res.error ?? 'Please review your answer.');
        return;
      }
    }

    if (!isLastStep) {
      const nextStep = activePath[stepIndex + 1];
      if (nextStep) goToStep(nextStep);
      return;
    }

    setSubmitting(true);
    const res = await fetch(`/api/forms/${encodeURIComponent(event.slug)}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        answers,
        idempotencyKey: `${event.id}-${Date.now()}`,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      submissionId?: string;
      autoScore?: number | null;
      maxAutoScore?: number | null;
      gradingStatus?: string;
      confirmationMessage?: string;
    };

    if (!res.ok) {
      setSubmitting(false);
      setError(data.error ?? 'Submission failed.');
      return;
    }

    try {
      localStorage.removeItem(draftKey);
    } catch {
      // ignore
    }

    setTimeout(() => {
      setSubmitting(false);
      setReceipt({
        submissionId: data.submissionId ?? 'recorded',
        autoScore: data.autoScore ?? null,
        maxAutoScore: data.maxAutoScore ?? null,
        gradingStatus: data.gradingStatus ?? 'AUTO_GRADED',
        confirmationMessage: data.confirmationMessage ?? 'Your response has been recorded.',
      });
    }, 900);
  }

  async function handleFileUpload(q: QuestionDefinition, file: File) {
    setUploading(true);
    setUploadMsg(null);
    setError(null);
    const fd = new FormData();
    fd.append('file', file);
    fd.append('questionId', q.id);

    const res = await fetch(`/api/forms/${encodeURIComponent(event.slug)}/upload`, {
      method: 'POST',
      body: fd,
    });
    const data = (await res.json().catch(() => ({}))) as {
      error?: string;
      file?: { storageKey: string; originalDisplayName: string; verifiedMimeType: string };
    };
    setUploading(false);

    if (!res.ok || !data.file) {
      setError(data.error ?? 'File rejected by magic-byte security check.');
      return;
    }
    updateAnswer(q.id, data.file);
    setUploadMsg(`Verified upload: ${data.file.originalDisplayName} (${data.file.verifiedMimeType})`);
  }

  if (submitting) {
    return <WaxSealEnvelopeLoader label="Sealing your form folio..." />;
  }

  if (receipt) {
    return (
      <div className="max-w-2xl mx-auto px-5 py-14">
        <div className="editorial-card rounded-xl p-8 text-center space-y-4">
          <p className="font-mono-tabular text-xs uppercase tracking-[0.18em] text-[#1B4332]">
            Response Recorded
          </p>
          <h2 className="font-display text-3xl italic">{event.customTitle}</h2>
          <p className="text-sm text-[var(--ink-secondary)]">{receipt.confirmationMessage}</p>
          {receipt.autoScore !== null && (
            <div className="inline-block rounded-lg border border-[#B4831D] bg-[#FAF8F4] px-6 py-3">
              <p className="text-[11px] uppercase tracking-widest text-[var(--ink-secondary)]">
                Auto-Graded Score
              </p>
              <p className="font-mono-tabular text-2xl font-bold text-[#1B4332]">
                {receipt.autoScore} / {receipt.maxAutoScore}
              </p>
            </div>
          )}
          <p className="font-mono-tabular text-[11px] text-[var(--ink-secondary)]">
            Status: {receipt.gradingStatus} · Ref: {receipt.submissionId.slice(0, 8)}
          </p>
        </div>
      </div>
    );
  }

  const progressPct = activePath.length > 0 ? Math.round(((stepIndex + 1) / activePath.length) * 100) : 0;

  return (
    <div className="max-w-3xl mx-auto px-5 py-8 sm:py-12">
      <header className="border-b editorial-rule pb-4 mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-mono-tabular text-[11px] uppercase tracking-[0.18em] text-[var(--accent-brass-text)]">
            Mode 2 · 12-Type Google Forms Parity
          </p>
          <h1 className="font-display text-2xl sm:text-3xl">{event.customTitle}</h1>
        </div>
        <button
          type="button"
          onClick={() => setViewMode((m) => (m === 'PER_QUESTION' ? 'PER_SECTION' : 'PER_QUESTION'))}
          className="text-xs font-mono-tabular underline text-[#1B4332] cursor-pointer"
        >
          View: {viewMode === 'PER_QUESTION' ? '1 Question / Page' : 'Section / Page'}
        </button>
      </header>

      {draftOffer && (
        <div className="mb-5 rounded-lg border border-[#B4831D] bg-[#B4831D]/10 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-sm">
          <span>Resume your saved draft from this browser?</span>
          <div className="flex gap-2">
            <ClassicButton
              variant="brass"
              size="sm"
              onClick={() => {
                setAnswers(draftOffer);
                setDraftOffer(null);
              }}
            >
              Resume Draft
            </ClassicButton>
            <ClassicButton
              variant="ghost"
              size="sm"
              onClick={() => {
                localStorage.removeItem(draftKey);
                setDraftOffer(null);
              }}
            >
              Discard
            </ClassicButton>
          </div>
        </div>
      )}

      <div className="mb-6">
        <div className="flex items-center justify-between text-xs font-mono-tabular text-[var(--ink-secondary)] mb-1.5">
          <span>{currentSection?.title ?? 'Assessment'}</span>
          <span aria-live="polite">
            Step {stepIndex + 1} of {activePath.length} ({progressPct}%)
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-[#E2DDD3] overflow-hidden">
          <div
            className="h-full bg-[#1B4332] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </div>

      <AnimatePresence mode="wait">
        <m.form
          key={currentStepId ?? 'empty'}
          initial={{ opacity: 0, x: 18 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -18 }}
          transition={{ duration: 0.22 }}
          onSubmit={handleNextOrSubmit}
          className="editorial-card rounded-xl p-7 space-y-6"
        >
          {stepQuestions.map((q) => (
            <QuestionField
              key={q.id}
              question={q}
              value={answers[q.id]}
              onChange={(v) => updateAnswer(q.id, v)}
              onFile={(file) => handleFileUpload(q, file)}
              uploading={uploading}
              uploadMsg={uploadMsg}
              headingRef={headingRef}
            />
          ))}

          {error && (
            <p className="text-sm text-[#9B2226] font-medium" role="alert">
              {error}
            </p>
          )}

          <div className="flex items-center justify-between pt-4 border-t editorial-rule">
            <ClassicButton
              type="button"
              variant="secondary"
              disabled={stepIndex === 0}
              onClick={handleBack}
            >
              ← Back
            </ClassicButton>
            <ClassicButton type="submit" variant={isLastStep ? 'brass' : 'primary'} error={Boolean(error)}>
              {isLastStep ? 'Seal & Submit' : 'Next →'}
            </ClassicButton>
          </div>
        </m.form>
      </AnimatePresence>
    </div>
  );
}

function QuestionField({
  question: q,
  value,
  onChange,
  onFile,
  uploading,
  uploadMsg,
  headingRef,
}: {
  question: QuestionDefinition;
  value: unknown;
  onChange: (v: unknown) => void;
  onFile: (f: File) => void;
  uploading: boolean;
  uploadMsg: string | null;
  headingRef: React.RefObject<HTMLHeadingElement | null>;
}) {
  const opts = q.optionsJson;

  return (
    <div className="space-y-3">
      <div>
        <h2
          ref={headingRef}
          tabIndex={-1}
          className="font-display text-2xl sm:text-3xl leading-snug focus:outline-none"
        >
          {q.promptText}
          {q.required && <span className="text-[#9B2226] ml-1">*</span>}
        </h2>
        {q.description && <p className="text-sm text-[var(--ink-secondary)] mt-1">{q.description}</p>}
      </div>

      {q.type === 'SHORT_ANSWER' && (
        <input
          type="text"
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#B4831D]"
          placeholder="Your answer..."
        />
      )}

      {q.type === 'PARAGRAPH' && (
        <div>
          <textarea
            rows={4}
            value={String(value ?? '')}
            onChange={(e) => onChange(e.target.value)}
            className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#B4831D]"
            placeholder="Write your response..."
          />
          <p className="text-xs font-mono-tabular text-[var(--ink-secondary)] text-right mt-1">
            {String(value ?? '').length} characters
          </p>
        </div>
      )}

      {q.type === 'MULTIPLE_CHOICE' && (
        <div className="space-y-2.5">
          {(opts?.choices ?? []).map((c) => (
            <label
              key={c.id}
              className={`flex items-center gap-3 rounded-lg border p-3.5 cursor-pointer transition-colors ${
                value === c.id ? 'border-[#1B4332] bg-[#1B4332]/5' : 'border-[var(--border-stone)] bg-[#FAF8F4]'
              }`}
            >
              <input
                type="radio"
                name={q.id}
                checked={value === c.id}
                onChange={() => onChange(c.id)}
              />
              <span className="text-sm">{c.label}</span>
            </label>
          ))}
        </div>
      )}

      {q.type === 'CHECKBOXES' && (
        <div className="space-y-2.5">
          {(opts?.choices ?? []).map((c) => {
            const arr = Array.isArray(value) ? (value as string[]) : [];
            const checked = arr.includes(c.id);
            return (
              <label
                key={c.id}
                className={`flex items-center gap-3 rounded-lg border p-3.5 cursor-pointer ${
                  checked ? 'border-[#1B4332] bg-[#1B4332]/5' : 'border-[var(--border-stone)] bg-[#FAF8F4]'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => {
                    onChange(checked ? arr.filter((x) => x !== c.id) : [...arr, c.id]);
                  }}
                />
                <span className="text-sm">{c.label}</span>
              </label>
            );
          })}
        </div>
      )}

      {q.type === 'DROPDOWN' && (
        <select
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#B4831D]"
        >
          <option value="">Choose an option...</option>
          {(opts?.choices ?? []).map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
      )}

      {q.type === 'LINEAR_SCALE' && (
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            {Array.from(
              { length: (opts?.scaleMax ?? 5) - (opts?.scaleMin ?? 1) + 1 },
              (_, i) => (opts?.scaleMin ?? 1) + i
            ).map((num) => (
              <button
                key={num}
                type="button"
                onClick={() => onChange(num)}
                className={`h-11 w-11 rounded-lg border font-mono-tabular text-sm font-semibold cursor-pointer ${
                  value === num
                    ? 'bg-[#1B4332] text-[#FAF8F4] border-[#1B4332]'
                    : 'bg-[#FAF8F4] border-[var(--border-stone)]'
                }`}
              >
                {num}
              </button>
            ))}
          </div>
          <div className="flex justify-between text-xs text-[var(--ink-secondary)]">
            <span>{opts?.scaleMinLabel}</span>
            <span>{opts?.scaleMaxLabel}</span>
          </div>
        </div>
      )}

      {q.type === 'RATING' && (
        <div className="flex gap-2">
          {Array.from({ length: opts?.ratingLevels ?? 5 }, (_, i) => i + 1).map((lvl) => {
            const active = Number(value ?? 0) >= lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => onChange(lvl)}
                aria-label={`Rate ${lvl} out of ${opts?.ratingLevels ?? 5}`}
                className={`text-3xl cursor-pointer transition-transform hover:scale-110 ${
                  active ? 'text-[#B4831D]' : 'text-[#D8D1C5]'
                }`}
              >
                {opts?.ratingIcon === 'HEART' ? '♥' : opts?.ratingIcon === 'THUMBS_UP' ? '▲' : '★'}
              </button>
            );
          })}
        </div>
      )}

      {(q.type === 'MULTIPLE_CHOICE_GRID' || q.type === 'CHECKBOX_GRID') && (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr>
                <th className="p-2 text-left" />
                {(opts?.columns ?? []).map((col) => (
                  <th key={col.id} className="p-2 font-medium text-center text-xs text-[var(--ink-secondary)]">
                    {col.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(opts?.rows ?? []).map((row) => {
                const grid = (typeof value === 'object' && value !== null ? value : {}) as Record<
                  string,
                  string | string[]
                >;
                return (
                  <tr key={row.id} className="border-t editorial-rule">
                    <td className="p-2.5 font-medium">{row.label}</td>
                    {(opts?.columns ?? []).map((col) => {
                      if (q.type === 'MULTIPLE_CHOICE_GRID') {
                        return (
                          <td key={col.id} className="p-2 text-center">
                            <input
                              type="radio"
                              name={`${q.id}-${row.id}`}
                              checked={grid[row.id] === col.id}
                              onChange={() => onChange({ ...grid, [row.id]: col.id })}
                            />
                          </td>
                        );
                      }
                      const rowVals = Array.isArray(grid[row.id]) ? (grid[row.id] as string[]) : [];
                      const checked = rowVals.includes(col.id);
                      return (
                        <td key={col.id} className="p-2 text-center">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              onChange({
                                ...grid,
                                [row.id]: checked
                                  ? rowVals.filter((x) => x !== col.id)
                                  : [...rowVals, col.id],
                              })
                            }
                          />
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {q.type === 'FILE_UPLOAD' && (
        <div className="rounded-lg border border-dashed border-[var(--border-stone)] bg-[#FAF8F4] p-5 space-y-2">
          <input
            type="file"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onFile(f);
            }}
            className="block w-full text-sm"
          />
          {uploading && <p className="text-xs font-mono-tabular text-[var(--accent-brass-text)]">Verifying magic bytes...</p>}
          {uploadMsg && <p className="text-xs font-mono-tabular text-[#1B4332]">{uploadMsg}</p>}
        </div>
      )}

      {q.type === 'DATE' && (
        <input
          type="date"
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          className="rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-4 py-3 text-sm font-mono-tabular"
        />
      )}

      {q.type === 'TIME_DURATION' && (
        <input
          type={opts?.timeMode === 'CLOCK_TIME' ? 'time' : 'text'}
          value={String(value ?? '')}
          onChange={(e) => onChange(e.target.value)}
          placeholder="HH:MM:SS"
          className="rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-4 py-3 text-sm font-mono-tabular"
        />
      )}
    </div>
  );
}
