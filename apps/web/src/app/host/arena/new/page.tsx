'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ClassicButton } from '@/components/ClassicButton';

interface DraftQuestion {
  promptText: string;
  options: Array<{ id: string; label: string }>;
  correctOptionId: string;
  timeLimitSeconds: number;
}

function emptyQuestion(defaultSec: number): DraftQuestion {
  return {
    promptText: '',
    options: [
      { id: 'a', label: '' },
      { id: 'b', label: '' },
      { id: 'c', label: '' },
      { id: 'd', label: '' },
    ],
    correctOptionId: 'a',
    timeLimitSeconds: defaultSec,
  };
}

export default function NewArenaPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [defaultSeconds, setDefaultSeconds] = useState(20);
  const [scheduledAt, setScheduledAt] = useState('');
  const [canvasShield, setCanvasShield] = useState(false);
  const [questions, setQuestions] = useState<DraftQuestion[]>([emptyQuestion(20)]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateQ(idx: number, patch: Partial<DraftQuestion>) {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  }

  function updateOption(qIdx: number, oIdx: number, label: string) {
    setQuestions((prev) =>
      prev.map((q, i) =>
        i === qIdx
          ? { ...q, options: q.options.map((o, j) => (j === oIdx ? { ...o, label } : o)) }
          : q
      )
    );
  }

  function addOption(qIdx: number) {
    setQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIdx || q.options.length >= 6) return q;
        const nextId = String.fromCharCode(97 + q.options.length);
        return { ...q, options: [...q.options, { id: nextId, label: '' }] };
      })
    );
  }

  function removeQuestion(idx: number) {
    setQuestions((prev) => (prev.length <= 1 ? prev : prev.filter((_, i) => i !== idx)));
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    const cleanedQuestions = questions.map((q) => {
      const nonEmptyOpts = q.options.filter((o) => o.label.trim().length > 0);
      const validCorrect = nonEmptyOpts.some((o) => o.id === q.correctOptionId)
        ? q.correctOptionId
        : (nonEmptyOpts[0]?.id ?? 'a');
      return {
        promptText: q.promptText.trim(),
        options: nonEmptyOpts,
        correctOptionId: validCorrect,
        timeLimitSeconds: q.timeLimitSeconds,
      };
    });

    if (!title.trim()) {
      setError('Enter a title for this Arena.');
      return;
    }
    if (cleanedQuestions.some((q) => !q.promptText || q.options.length < 2)) {
      setError('Every question needs text and at least 2 filled options.');
      return;
    }

    setSaving(true);
    const res = await fetch('/api/arenas', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: title.trim(),
        defaultTimeLimitSeconds: defaultSeconds,
        scheduledAt: scheduledAt ? new Date(scheduledAt).toISOString() : null,
        canvasTextShield: canvasShield,
        questions: cleanedQuestions,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; arena?: { code: string } };
    setSaving(false);
    if (!res.ok || !data.arena) {
      setError(data.error ?? 'Could not create Arena.');
      return;
    }
    router.push(`/host/arena/${data.arena.code}`);
  }

  return (
    <main className="max-w-4xl mx-auto px-5 py-8 sm:px-10">
      <div className="mb-6 flex items-center justify-between border-b editorial-rule pb-4">
        <div>
          <p className="font-mono-tabular text-xs uppercase tracking-wider text-[#1B4332]">
            Arcade Quiz
          </p>
          <h1 className="font-display text-3xl sm:text-4xl">Host an Arena</h1>
        </div>
        <Link href="/host">
          <ClassicButton variant="secondary" size="sm">
            ← Host Dashboard
          </ClassicButton>
        </Link>
      </div>

      <form onSubmit={handlePublish} className="space-y-6">
        <div className="editorial-card rounded-xl p-6 space-y-4">
          <h2 className="font-display text-2xl">Arena Settings</h2>
          <div>
            <label htmlFor="arena-title" className="block text-sm font-medium mb-1">
              Arena Title
            </label>
            <input
              id="arena-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Enter quiz title"
              className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#B4831D]"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="default-sec" className="block text-sm font-medium mb-1">
                Seconds per Question (Default)
              </label>
              <input
                id="default-sec"
                type="number"
                min={5}
                max={300}
                value={defaultSeconds}
                onChange={(e) => {
                  const val = Math.max(5, Math.min(300, Number(e.target.value) || 20));
                  setDefaultSeconds(val);
                  setQuestions((prev) => prev.map((q) => ({ ...q, timeLimitSeconds: val })));
                }}
                className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-4 py-2.5 text-sm font-mono-tabular"
              />
            </div>

            <div>
              <label htmlFor="scheduled-at" className="block text-sm font-medium mb-1">
                Schedule Start Time (Optional)
              </label>
              <input
                id="scheduled-at"
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-4 py-2.5 text-sm font-mono-tabular"
              />
              <p className="text-[11px] text-[var(--ink-secondary)] mt-1">
                Players can join once this time arrives.
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-sm cursor-pointer">
            <input
              type="checkbox"
              checked={canvasShield}
              onChange={(e) => setCanvasShield(e.target.checked)}
            />
            Hide question text from browser copy/reading extensions (turn off for screen readers)
          </label>
        </div>

        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl">Questions ({questions.length})</h2>
            <ClassicButton
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setQuestions((prev) => [...prev, emptyQuestion(defaultSeconds)])}
            >
              + Add Question
            </ClassicButton>
          </div>

          {questions.map((q, qIdx) => (
            <div key={qIdx} className="editorial-card rounded-xl p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span className="font-mono-tabular text-xs font-semibold text-[var(--accent-brass-text)]">
                  QUESTION {qIdx + 1}
                </span>
                <div className="flex items-center gap-3">
                  <label className="text-xs font-mono-tabular flex items-center gap-1.5">
                    Seconds:
                    <input
                      type="number"
                      min={5}
                      max={300}
                      value={q.timeLimitSeconds}
                      onChange={(e) =>
                        updateQ(qIdx, { timeLimitSeconds: Math.max(5, Number(e.target.value) || defaultSeconds) })
                      }
                      className="w-16 rounded border border-[var(--border-stone)] bg-[#FAF8F4] px-2 py-1 text-xs"
                    />
                  </label>
                  {questions.length > 1 && (
                    <button
                      type="button"
                      onClick={() => removeQuestion(qIdx)}
                      className="text-xs text-[#9B2226] hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              <input
                required
                value={q.promptText}
                onChange={(e) => updateQ(qIdx, { promptText: e.target.value })}
                placeholder="Type your question here"
                className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-4 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#B4831D]"
              />

              <div className="space-y-2">
                <p className="text-xs text-[var(--ink-secondary)]">
                  Select the radio button next to the <strong>correct answer</strong>:
                </p>
                {q.options.map((opt, oIdx) => (
                  <div key={opt.id} className="flex items-center gap-2.5">
                    <input
                      type="radio"
                      name={`correct-${qIdx}`}
                      checked={q.correctOptionId === opt.id}
                      onChange={() => updateQ(qIdx, { correctOptionId: opt.id })}
                      aria-label={`Mark option ${opt.id} as correct`}
                    />
                    <span className="font-mono-tabular text-xs uppercase w-5">{opt.id}.</span>
                    <input
                      value={opt.label}
                      onChange={(e) => updateOption(qIdx, oIdx, e.target.value)}
                      placeholder={`Option ${opt.id.toUpperCase()}`}
                      className="flex-1 rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3 py-2 text-sm"
                    />
                  </div>
                ))}
                {q.options.length < 6 && (
                  <button
                    type="button"
                    onClick={() => addOption(qIdx)}
                    className="text-xs text-[#1B4332] hover:underline cursor-pointer mt-1"
                  >
                    + Add Option
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        {error && (
          <p className="text-sm text-[#9B2226] font-medium" role="alert">
            {error}
          </p>
        )}

        <ClassicButton type="submit" variant="primary" size="lg" loading={saving} error={Boolean(error)} className="w-full">
          Create Arena
        </ClassicButton>
      </form>
    </main>
  );
}
