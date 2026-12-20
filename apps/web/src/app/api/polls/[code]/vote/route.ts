import { NextResponse } from 'next/server';
import { z } from 'zod';
import { castPollVote } from '@/lib/platform-store';

const VoteSchema = z.object({
  voterToken: z.string().min(4),
  voterName: z.string().max(50).optional(),
  optionIds: z.array(z.string().min(1)).min(1, 'Select at least one option.'),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const body = await request.json().catch(() => null);
  const parsed = VoteSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Invalid vote.' },
      { status: 400 }
    );
  }
  const res = castPollVote(code, parsed.data);
  if (!res.ok) return NextResponse.json({ error: res.error }, { status: 409 });

  return NextResponse.json({
    ok: true,
    poll: res.snapshot,
    receiptHash: res.receiptHash ?? null,
  });
}
