'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { validateQuestionAnswer, type QuestionDefinition } from '@quiz/shared';
import { ClassicButton } from '@/components/ClassicButton';
import { WaxSealEnvelopeLoader } from '@/components/Loaders';

interface PublicForm {
  id: string;
  title: string;
  description: string;
  code: string;
  acceptResponses: boolean;
  isQuiz: boolean;
  viewMode: 'PER_QUESTION' | 'ALL_AT_ONCE';
  questions: QuestionDefinition[];
}

export default function ParticipantFormPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? '').toUpperCase();

  const [form, setForm] = useState<PublicForm | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  const [respondentName, setRespondentName] = useState('');
  const [stepIdx, setStepIdx] = useState(0);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [uploadMsg, setUploadMsg] = useState<Record<string, string>>({});
  const [submitted, setSubmitted] = useState<{
    autoScore: number | null;
    maxAutoScore: number | null;
    confirmationMessage: string;
  } | null>(null);

  useEffect(() => {
    if (!code) return;
    fetch(`/api/forms/${encodeURIComponent(code)}`)
      .then(async (r) => {
        if (!r.ok) {
          setNotFound(true);
          return;
        }
        const d = (await r.json()) as { form: PublicForm };
        setForm(d.form);
      })
      .catch(() => setNotFound(true));
  }, [code]);

  function setAnswer(qId: string, val: unknown) {
    setAnswers((prev) => ({ ...prev, [qId]: val }));
    setFieldErrors((prev) => {
      const next = { ...prev };
      delete next[qId];
      return next;
    });
  }

  async function handleFileUpload(q: QuestionDefinition, file: File) {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('questionId', q.id);
    const res = await fetch(`/api/forms/${encodeURIComponent(code)}/upload`, {
      method: 'POST',
      body: fd,
    });
    const d = (await res.json().catch(() => ({}))) as {
      error?: string;
      file?: { originalDisplayName: string; verifiedMimeType: string; storageKey: string };
    };
    if (!res.ok || !d.file) {
      setFieldErrors((prev) => ({ ...prev, [q.id]: d.error ?? 'File rejected.' }));
      return;
    }
    setAnswer(q.id, d.file);
    setUploadMsg((prev) => ({ ...prev, [q.id]: `Uploaded: ${d.file!.originalDisplayName}` }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!form) return;
    setError(null);

    const visibleQuestions =
      form.viewMode === 'PER_QUESTION' ? [form.questions[stepIdx]!] : form.questions;

    const errs: Record<string, string> = {};
    for (const q of visibleQuestions) {
      const res = validateQuestionAnswer(q, answers[q.id]);
      if (!res.valid && res.error) errs[q.id] = res.error;
    }
    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      setError('Please fix the highlighted questions.');
      return;
    }

    if (form.viewMode === 'PER_QUESTION' && stepIdx + 1 < form.questions.length) {
      setStepIdx((i) => i + 1);
      return;
    }

    setSubmitting(true);
    const res = await fetch(`/api/forms/${encodeURIComponent(code)}/submit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ answers, respondentName: respondentName.trim() || undefined }),
    });
    const d = (await res.json().catch(() => ({}))) as {
      error?: string;
      fieldErrors?: Record<string, string>;
      autoScore?: number | null;
      maxAutoScore?: number | null;
      confirmationMessage?: string;
    };
    if (!res.ok) {
      setSubmitting(false);
      if (d.fieldErrors) setFieldErrors(d.fieldErrors);
      setError(d.error ?? 'Could not submit form.');
      return;
    }
    setTimeout(() => {
      setSubmitting(false);
      setSubmitted({
        autoScore: d.autoScore ?? null,
        maxAutoScore: d.maxAutoScore ?? null,
        confirmationMessage: d.confirmationMessage ?? 'Your response has been recorded.',
      });
    }, 650);
  }

  if (notFound) {
    return (
      <main className="max-w-xl mx-auto px-5 py-16 text-center space-y-4">
        <h1 className="font-display text-3xl">Form Not Found</h1>
        <p className="text-sm text-[var(--ink-secondary)]">Check the Form Code and try again.</p>
        <Link href="/">
          <ClassicButton variant="secondary" size="sm">
            ← Back to Home
          </ClassicButton>
        </Link>
      </main>
    );
  }

  if (!form) {
    return (
      <main className="max-w-xl mx-auto px-5 py-16 text-center text-sm text-[var(--ink-secondary)]">
        Loading form...
      </main>
    );
  }

  if (submitting) {
    return <WaxSealEnvelopeLoader label="Saving your answers..." />;
  }

  if (submitted) {
    return (
      <main className="max-w-2xl mx-auto px-5 py-14">
        <div className="editorial-card rounded-xl p-8 text-center space-y-4 border-t-4 border-t-[#1B4332]">
          <p className="font-mono-tabular text-xs uppercase tracking-wider text-[#1B4332]">
            All set
          </p>
          <h1 className="font-display text-3xl">{form.title}</h1>
          <p className="text-sm text-[var(--ink-secondary)]">{submitted.confirmationMessage}</p>
          {submitted.autoScore !== null && (
            <div className="inline-block rounded-lg border border-[#B4831D] bg-[#FAF8F4] px-6 py-3">
              <p className="text-[11px] uppercase tracking-widest text-[var(--ink-secondary)]">Score</p>
              <p className="font-mono-tabular text-2xl font-bold text-[#1B4332]">
                {submitted.autoScore} / {submitted.maxAutoScore}
              </p>
            </div>
          )}
          <div>
            <Link href="/">
              <ClassicButton variant="secondary" size="sm">
                ← Back to Home
              </ClassicButton>
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const displayedQuestions =
    form.viewMode === 'PER_QUESTION' ? [form.questions[stepIdx]!] : form.questions;

  return (
    <main className="max-w-3xl mx-auto px-5 py-8 sm:py-12 space-y-6">
      <div className="editorial-card rounded-xl p-7 border-t-4 border-t-[#1B4332] space-y-2">
        <div className="flex items-center justify-between gap-2">
          <p className="font-mono-tabular text-xs uppercase tracking-wider text-[#B4831D]">
            Form · {form.code}
          </p>
          <Link href="/" className="text-xs text-[var(--ink-secondary)] hover:underline">
            ← Home
          </Link>
        </div>
        <h1 className="font-display text-3xl sm:text-4xl">{form.title}</h1>
        {form.description && <p className="text-sm text-[var(--ink-secondary)]">{form.description}</p>}
      </div>

      {!form.acceptResponses ? (
        <div className="editorial-card rounded-xl p-8 text-center text-sm text-[#9B2226]">
          This form is no longer accepting responses.
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {stepIdx === 0 && (
            <div className="editorial-card rounded-xl p-5 space-y-2">
              <label htmlFor="resp-name" className="block text-sm font-medium">
                Your Name (Optional)
              </label>
              <input
                id="resp-name"
                value={respondentName}
                onChange={(e) => setRespondentName(e.target.value)}
                placeholder="Enter your name"
                className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-2.5 text-sm"
              />
            </div>
          )}

          {displayedQuestions.map((q) => {
            const val = answers[q.id];
            const opts = q.optionsJson;
            const err = fieldErrors[q.id];

            return (
              <div
                key={q.id}
                className={`editorial-card rounded-xl p-6 space-y-3 ${err ? 'border-[#9B2226]' : ''}`}
              >
                <label className="block font-display text-xl">
                  {q.promptText}
                  {q.required && <span className="text-[#9B2226] ml-1">*</span>}
                </label>
                {q.description && <p className="text-xs text-[var(--ink-secondary)]">{q.description}</p>}

                {q.type === 'SHORT_ANSWER' && (
                  <input
                    value={String(val ?? '')}
                    onChange={(e) => setAnswer(q.id, e.target.value)}
                    placeholder="Your answer"
                    className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-2.5 text-sm"
                  />
                )}

                {q.type === 'PARAGRAPH' && (
                  <textarea
                    rows={4}
                    value={String(val ?? '')}
                    onChange={(e) => setAnswer(q.id, e.target.value)}
                    placeholder="Your answer"
                    className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-2.5 text-sm"
                  />
                )}

                {q.type === 'MULTIPLE_CHOICE' && (
                  <div className="space-y-2">
                    {(opts?.choices ?? []).map((c) => (
                      <label
                        key={c.id}
                        className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer ${
                          val === c.id ? 'border-[#1B4332] bg-[#1B4332]/5' : 'border-[var(--border-stone)] bg-[#FAF8F4]'
                        }`}
                      >
                        <input
                          type="radio"
                          name={q.id}
                          checked={val === c.id}
                          onChange={() => setAnswer(q.id, c.id)}
                        />
                        <span className="text-sm">{c.label}</span>
                      </label>
                    ))}
                  </div>
                )}

                {q.type === 'CHECKBOXES' && (
                  <div className="space-y-2">
                    {(opts?.choices ?? []).map((c) => {
                      const arr = Array.isArray(val) ? (val as string[]) : [];
                      const checked = arr.includes(c.id);
                      return (
                        <label
                          key={c.id}
                          className={`flex items-center gap-3 rounded-lg border p-3 cursor-pointer ${
                            checked ? 'border-[#1B4332] bg-[#1B4332]/5' : 'border-[var(--border-stone)] bg-[#FAF8F4]'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setAnswer(q.id, checked ? arr.filter((x) => x !== c.id) : [...arr, c.id])
                            }
                          />
                          <span className="text-sm">{c.label}</span>
                        </label>
                      );
                    })}
                  </div>
                )}

                {q.type === 'DROPDOWN' && (
                  <select
                    value={String(val ?? '')}
                    onChange={(e) => setAnswer(q.id, e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-2.5 text-sm"
                  >
                    <option value="">Choose...</option>
                    {(opts?.choices ?? []).map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                )}

                {q.type === 'LINEAR_SCALE' && (
                  <div className="flex flex-wrap gap-2">
                    {Array.from(
                      { length: (opts?.scaleMax ?? 5) - (opts?.scaleMin ?? 1) + 1 },
                      (_, i) => (opts?.scaleMin ?? 1) + i
                    ).map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setAnswer(q.id, num)}
                        className={`h-10 w-10 rounded-lg border font-mono-tabular text-sm cursor-pointer ${
                          val === num ? 'bg-[#1B4332] text-[#FAF8F4]' : 'bg-[#FAF8F4] border-[var(--border-stone)]'
                        }`}
                      >
                        {num}
                      </button>
                    ))}
                  </div>
                )}

                {q.type === 'RATING' && (
                  <div className="flex gap-2">
                    {Array.from({ length: opts?.ratingLevels ?? 5 }, (_, i) => i + 1).map((lvl) => (
                      <button
                        key={lvl}
                        type="button"
                        onClick={() => setAnswer(q.id, lvl)}
                        className={`text-3xl cursor-pointer ${
                          Number(val ?? 0) >= lvl ? 'text-[#B4831D]' : 'text-[#D8D1C5]'
                        }`}
                      >
                        {opts?.ratingIcon === 'HEART' ? '♥' : opts?.ratingIcon === 'THUMBS_UP' ? '▲' : '★'}
                      </button>
                    ))}
                  </div>
                )}

                {(q.type === 'MULTIPLE_CHOICE_GRID' || q.type === 'CHECKBOX_GRID') && (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr>
                          <th />
                          {(opts?.columns ?? []).map((col) => (
                            <th key={col.id} className="p-2 text-xs text-[var(--ink-secondary)]">
                              {col.label}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {(opts?.rows ?? []).map((row) => {
                          const grid = (typeof val === 'object' && val !== null ? val : {}) as Record<
                            string,
                            string | string[]
                          >;
                          return (
                            <tr key={row.id} className="border-t editorial-rule">
                              <td className="p-2 font-medium">{row.label}</td>
                              {(opts?.columns ?? []).map((col) => {
                                if (q.type === 'MULTIPLE_CHOICE_GRID') {
                                  return (
                                    <td key={col.id} className="p-2 text-center">
                                      <input
                                        type="radio"
                                        name={`${q.id}-${row.id}`}
                                        checked={grid[row.id] === col.id}
                                        onChange={() => setAnswer(q.id, { ...grid, [row.id]: col.id })}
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
                                        setAnswer(q.id, {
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
                  <div className="rounded-lg border border-dashed border-[var(--border-stone)] bg-[#FAF8F4] p-4 space-y-2">
                    <input
                      type="file"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) handleFileUpload(q, f);
                      }}
                    />
                    {uploadMsg[q.id] && (
                      <p className="text-xs font-mono-tabular text-[#1B4332]">{uploadMsg[q.id]}</p>
                    )}
                  </div>
                )}

                {q.type === 'DATE' && (
                  <input
                    type="date"
                    value={String(val ?? '')}
                    onChange={(e) => setAnswer(q.id, e.target.value)}
                    className="rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-mono-tabular"
                  />
                )}

                {q.type === 'TIME_DURATION' && (
                  <input
                    type="text"
                    value={String(val ?? '')}
                    onChange={(e) => setAnswer(q.id, e.target.value)}
                    placeholder="HH:MM:SS"
                    className="rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-mono-tabular"
                  />
                )}

                {err && <p className="text-xs text-[#9B2226] font-medium">{err}</p>}
              </div>
            );
          })}

          {error && <p className="text-sm text-[#9B2226] font-medium">{error}</p>}

          <div className="flex items-center justify-between pt-2">
            {form.viewMode === 'PER_QUESTION' && stepIdx > 0 ? (
              <ClassicButton type="button" variant="secondary" onClick={() => setStepIdx((i) => i - 1)}>
                ← Back
              </ClassicButton>
            ) : (
              <div />
            )}
            <ClassicButton type="submit" variant="primary" size="lg">
              {form.viewMode === 'PER_QUESTION' && stepIdx + 1 < form.questions.length
                ? 'Next →'
                : 'Submit'}
            </ClassicButton>
          </div>
        </form>
      )}
    </main>
  );
}
