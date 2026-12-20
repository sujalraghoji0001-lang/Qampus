import { describe, expect, it } from 'vitest';
import { getTableColumns } from 'drizzle-orm';
import { anonymousBallots, anonymousVoterRoll, knownVotes } from '../schema.js';

describe('Mode 3 Anonymous Voting Schema Invariants', () => {
  it('ensures anonymous_ballots contains ZERO identity, IP, User-Agent, or timestamp columns', () => {
    const cols = Object.keys(getTableColumns(anonymousBallots));
    expect(cols.sort()).toEqual(['eventId', 'id', 'receiptHash', 'selectionsJson']);

    const forbidden = [
      'voterId',
      'voterLabel',
      'accessCodeHash',
      'ipAddress',
      'userAgent',
      'createdAt',
      'updatedAt',
      'castAt',
      'votedAt',
    ];
    for (const f of forbidden) {
      expect(cols).not.toContain(f);
    }
  });

  it('ensures anonymous_voter_roll contains ZERO ballot/choice/receipt references', () => {
    const cols = Object.keys(getTableColumns(anonymousVoterRoll));
    expect(cols).not.toContain('selectionsJson');
    expect(cols).not.toContain('receiptHash');
    expect(cols).not.toContain('ballotId');
  });

  it('ensures known_votes stores normalized identifier for SERIALIZABLE roll-call uniqueness', () => {
    const cols = Object.keys(getTableColumns(knownVotes));
    expect(cols).toContain('normalizedIdentifier');
    expect(cols).toContain('voterName');
    expect(cols).toContain('selectionsJson');
  });
});
