import { NextResponse } from 'next/server';
import { QuestionDefinitionSchema } from '@quiz/shared';
import { z } from 'zod';
import { getAuthenticatedHost } from '@/lib/host-auth';
import { appendHostAuditLog } from '@/lib/host-logs';
import { createForm, listForms } from '@/lib/platform-store';

const CreateFormSchema = z.object({
  title: z.string().trim().min(2, 'Enter a form title.').max(140),
  description: z.string().max(600).optional().default(''),
  isQuiz: z.boolean().optional().default(false),
  viewMode: z.enum(['PER_QUESTION', 'ALL_AT_ONCE']).optional().default('ALL_AT_ONCE'),
  questions: z.array(QuestionDefinitionSchema).min(1, 'Add at least 1 question.'),
});

export async function GET() {
  const forms = listForms().map((f) => ({
    id: f.id,
    title: f.title,
    description: f.description,
    code: f.code,
    acceptResponses: f.acceptResponses,
    isQuiz: f.isQuiz,
    questionCount: f.questions.length,
    submissionCount: f.submissions.length,
    createdAt: f.createdAt,
  }));
  return NextResponse.json({ forms });
}

export async function POST(request: Request) {
  const host = await getAuthenticatedHost();
  if (!host) return NextResponse.json({ error: 'Google host login required.' }, { status: 401 });

  const body = await request.json().catch(() => null);
  const parsed = CreateFormSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid form payload.' },
      { status: 400 }
    );
  }
  const form = createForm({
    hostId: host.id,
    title: parsed.data.title,
    description: parsed.data.description,
    isQuiz: parsed.data.isQuiz,
    viewMode: parsed.data.viewMode,
    questions: parsed.data.questions,
  });
  appendHostAuditLog({
    hostId: host.id,
    hostEmail: host.email,
    action: 'FORM_CREATED',
    resourceType: 'FORM',
    resourceCode: form.code,
    summary: `Created form "${form.title}" (${form.code})`,
    metadata: { questionCount: form.questions.length },
  });
  return NextResponse.json({ ok: true, form }, { status: 201 });
}
