'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import type { QuestionDefinition } from '@quiz/shared';
import { ClassicButton, ClassicLinkButton } from '@/components/ClassicButton';

interface FormSubmission {
  id: string;
  respondentName: string | null;
  respondentEmail: string | null;
  answersJson: Record<string, unknown>;
  autoScore: number | null;
  maxAutoScore: number | null;
  gradingStatus: string;
  submittedAt: string;
}

interface HostForm {
  id: string;
  title: string;
  description: string;
  code: string;
  acceptResponses: boolean;
  isQuiz: boolean;
  questions: QuestionDefinition[];
  submissions: FormSubmission[];
}

function formatAnswerValue(q: QuestionDefinition, raw: unknown): string {
  if (raw === undefined || raw === null || raw === '') return '—';
  if (Array.isArray(raw)) {
    const map = new Map((q.optionsJson?.choices ?? []).map((c) => [c.id, c.label]));
    return raw.map((v) => map.get(String(v)) ?? String(v)).join(', ');
  }
  if (typeof raw === 'object') {
    const obj = raw as Record<string, unknown>;
    if (obj.originalDisplayName) return String(obj.originalDisplayName);
    return JSON.stringify(raw);
  }
  const choice = (q.optionsJson?.choices ?? []).find((c) => c.id === String(raw));
  return choice ? choice.label : String(raw);
}

