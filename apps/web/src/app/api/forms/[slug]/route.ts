import { NextResponse } from 'next/server';
import { getAuthenticatedHost, getAuthenticatedHostId } from '@/lib/host-auth';
import { appendHostAuditLog } from '@/lib/host-logs';
import { getFormByCode } from '@/lib/platform-store';

export async function GET(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug: code } = await context.params;
  const form = getFormByCode(code);
  if (!form) return NextResponse.json({ error: 'Form not found.' }, { status: 404 });

  const url = new URL(request.url);
  const wantsHost = url.searchParams.get('role') === 'host';
  const hostId = wantsHost ? await getAuthenticatedHostId() : null;
  const includeHost = Boolean(wantsHost && hostId);

  const questions = includeHost
    ? form.questions
    : form.questions.map(({ answerKeyJson: _k, ...rest }) => rest);

  return NextResponse.json({
    form: {
      id: form.id,
      title: form.title,
      description: form.description,
      code: form.code,
      acceptResponses: form.acceptResponses,
      isQuiz: form.isQuiz,
      viewMode: form.viewMode,
      sections: form.sections,
      questions,
      submissionCount: form.submissions.length,
      ...(includeHost ? { submissions: form.submissions } : {}),
    },
  });
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const host = await getAuthenticatedHost();
  if (!host) return NextResponse.json({ error: 'Google host login required.' }, { status: 401 });
  const { slug: code } = await context.params;
  const form = getFormByCode(code);
  if (!form) return NextResponse.json({ error: 'Form not found.' }, { status: 404 });

  const body = (await request.json().catch(() => ({}))) as { acceptResponses?: boolean };
  if (typeof body.acceptResponses === 'boolean') {
    form.acceptResponses = body.acceptResponses;
    form.updatedAt = new Date().toISOString();
    appendHostAuditLog({
      hostId: host.id,
      hostEmail: host.email,
      action: 'FORM_UPDATED',
      resourceType: 'FORM',
      resourceCode: form.code,
      summary: `${form.acceptResponses ? 'Resumed' : 'Paused'} responses on form ${form.code}`,
      metadata: { acceptResponses: form.acceptResponses },
    });
  }
  return NextResponse.json({ ok: true, acceptResponses: form.acceptResponses });
}
