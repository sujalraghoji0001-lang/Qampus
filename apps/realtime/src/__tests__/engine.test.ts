import { describe, expect, it } from 'vitest';
import {
  buildQuestionResult,
  createArenaSession,
  prepareNextQuestion,
  recordIntegrityEvent,
  submitParticipantAnswer,
  toPublicQuestion,
  upsertParticipant,
} from '../engine.js';

describe('Mode 1 Real-Time Arena Engine', () => {
  it('enforces answer secrecy, rejects late/duplicate submissions, and ranks fastest correct #1', () => {
    const session = createArenaSession({
      eventId: 'evt-1',
      customTitle: 'Science Bowl',
      joinCode: 'SCI123',
      questions: [
        {
          id: 'q1',
          promptText: '2 + 2 = ?',
          type: 'LIVE_MCQ',
          options: [
            { id: 'a', label: '3' },
            { id: 'b', label: '4' },
          ],
          correctOptionIds: ['b'],
          timeLimitSeconds: 10,
        },
      ],
    });

    upsertParticipant(session, 'p1', 'Alice');
    upsertParticipant(session, 'p2', 'Bob');
    upsertParticipant(session, 'p3', 'Carol');

    // Public question must NEVER leak correctOptionIds
    const pub = toPublicQuestion(session, 0);
    expect(pub).not.toHaveProperty('correctOptionIds');

    const prep = prepareNextQuestion(session, 1000, 0)!;
    session.state = 'QUESTION_ACTIVE';

    // Alice answers in 2500ms (correct)
    const r1 = submitParticipantAnswer(session, 'p1', 'q1', 'b', prep.questionStartedAtServerMs + 2500);
    expect(r1.ok).toBe(true);
    expect(r1.responseTimeMs).toBe(2500);

    // Duplicate lock rejection
    const dup = submitParticipantAnswer(session, 'p1', 'q1', 'a', prep.questionStartedAtServerMs + 3000);
    expect(dup.ok).toBe(false);
    expect(dup.reason).toBe('DUPLICATE');

    // Bob answers in 1200ms (correct, faster!)
    const r2 = submitParticipantAnswer(session, 'p2', 'q1', 'b', prep.questionStartedAtServerMs + 1200);
    expect(r2.ok).toBe(true);

    // Carol submits after 150ms grace buffer -> rejected
    const late = submitParticipantAnswer(session, 'p3', 'q1', 'b', prep.questionEndsAtServerMs + 200);
    expect(late.ok).toBe(false);
    expect(late.reason).toBe('LATE');

    const result = buildQuestionResult(session)!;
    expect(result.roundRanking.map((r) => r.participantId)).toEqual(['p2', 'p1']);
    expect(result.leaderboard[0]?.participantId).toBe('p2');

    // Non-punitive integrity telemetry
    const alert = recordIntegrityEvent(session, 'p1', 'WINDOW_BLUR', new Date().toISOString());
    expect(alert?.totalFlags).toBe(1);
  });
});