export default function HostFormResponsesPage() {
  const params = useParams<{ code: string }>();
  const code = (params.code ?? '').toUpperCase();
  const [form, setForm] = useState<HostForm | null>(null);
  const [tab, setTab] = useState<'SUMMARY' | 'QUESTIONS' | 'INDIVIDUAL'>('SUMMARY');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!code) return;
    fetch(`/api/forms/${encodeURIComponent(code)}?role=host`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.form) setForm(d.form as HostForm);
      });

    const es = new EventSource(`/api/forms/${encodeURIComponent(code)}/stream`);
    es.onmessage = (ev) => {
      try {
        const d = JSON.parse(ev.data) as { submissions?: FormSubmission[] };
        if (d.submissions) {
          setForm((prev) => (prev ? { ...prev, submissions: d.submissions! } : prev));
        }
      } catch {
        // ignore
      }
    };
    return () => es.close();
  }, [code]);

  async function toggleAccept() {
    if (!form) return;
    const res = await fetch(`/api/forms/${encodeURIComponent(code)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acceptResponses: !form.acceptResponses }),
    });
    if (res.ok) {
      const d = (await res.json()) as { acceptResponses: boolean };
      setForm({ ...form, acceptResponses: d.acceptResponses });
    }
  }

  function exportCsv() {
    if (!form) return;
    const headers = ['Submitted At', 'Respondent', ...form.questions.map((q) => q.promptText)];
    const rows = form.submissions.map((sub) => [
      sub.submittedAt,
      sub.respondentName ?? '',
      ...form.questions.map((q) => formatAnswerValue(q, sub.answersJson[q.id])),
    ]);
    const csv = [headers, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `form-${form.code}-responses.csv`;
    a.click();
  }

  if (!form) {
    return (
      <main className="max-w-4xl mx-auto px-5 py-16 text-center text-sm text-[var(--ink-secondary)]">
        Loading form responses...
      </main>
    );
  }

  return (
    <div className="max-w-5xl mx-auto px-5 py-8 sm:px-10 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b editorial-rule pb-5">
        <div>
          <p className="font-mono-tabular text-xs uppercase tracking-wider text-[var(--accent-brass-text)]">
            Form Responses
          </p>
          <h1 className="font-display text-3xl sm:text-4xl">{form.title}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="rounded-lg border-2 border-[#B4831D] bg-white px-4 py-1.5 text-center">
            <p className="text-[10px] uppercase tracking-widest text-[var(--ink-secondary)]">Form Code</p>
            <p className="font-mono-tabular text-xl font-bold">{form.code}</p>
          </div>
          <ClassicButton
            variant="secondary"
            size="sm"
            onClick={() => {
              navigator.clipboard?.writeText(`${window.location.origin}/form/${form.code}`);
              setCopied(true);
              setTimeout(() => setCopied(false), 1800);
            }}
          >
            {copied ? 'Link Copied!' : 'Copy Link'}
          </ClassicButton>
          <ClassicButton variant="secondary" size="sm" onClick={toggleAccept}>
            {form.acceptResponses ? 'Pause Responses' : 'Resume Responses'}
          </ClassicButton>
          <ClassicButton variant="primary" size="sm" onClick={exportCsv}>
            Export CSV
          </ClassicButton>
          <ClassicLinkButton href="/host" variant="ghost" size="sm">
            ← Dashboard
          </ClassicLinkButton>
        </div>
      </header>
      <main id="main-content" className="space-y-6">

      <div className="flex items-center justify-between flex-wrap gap-3">
        <div className="flex gap-2">
          {(['SUMMARY', 'QUESTIONS', 'INDIVIDUAL'] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => setTab(t)}
              className={`min-h-[44px] px-4 py-2 rounded-lg text-xs font-mono-tabular cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#B4831D] ${
                tab === t
                  ? 'bg-[#1B4332] text-[#FAF8F4]'
                  : 'border border-[var(--border-stone)] bg-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
        <p className="font-mono-tabular text-sm">
          <strong>{form.submissions.length}</strong> recorded response(s) · Open{' '}
          <Link href={`/form/${form.code}`} className="underline text-[#1B4332]">
            /form/{form.code}
          </Link>
        </p>
      </div>

      {form.submissions.length === 0 ? (
        <div className="editorial-card rounded-xl p-8 text-center text-sm text-[var(--ink-secondary)]">
          No responses yet. Share the code <strong className="font-mono-tabular">{form.code}</strong> and answers will pop up here right away.
        </div>
      ) : tab === 'SUMMARY' ? (
        <div className="space-y-4">
          {form.questions.map((q) => {
            const answers = form.submissions.map((s) => s.answersJson[q.id]).filter((v) => v !== undefined && v !== '');
            const counts: Record<string, number> = {};
            for (const val of answers) {
              const list = Array.isArray(val) ? val : [val];
              for (const item of list) {
                const key = String(item);
                counts[key] = (counts[key] ?? 0) + 1;
              }
            }
            const choiceMap = new Map((q.optionsJson?.choices ?? []).map((c) => [c.id, c.label]));
            return (
              <div key={q.id} className="editorial-card rounded-xl p-6 space-y-3">
                <div className="flex justify-between gap-2">
                  <h2 className="font-display text-xl">{q.promptText}</h2>
                  <span className="font-mono-tabular text-xs text-[var(--ink-secondary)]">
                    {answers.length} response(s)
                  </span>
                </div>
                <div className="space-y-2">
                  {Object.entries(counts).map(([k, count]) => {
                    const pct = answers.length > 0 ? Math.round((count / answers.length) * 100) : 0;
                    return (
                      <div key={k} className="space-y-1">
                        <div className="flex justify-between text-xs">
                          <span>{choiceMap.get(k) ?? k}</span>
                          <span className="font-mono-tabular">
                            {count} ({pct}%)
                          </span>
                        </div>
                        <div
                          className="h-2 rounded-full bg-[#E2DDD3] overflow-hidden"
                          role="progressbar"
                          aria-valuenow={pct}
                          aria-valuemin={0}
                          aria-valuemax={100}
                        >
                          <div
                            className="h-full w-full origin-left bg-[#1B4332] transition-transform duration-300 motion-reduce:transition-none"
                            style={{ transform: `scaleX(${Math.max(0, Math.min(1, pct / 100))})` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : tab === 'QUESTIONS' ? (
        <div className="space-y-4">
          {form.questions.map((q) => (
            <div key={q.id} className="editorial-card rounded-xl p-6 space-y-2">
              <h2 className="font-display text-xl">{q.promptText}</h2>
              {form.submissions.map((sub, i) => (
                <div key={sub.id} className="text-sm border-t editorial-rule pt-2 flex justify-between gap-3">
                  <span>{formatAnswerValue(q, sub.answersJson[q.id])}</span>
                  <span className="font-mono-tabular text-[11px] text-[var(--ink-secondary)]">
                    #{i + 1} · {new Date(sub.submittedAt).toLocaleTimeString()}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-4">
          {form.submissions.map((sub, i) => (
            <div key={sub.id} className="editorial-card rounded-xl p-6 space-y-2">
              <div className="flex justify-between border-b editorial-rule pb-2">
                <h2 className="font-display text-xl">
                  Response #{i + 1} {sub.respondentName ? `— ${sub.respondentName}` : ''}
                </h2>
                <span className="font-mono-tabular text-xs text-[var(--ink-secondary)]">
                  {new Date(sub.submittedAt).toLocaleString()}
                  {sub.autoScore !== null ? ` · Score: ${sub.autoScore}/${sub.maxAutoScore}` : ''}
                </span>
              </div>
              {form.questions.map((q) => (
                <div key={q.id} className="text-sm py-1">
                  <p className="text-xs text-[var(--ink-secondary)]">{q.promptText}</p>
                  <p className="font-medium">{formatAnswerValue(q, sub.answersJson[q.id])}</p>
                </div>
              ))}
            </div>
          ))}
        </div>
      )}
      </main>
    </div>
  );
}
