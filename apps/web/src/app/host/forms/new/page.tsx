'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FORM_QUESTION_TYPES, type QuestionType } from '@quiz/shared';
import { ClassicButton } from '@/components/ClassicButton';

const TYPE_LABELS: Record<string, string> = {
  SHORT_ANSWER: 'Short Answer',
  PARAGRAPH: 'Paragraph',
  MULTIPLE_CHOICE: 'Multiple Choice',
  CHECKBOXES: 'Checkboxes',
  DROPDOWN: 'Dropdown',
  FILE_UPLOAD: 'File Upload',
  LINEAR_SCALE: 'Linear Scale',
  RATING: 'Rating (Star / Heart / Thumbs)',
  MULTIPLE_CHOICE_GRID: 'Multiple Choice Grid',
  CHECKBOX_GRID: 'Checkbox Grid',
  DATE: 'Date',
  TIME_DURATION: 'Time / Duration',
};

interface DraftFormQuestion {
  id: string;
  type: QuestionType;
  promptText: string;
  description: string;
  required: boolean;
  points: number;
  choices: string[];
  correctChoiceIndex: number | null;
  scaleMin: 0 | 1;
  scaleMax: number;
  scaleMinLabel: string;
  scaleMaxLabel: string;
  ratingIcon: 'STAR' | 'HEART' | 'THUMBS_UP';
  rows: string[];
  columns: string[];
}

function makeQuestion(): DraftFormQuestion {
  return {
    id: crypto.randomUUID(),
    type: 'MULTIPLE_CHOICE',
    promptText: '',
    description: '',
    required: false,
    points: 10,
    choices: ['Option 1', 'Option 2'],
    correctChoiceIndex: null,
    scaleMin: 1,
    scaleMax: 5,
    scaleMinLabel: 'Low',
    scaleMaxLabel: 'High',
    ratingIcon: 'STAR',
    rows: ['Row 1', 'Row 2'],
    columns: ['Column 1', 'Column 2'],
  };
}

