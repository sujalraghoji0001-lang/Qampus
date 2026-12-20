import { NextResponse } from 'next/server';
import { validateQuestionAnswer } from '@quiz/shared';
import { getFormByCode, recordFormSubmission } from '@/lib/platform-store';

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug: code } = await context.params;
  const form = getFormByCode(code);
  if (!form) return NextResponse.json({ error: 'Form not found.' }, { status: 404 });
  if (!form.acceptResponses) {
    return NextResponse.json({ error: 'This form is no longer accepting responses.' }, { status: 403 });
  }

  const body = (await request.json().catch(() => null)) as {
    answers?: Record<string, unknown>;
    respondentName?: string;
    respondentEmail?: string;
  } | null;

  if (!body?.answers || typeof body.answers !== 'object') {
    return NextResponse.json({ error: 'Invalid submission payload.' }, { status: 400 });
  }

  const fieldErrors: Record<string, string> = {};
  for (const q of form.questions) {
    const res = validateQuestionAnswer(q, body.answers[q.id]);
    if (!res.valid && res.error) fieldErrors[q.id] = res.error;
  }
  if (Object.keys(fieldErrors).length > 0) {
    return NextResponse.json(
      { error: Object.values(fieldErrors)[0] ?? 'Please fix highlighted fields.', fieldErrors },
      { status: 422 }
    );
  }

  const saved = recordFormSubmission(code, {
    respondentName: body.respondentName ?? null,
    respondentEmail: body.respondentEmail ?? null,
    answers: body.answers,
  });
  if (!saved.ok) return NextResponse.json({ error: saved.error }, { status: 400 });

  return NextResponse.json({
    ok: true,
    submissionId: saved.submission.id,
    autoScore: saved.submission.autoScore,
    maxAutoScore: saved.submission.maxAutoScore,
    gradingStatus: saved.submission.gradingStatus,
    confirmationMessage: 'Your response has been recorded on the server.',
  });
}
