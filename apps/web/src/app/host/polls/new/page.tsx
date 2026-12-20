'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ClassicButton } from '@/components/ClassicButton';

export default function NewPollPage() {
  const router = useRouter();
  const [question, setQuestion] = useState('');
  const [description, setDescription] = useState('');
  const [anonymityMode, setAnonymityMode] = useState<'ANONYMOUS' | 'ANNOUNCED'>('ANONYMOUS');
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [options, setOptions] = useState(['', '']);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handlePublish(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const cleaned = options.map((o) => o.trim()).filter(Boolean);
    if (!question.trim()) {
      setError('Enter your poll question.');
      return;
    }
    if (cleaned.length < 2) {
      setError('Add at least 2 options.');
      return;
    }
    setSaving(true);
    const res = await fetch('/api/polls', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question: question.trim(),
        description: description.trim(),
        anonymityMode,
        allowMultiple,
        options: cleaned,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as { error?: string; poll?: { code: string } };
    setSaving(false);
    if (!res.ok || !data.poll) {
      setError(data.error ?? 'Could not create poll.');
      return;
    }
    router.push(`/host/polls/${data.poll.code}`);
  }

  return (
    <main className="max-w-2xl mx-auto px-5 py-8 sm:px-10">
      <div className="mb-6 flex items-center justify-between border-b editorial-rule pb-4">
        <div>
          <p className="font-mono-tabular text-xs uppercase tracking-wider text-[#9B2226]">
            Voting (Anonymous / Announced)
          </p>
          <h1 className="font-display text-3xl sm:text-4xl">Create a Poll</h1>
        </div>
        <Link href="/host">
          <ClassicButton variant="secondary" size="sm">
            ← Host Dashboard
          </ClassicButton>
        </Link>
      </div>

      <form onSubmit={handlePublish} className="editorial-card rounded-xl p-6 space-y-5">
        <div>
          <label htmlFor="poll-q" className="block text-sm font-medium mb-1">
            Poll Question
          </label>
          <input
            id="poll-q"
            required
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask a question"
            className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-[#B4831D]"
          />
        </div>

        <div>
          <label htmlFor="poll-desc" className="block text-sm font-medium mb-1">
            Description (Optional)
          </label>
          <input
            id="poll-desc"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Optional context"
            className="w-full rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-4 py-2 text-sm"
          />
        </div>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="poll-mode" className="block text-xs font-medium mb-1">
              Voting Privacy
            </label>
            <select
              id="poll-mode"
              value={anonymityMode}
              onChange={(e) => setAnonymityMode(e.target.value as 'ANONYMOUS' | 'ANNOUNCED')}
              className="w-full rounded-lg border border-[var(--border-stone)] bg-white px-3 py-2 text-sm"
            >
              <option value="ANONYMOUS">Anonymous (Secret Ballot)</option>
              <option value="ANNOUNCED">Announced (Show Voter Names)</option>
            </select>
          </div>
          <label className="flex items-center gap-2 text-sm pt-5 cursor-pointer">
            <input
              type="checkbox"
              checked={allowMultiple}
              onChange={(e) => setAllowMultiple(e.target.checked)}
            />
            Allow multiple answers
          </label>
        </div>

        <div className="space-y-2.5">
          <p className="text-sm font-medium">Options</p>
          {options.map((opt, idx) => (
            <div key={idx} className="flex items-center gap-2">
              <input
                value={opt}
                onChange={(e) =>
                  setOptions((prev) => prev.map((item, j) => (j === idx ? e.target.value : item)))
                }
                placeholder={`Option ${idx + 1}`}
                className="flex-1 rounded-lg border border-[var(--border-stone)] bg-[#FAF8F4] px-3.5 py-2 text-sm"
              />
              {options.length > 2 && (
                <button
                  type="button"
                  onClick={() => setOptions((prev) => prev.filter((_, j) => j !== idx))}
                  className="text-xs text-[#9B2226] cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>
          ))}
          {options.length < 12 && (
            <button
              type="button"
              onClick={() => setOptions((prev) => [...prev, ''])}
              className="text-xs text-[#1B4332] hover:underline cursor-pointer"
            >
              + Add Option
            </button>
          )}
        </div>

        {error && <p className="text-sm text-[#9B2226] font-medium">{error}</p>}

        <ClassicButton type="submit" variant="crimson" size="lg" loading={saving} error={Boolean(error)} className="w-full">
          Launch Poll
        </ClassicButton>
      </form>
    </main>
  );
}
