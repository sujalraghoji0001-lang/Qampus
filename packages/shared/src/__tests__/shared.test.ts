import { describe, expect, it } from 'vitest';
import {
  autoGradeFormSubmission,
  calculateSpeedWeightedPoints,
  computeActivePath,
  computeClockSyncSample,
  fisherYatesShuffle,
  guardStepDeepLink,
  isSafeRegexPattern,
  pruneStaleBranchAnswers,
  rankLeaderboard,
  rankQuestionResults,
  selectBestClockOffset,
  tallyRankedChoiceIrv,
  validateQuestionAnswer,
  verifyFileMagicBytes,
} from '../index.js';

describe('Mode 1 clock sync & speed ranking', () => {
  it('picks lowest-RTT sample for NTP-style clock offset', () => {
    const s1 = computeClockSyncSample(1000, 1080, 1100); // rtt 100
    const s2 = computeClockSyncSample(2000, 2050, 2020); // rtt 20, offset = 2050 - 2010 = 40
    const s3 = computeClockSyncSample(3000, 3090, 3080); // rtt 80
    expect(selectBestClockOffset([s1, s2, s3])).toBe(40);
  });

  it('ranks lowest-time correct answer #1 in Mode A and Mode B', () => {
    const round = rankQuestionResults([
      { participantId: 'p1', displayName: 'Slow', isCorrect: true, responseTimeMs: 2500, pointsAwarded: 750, optionId: 'a' },
      { participantId: 'p2', displayName: 'Fast', isCorrect: true, responseTimeMs: 1200, pointsAwarded: 880, optionId: 'a' },
      { participantId: 'p3', displayName: 'Wrong', isCorrect: false, responseTimeMs: 500, pointsAwarded: 0, optionId: 'b' },
    ]);
    expect(round.map((r) => r.participantId)).toEqual(['p2', 'p1', 'p3']);

    const fastPts = calculateSpeedWeightedPoints(true, 1200, 10);
    const slowPts = calculateSpeedWeightedPoints(true, 2500, 10);
    expect(fastPts).toBeGreaterThan(slowPts);
    expect(calculateSpeedWeightedPoints(false, 500, 10)).toBe(0);

    const lb = rankLeaderboard(
      [
        { participantId: 'a', displayName: 'A', totalCorrect: 2, totalCorrectTimeMs: 4000, totalScore: 1600, integrityFlagsCount: 0, accessibleOverride: false, connected: true },
        { participantId: 'b', displayName: 'B', totalCorrect: 2, totalCorrectTimeMs: 2900, totalScore: 1710, integrityFlagsCount: 0, accessibleOverride: false, connected: true },
      ],
      'ACCURACY_LOWEST_TIME'
    );
    expect(lb[0]?.participantId).toBe('b');
  });
});

describe('Mode 2 validation, ReDoS guard, branching & file magic bytes', () => {
  it('blocks unsafe nested quantifier regex patterns', () => {
    expect(isSafeRegexPattern('(a+)+$')).toBe(false);
    expect(isSafeRegexPattern('^[A-Z]{2}-\\d{4}$')).toBe(true);
  });

  it('prunes stale branch answers and guards unreachable deep links', () => {
    const sections = [
      { id: 's1', orderIndex: 0, title: 'Intro', defaultNextSectionId: null },
      { id: 's2', orderIndex: 1, title: 'Track A', defaultNextSectionId: 'SUBMIT' },
      { id: 's3', orderIndex: 2, title: 'Track B', defaultNextSectionId: 'SUBMIT' },
    ];
    const questions = [
      {
        id: 'q1',
        sectionId: 's1',
        orderIndex: 0,
        type: 'MULTIPLE_CHOICE' as const,
        promptText: 'Pick track',
        required: true,
        points: 0,
        optionsJson: { choices: [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }] },
        branchingJson: { a: 's2', b: 's3' },
      },
      { id: 'q2', sectionId: 's2', orderIndex: 1, type: 'SHORT_ANSWER' as const, promptText: 'A detail', required: false, points: 0 },
      { id: 'q3', sectionId: 's3', orderIndex: 2, type: 'SHORT_ANSWER' as const, promptText: 'B detail', required: false, points: 0 },
    ];
    const answers = { q1: 'b', q2: 'stale answer from A', q3: 'kept B answer' };
    const path = computeActivePath(sections, questions, answers, 'PER_QUESTION');
    expect(path).toEqual(['q1', 'q3']);
    const pruned = pruneStaleBranchAnswers(sections, questions, answers);
    expect(pruned).toEqual({ q1: 'b', q3: 'kept B answer' });
    expect(guardStepDeepLink('q2', path)).toBe('q3');
  });

  it('rejects disguised SVG/PHP uploads via magic-byte inspection', () => {
    const svg = new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    expect(verifyFileMagicBytes('photo.png', svg, ['IMAGE']).allowed).toBe(false);

    const php = new TextEncoder().encode('<?php system($_GET["c"]); ?>');
    expect(verifyFileMagicBytes('doc.php', php, ['TEXT']).allowed).toBe(false);

    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
    const ok = verifyFileMagicBytes('avatar.png', png, ['IMAGE']);
    expect(ok.allowed).toBe(true);
    expect(ok.verifiedMimeType).toBe('image/png');
  });

  it('auto-grades short answer and checkbox questions', () => {
    const grade = autoGradeFormSubmission(
      [
        {
          id: 'q1',
          orderIndex: 0,
          type: 'SHORT_ANSWER',
          promptText: 'Capital of France?',
          required: true,
          points: 10,
          answerKeyJson: { correctValues: ['Paris'] },
        },
        {
          id: 'q2',
          orderIndex: 1,
          type: 'CHECKBOXES',
          promptText: 'Primes?',
          required: true,
          points: 20,
          answerKeyJson: { correctOptionIds: ['2', '3'] },
        },
      ],
      { q1: '  paris ', q2: ['3', '2'] }
    );
    expect(grade.autoScore).toBe(30);
    expect(grade.maxAutoScore).toBe(30);
  });

  it('validates custom regex & checkbox rules', () => {
    const res = validateQuestionAnswer(
      {
        id: 'q1',
        orderIndex: 0,
        type: 'CHECKBOXES',
        promptText: 'Pick 2',
        required: true,
        points: 0,
        validationJson: { category: 'CHECKBOX_COUNT', operator: 'SELECT_EXACTLY', value: 2, customError: 'Pick exactly two.' },
      },
      ['a']
    );
    expect(res.valid).toBe(false);
    expect(res.error).toBe('Pick exactly two.');
  });
});

describe('Mode 3 voting helpers', () => {
  it('computes IRV winner and shuffles ballots without losing elements', () => {
    const shuffled = fisherYatesShuffle([1, 2, 3, 4, 5]);
    expect(shuffled.sort()).toEqual([1, 2, 3, 4, 5]);

    const irv = tallyRankedChoiceIrv(
      ['alice', 'bob', 'carol'],
      [
        ['alice', 'bob', 'carol'],
        ['bob', 'alice', 'carol'],
        ['carol', 'alice', 'bob'],
        ['alice', 'carol', 'bob'],
        ['carol', 'bob', 'alice'],
      ]
    );
    // Round 1: alice 2, carol 2, bob 1 -> bob eliminated -> alice gets bob's vote (3 > 2.5)
    expect(irv.winner).toBe('alice');
    expect(irv.rounds.length).toBe(2);
  });
});