export default function NewFormPage() {
  const router = useRouter();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [isQuiz, setIsQuiz] = useState(false);
  const [viewMode, setViewMode] = useState<'ALL_AT_ONCE' | 'PER_QUESTION'>('ALL_AT_ONCE');
  const [questions, setQuestions] = useState<DraftFormQuestion[]>([makeQuestion()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function updateQ(idx: number, patch: Partial<DraftFormQuestion>) {
    setQuestions((prev) => prev.map((q, i) => (i === idx ? { ...q, ...patch } : q)));
  }

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!title.trim()) {
      setError('Enter a form title.');
      return;
    }
    if (questions.some((q) => !q.promptText.trim())) {
      setError('Every question must have a title/prompt.');
      return;
    }

    const payloadQuestions = questions.map((q, idx) => {
      const choiceObjs = q.choices
        .map((label) => label.trim())
        .filter(Boolean)
        .map((label, cIdx) => ({ id: `c${cIdx + 1}`, label }));

      const needsChoices =
        q.type === 'MULTIPLE_CHOICE' || q.type === 'CHECKBOXES' || q.type === 'DROPDOWN';
      const needsGrid =
        q.type === 'MULTIPLE_CHOICE_GRID' || q.type === 'CHECKBOX_GRID';

      return {
        id: q.id,
        orderIndex: idx,
        type: q.type,
        promptText: q.promptText.trim(),
        description: q.description.trim() || null,
        required: q.required,
        points: isQuiz ? q.points : 0,
        optionsJson: {
          ...(needsChoices ? { choices: choiceObjs } : {}),
          ...(q.type === 'LINEAR_SCALE'
            ? {
                scaleMin: q.scaleMin,
                scaleMax: q.scaleMax,
                scaleMinLabel: q.scaleMinLabel,
                scaleMaxLabel: q.scaleMaxLabel,
              }
            : {}),
          ...(q.type === 'RATING' ? { ratingLevels: 5, ratingIcon: q.ratingIcon } : {}),
          ...(needsGrid
            ? {
                rows: q.rows.filter((r) => r.trim()).map((label, rIdx) => ({ id: `r${rIdx + 1}`, label })),
                columns: q.columns
                  .filter((c) => c.trim())
                  .map((label, cIdx) => ({ id: `col${cIdx + 1}`, label })),
              }
            : {}),
          ...(q.type === 'FILE_UPLOAD'
            ? { allowedFileCategories: ['PDF', 'IMAGE', 'TEXT'], maxFileCount: 1, maxFileSizeMb: 5 }
            : {}),
        },
        answerKeyJson:
          isQuiz && needsChoices && q.correctChoiceIndex !== null && choiceObjs[q.correctChoiceIndex]
            ? { correctOptionIds: [choiceObjs[q.correctChoiceIndex]!.id] }
            : null,
      };
    });

    setSaving(true);
    const res = await fetch('/api/forms', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: title.trim(),
        description: description.trim(),
        isQuiz,
        viewMode,
        questions: payloadQuestions,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; form?: { code: string } };
    setSaving(false);
    if (!res.ok || !data.form) {
      setError(data.error ?? 'Could not publish form.');
      return;
    }
    router.push(`/host/forms/${data.form.code}`);
  }

  return (
    <main className="max-w-4xl mx-auto px-5 py-8 sm:px-10">
      <div className="mb-6 flex items-center justify-between border-b editorial-rule pb-4">
        <div>
          <p className="font-mono-tabular text-xs uppercase tracking-wider text-[var(--accent-brass-text)]">
            Form Filling
          </p>
          <h1 className="font-display text-3xl sm:text-4xl">Create a Form</h1>
        </div>
        <Link href="/host">
          <ClassicButton variant="secondary" size="sm">
            ← Host Dashboard
          </ClassicButton>
        </Link>
      </div>

      <form onSubmit={handlePublish} className="space-y-6">
        <div className="editorial-card rounded-xl p-6 space-y-4 border-t-4 border-t-[#1B4332]">
          <input
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Untitled Form"
            className="w-full font-display text-3xl bg-transparent border-b editorial-rule pb-2 focus:outline-none focus:border-[#1B4332]"
          />
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Form description (optional)"
            className="w-full text-sm bg-transparent border-b editorial-rule pb-2 focus:outline-none focus:border-[#B4831D]"
          />
          <div className="flex flex-wrap items-center gap-6 pt-1 text-sm">
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={isQuiz} onChange={(e) => setIsQuiz(e.target.checked)} />
              Enable Quiz Scoring
            </label>
            <label className="inline-flex items-center gap-2">
              Layout:
              <select
                value={viewMode}
                onChange={(e) => setViewMode(e.target.value as 'ALL_AT_ONCE' | 'PER_QUESTION')}
                className="rounded border border-[var(--border-stone)] bg-white px-2.5 py-1 text-xs"
              >
                <option value="ALL_AT_ONCE">Google Forms Single Page</option>
                <option value="PER_QUESTION">One Question Per Page</option>
              </select>
            </label>
          </div>
        </div>

        <div className="space-y-4">
          {questions.map((q, idx) => (
            <div key={q.id} className="editorial-card rounded-xl p-6 space-y-4">
              <div className="grid sm:grid-cols-[1fr_220px] gap-3">
                <input
                  required
                  value={q.promptText}
                  onChange={(e) => updateQ(idx, { promptText: e.target.value })}
                  placeholder={`Question ${idx + 1}`}
                  className="rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-2.5 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#B4831D]"
                />
                <select
                  value={q.type}
                  onChange={(e) => updateQ(idx, { type: e.target.value as QuestionType })}
                  className="rounded-lg border border-[var(--border-stone)] bg-white px-3 py-2.5 text-sm"
                >
                  {FORM_QUESTION_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {TYPE_LABELS[t] ?? t}
                    </option>
                  ))}
                </select>
              </div>

              {(q.type === 'MULTIPLE_CHOICE' || q.type === 'CHECKBOXES' || q.type === 'DROPDOWN') && (
                <div className="space-y-2">
                  {q.choices.map((c, cIdx) => (
                    <div key={cIdx} className="flex items-center gap-2">
                      {isQuiz && (
                        <input
                          type="radio"
                          name={`key-${q.id}`}
                          checked={q.correctChoiceIndex === cIdx}
                          onChange={() => updateQ(idx, { correctChoiceIndex: cIdx })}
                          title="Mark as correct answer"
                        />
                      )}
                      <input
                        value={c}
                        onChange={(e) =>
                          updateQ(idx, {
                            choices: q.choices.map((item, j) => (j === cIdx ? e.target.value : item)),
                          })
                        }
                        placeholder={`Option ${cIdx + 1}`}
                        className="flex-1 rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3 py-1.5 text-sm"
                      />
                      {q.choices.length > 2 && (
                        <button
                          type="button"
                          onClick={() =>
                            updateQ(idx, { choices: q.choices.filter((_, j) => j !== cIdx) })
                          }
                          className="text-xs text-[#9B2226] cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  ))}
                  <button
                    type="button"
                    onClick={() => updateQ(idx, { choices: [...q.choices, `Option ${q.choices.length + 1}`] })}
                    className="text-xs text-[#1B4332] hover:underline cursor-pointer"
                  >
                    + Add Option
                  </button>
                </div>
              )}

              {(q.type === 'MULTIPLE_CHOICE_GRID' || q.type === 'CHECKBOX_GRID') && (
                <div className="grid sm:grid-cols-2 gap-4 text-xs">
                  <div className="space-y-1.5">
                    <p className="font-medium">Rows (comma-separated)</p>
                    <input
                      value={q.rows.join(', ')}
                      onChange={(e) => updateQ(idx, { rows: e.target.value.split(',').map((s) => s.trimStart()) })}
                      className="w-full rounded border border-[var(--border-stone)] bg-[#FAF8F4] px-2.5 py-1.5"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <p className="font-medium">Columns (comma-separated)</p>
                    <input
                      value={q.columns.join(', ')}
                      onChange={(e) =>
                        updateQ(idx, { columns: e.target.value.split(',').map((s) => s.trimStart()) })
                      }
                      className="w-full rounded border border-[var(--border-stone)] bg-[#FAF8F4] px-2.5 py-1.5"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t editorial-rule pt-3 text-xs">
                <div className="flex items-center gap-4">
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={q.required}
                      onChange={(e) => updateQ(idx, { required: e.target.checked })}
                    />
                    Required
                  </label>
                  {isQuiz && (
                    <label className="inline-flex items-center gap-1.5">
                      Points:
                      <input
                        type="number"
                        min={0}
                        value={q.points}
                        onChange={(e) => updateQ(idx, { points: Number(e.target.value) || 0 })}
                        className="w-16 rounded border border-[var(--border-stone)] px-2 py-0.5 font-mono-tabular"
                      />
                    </label>
                  )}
                </div>
                {questions.length > 1 && (
                  <button
                    type="button"
                    onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                    className="text-[#9B2226] hover:underline cursor-pointer"
                  >
                    Delete Question
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <ClassicButton
            type="button"
            variant="secondary"
            onClick={() => setQuestions((prev) => [...prev, makeQuestion()])}
          >
            + Add Question
          </ClassicButton>
          <ClassicButton type="submit" variant="primary" size="lg" loading={saving} error={Boolean(error)}>
            Publish Form
          </ClassicButton>
        </div>

        {error && <p className="text-sm text-[#9B2226] font-medium">{error}</p>}
      </form>
    </main>
  );
}
