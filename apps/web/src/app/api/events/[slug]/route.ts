import { NextResponse } from 'next/server';
import { computeElectionTally, getEventBySlug, store } from '@/lib/store';

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug } = await context.params;
  const event = getEventBySlug(slug);
  if (!event) {
    return NextResponse.json({ error: 'Event not found.' }, { status: 404 });
  }

  const sections = store.sections.get(event.id) ?? [];
  const rawQuestions = store.questions.get(event.id) ?? [];
  // Security: Strip answer keys from public event responses
  const publicQuestions = rawQuestions.map(({ answerKeyJson: _stripped, ...rest }) => rest);

  if (event.mode === 'VOTING_MODE') {
    const config = store.electionConfigs.get(event.id) ?? null;
    const candidates = store.candidates.get(event.id) ?? [];
    const tally = computeElectionTally(event.id);
    return NextResponse.json({
      event,
      electionConfig: config,
      candidates,
      tally,
    });
  }

  return NextResponse.json({
    event,
    sections,
    questions: publicQuestions,
  });
}
