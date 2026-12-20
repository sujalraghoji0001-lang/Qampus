import Fastify from 'fastify';
import cors from '@fastify/cors';
import { Server } from 'socket.io';
import type { ClientToServerEvents, ServerToClientEvents } from '@quiz/shared';
import { PRE_QUESTION_LOADER_MS, rankLeaderboard } from '@quiz/shared';
import { verifyGuestToken, verifyHostOneTimeToken, type SocketAuthIdentity } from './auth.js';
import {
  buildQuestionResult,
  clearSessionTimers,
  createArenaSession,
  prepareNextQuestion,
  recordIntegrityEvent,
  submitParticipantAnswer,
  toPublicQuestion,
  upsertParticipant,
  type ArenaSession,
} from './engine.js';

const PORT = Number(process.env.REALTIME_PORT ?? 4000);
const TRUSTED_ORIGINS = (process.env.TRUSTED_ORIGINS ?? 'http://localhost:3000')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);
const GUEST_SECRET = process.env.GUEST_SESSION_SECRET ?? 'dev-guest-session-secret-change-me';
const AUTH_BASE_URL = process.env.BETTER_AUTH_URL ?? 'http://localhost:3000';

/**
 * Optional Redis adapter interface hook for horizontal scaling.
 * Defaults cleanly to single-node local execution when REDIS_URL is unset.
 */
async function configureOptionalRedisAdapter(_io: Server) {
  const redisUrl = process.env.REDIS_URL;
  if (!redisUrl) {
    return { mode: 'single-node-local' as const };
  }
  return { mode: 'redis-configured' as const, redisUrl };
}

const sessions = new Map<string, ArenaSession>();

function getOrCreateDemoSession(eventId: string): ArenaSession {
  const existing = sessions.get(eventId);
  if (existing) return existing;

  const created = createArenaSession({
    eventId,
    customTitle: 'Heritage Academic Quiz Arena',
    joinCode: 'ARCH26',
    scoringMode: 'ACCURACY_LOWEST_TIME',
    canvasTextShield: false,
    questions: [
      {
        id: 'q-1',
        promptText: 'Which PostgreSQL isolation level guarantees strict one-person-one-vote consistency?',
        type: 'LIVE_MCQ',
        options: [
          { id: 'a', label: 'READ UNCOMMITTED' },
          { id: 'b', label: 'READ COMMITTED' },
          { id: 'c', label: 'SERIALIZABLE' },
          { id: 'd', label: 'REPEATABLE READ' },
        ],
        correctOptionIds: ['c'],
        timeLimitSeconds: 18,
      },
      {
        id: 'q-2',
        promptText: 'True or False: Pure web browsers can block OS-level hardware screenshots via JavaScript.',
        type: 'LIVE_TRUE_FALSE',
        options: [
          { id: 'true', label: 'True' },
          { id: 'false', label: 'False' },
        ],
        correctOptionIds: ['false'],
        timeLimitSeconds: 14,
      },
      {
        id: 'q-3',
        promptText: 'Which algorithm shuffles staged anonymous ballots to defeat heap-order correlation?',
        type: 'LIVE_MCQ',
        options: [
          { id: 'a', label: 'Bubble Sort' },
          { id: 'b', label: 'Fisher-Yates Shuffle' },
          { id: 'c', label: 'Binary Search' },
          { id: 'd', label: 'Round-Robin Index' },
        ],
        correctOptionIds: ['b'],
        timeLimitSeconds: 18,
      },
    ],
  });
  sessions.set(eventId, created);
  return created;
}

async function start() {
  const fastify = Fastify({ logger: true });
  await fastify.register(cors, {
    origin: TRUSTED_ORIGINS,
    credentials: true,
  });

  fastify.get('/health', async () => ({
    status: 'ok',
    service: 'quiz-realtime',
    sessionsActive: sessions.size,
    timestamp: new Date().toISOString(),
  }));

  const io = new Server<ClientToServerEvents, ServerToClientEvents>(fastify.server, {
    cors: { origin: TRUSTED_ORIGINS, credentials: true },
  });

  const adapterInfo = await configureOptionalRedisAdapter(io);
  fastify.log.info({ adapterInfo }, 'Socket.IO adapter initialized');

  fastify.post('/internal/turnout', async (request, reply) => {
    const body = request.body as { eventId: string; count: number; totalEligible: number | null };
    if (!body?.eventId) return reply.code(400).send({ error: 'Missing eventId' });
    io.to(`event:${body.eventId}`).emit('turnout:update', {
      eventId: body.eventId,
      count: body.count,
      totalEligible: body.totalEligible ?? null,
    });
    return { ok: true };
  });

  io.use(async (socket, next) => {
    const auth = socket.handshake.auth as {
      role?: 'HOST' | 'PARTICIPANT';
      eventId?: string;
      oneTimeToken?: string;
      guestToken?: string;
      devHostBypass?: boolean;
    };

    if (!auth?.eventId) {
      return next(new Error('Missing eventId'));
    }

    if (auth.role === 'HOST') {
      if (auth.oneTimeToken) {
        const host = await verifyHostOneTimeToken(auth.oneTimeToken, AUTH_BASE_URL);
        if (!host) return next(new Error('Invalid host one-time token'));
        (socket.data as { identity: SocketAuthIdentity }).identity = {
          role: 'HOST',
          eventId: auth.eventId,
          userId: host.userId,
        };
        return next();
      }
      if (process.env.NODE_ENV !== 'production' && auth.devHostBypass) {
        (socket.data as { identity: SocketAuthIdentity }).identity = {
          role: 'HOST',
          eventId: auth.eventId,
          userId: 'dev-host',
        };
        return next();
      }
      return next(new Error('Host authentication required'));
    }

    if (auth.guestToken) {
      const payload = verifyGuestToken(auth.guestToken, GUEST_SECRET);
      if (!payload || payload.eventId !== auth.eventId) {
        return next(new Error('Invalid participant guest token'));
      }
      (socket.data as { identity: SocketAuthIdentity }).identity = {
        role: 'PARTICIPANT',
        eventId: auth.eventId,
        participant: payload,
      };
      return next();
    }

    return next(new Error('Authentication token required'));
  });

  const emitFullState = (session: ArenaSession) => {
    io.to(`event:${session.eventId}`).emit('session:state', {
      state: session.state,
      eventId: session.eventId,
      customTitle: session.customTitle,
      joinCode: session.joinCode,
      currentQuestionIndex: session.currentQuestionIndex,
      totalQuestions: session.questions.length,
      questionStartedAtServerMs: session.questionStartedAtServerMs,
      questionEndsAtServerMs: session.questionEndsAtServerMs,
      scoringMode: session.scoringMode,
      canvasTextShield: session.canvasTextShield,
      participants: [...session.participants.values()],
      question:
        session.state === 'QUESTION_ACTIVE'
          ? toPublicQuestion(session, session.currentQuestionIndex)
          : null,
    });
  };

  const lockAndReveal = (session: ArenaSession) => {
    clearSessionTimers(session);
    session.state = 'QUESTION_LOCKED';
    const q = session.questions[session.currentQuestionIndex];
    if (q) {
      const connected = [...session.participants.values()].filter((p) => p.connected);
      const lockedCount = connected.filter((p) =>
        session.lockedResponses.has(`${q.id}:${p.participantId}`)
      ).length;
      io.to(`event:${session.eventId}`).emit('question:locked', {
        questionId: q.id,
        lockedCount,
        totalConnected: connected.length,
      });
    }

    const result = buildQuestionResult(session);
    if (result) {
      session.state = 'QUESTION_RESULT_LEADERBOARD';
      io.to(`event:${session.eventId}`).emit('question:result', result);
    }
  };

  const launchQuestion = (session: ArenaSession, index: number) => {
    const prep = prepareNextQuestion(session, Date.now(), index);
    if (!prep) {
      io.to(`event:${session.eventId}`).emit('session:final', {
        leaderboard: rankLeaderboard([...session.participants.values()], session.scoringMode),
        scoringMode: session.scoringMode,
      });
      return;
    }

    io.to(`event:${session.eventId}`).emit('question:prepare', {
      questionIndex: index,
      totalQuestions: session.questions.length,
      questionStartedAtServerMs: prep.questionStartedAtServerMs,
      questionEndsAtServerMs: prep.questionEndsAtServerMs,
    });

    session.timers.startTimer = setTimeout(() => {
      session.state = 'QUESTION_ACTIVE';
      const pub = toPublicQuestion(session, index);
      if (pub) {
        io.to(`event:${session.eventId}`).emit('question:start', {
          question: pub,
          questionStartedAtServerMs: prep.questionStartedAtServerMs,
          questionEndsAtServerMs: prep.questionEndsAtServerMs,
        });
      }
      const durationMs = Math.max(1000, prep.questionEndsAtServerMs - prep.questionStartedAtServerMs);
      session.timers.endTimer = setTimeout(() => lockAndReveal(session), durationMs);
    }, PRE_QUESTION_LOADER_MS);
  };

  io.on('connection', (socket) => {
    const identity = (socket.data as { identity: SocketAuthIdentity }).identity;
    const room = `event:${identity.eventId}`;
    const hostRoom = `host:${identity.eventId}`;
    socket.join(room);

    const session = getOrCreateDemoSession(identity.eventId);

    if (identity.role === 'HOST') {
      socket.join(hostRoom);
    } else if (identity.participant) {
      upsertParticipant(session, identity.participant.participantId, identity.participant.displayName);
    }

    emitFullState(session);

    // Lightweight 3-ping NTP-like clock sync handler
    socket.on('clock:ping', ({ t0 }, cb) => {
      cb({ t0, serverTime: Date.now() });
    });

    socket.on('answer:submit', (payload, cb) => {
      if (identity.role !== 'PARTICIPANT' || !identity.participant) {
        cb?.({ ok: false, reason: 'INVALID' });
        return;
      }
      const outcome = submitParticipantAnswer(
        session,
        identity.participant.participantId,
        payload.questionId,
        payload.optionId,
        Date.now()
      );

      socket.emit('answer:ack', {
        ok: outcome.ok,
        locked: outcome.ok,
        responseTimeMs: outcome.responseTimeMs,
        reason: outcome.reason,
      });
      cb?.({
        ok: outcome.ok,
        responseTimeMs: outcome.responseTimeMs,
        reason: outcome.reason,
      });

      if (outcome.ok) {
        io.to(room).emit('question:locked', {
          questionId: payload.questionId,
          lockedCount: outcome.lockedCount ?? 0,
          totalConnected: outcome.totalConnected ?? 0,
        });
        if (outcome.allConnectedLocked) {
          lockAndReveal(session);
        }
      }
    });

    socket.on('integrity:event', (payload) => {
      if (identity.role !== 'PARTICIPANT' || !identity.participant) return;
      const item = recordIntegrityEvent(
        session,
        identity.participant.participantId,
        payload.eventType,
        new Date().toISOString()
      );
      if (item) {
        io.to(hostRoom).emit('integrity:alert', item);
        emitFullState(session);
      }
    });

    socket.on('host:start', () => {
      if (identity.role !== 'HOST') return;
      launchQuestion(session, 0);
    });

    socket.on('host:next', () => {
      if (identity.role !== 'HOST') return;
      launchQuestion(session, session.currentQuestionIndex + 1);
    });

    socket.on('host:lock_now', () => {
      if (identity.role !== 'HOST') return;
      lockAndReveal(session);
    });

    socket.on('host:set_accessible_override', ({ participantId, accessibleOverride }) => {
      if (identity.role !== 'HOST') return;
      const p = session.participants.get(participantId);
      if (!p) return;
      p.accessibleOverride = accessibleOverride;
      io.to(room).emit('participant:override', { participantId, accessibleOverride });
      emitFullState(session);
    });

    socket.on('host:toggle_canvas_shield', ({ enabled }) => {
      if (identity.role !== 'HOST') return;
      session.canvasTextShield = enabled;
      emitFullState(session);
    });

    socket.on('host:set_scoring_mode', ({ scoringMode }) => {
      if (identity.role !== 'HOST') return;
      session.scoringMode = scoringMode;
      emitFullState(session);
    });

    socket.on('disconnect', () => {
      if (identity.role === 'PARTICIPANT' && identity.participant) {
        const p = session.participants.get(identity.participant.participantId);
        if (p) {
          p.connected = false;
          emitFullState(session);
        }
      }
    });
  });

  await fastify.listen({ port: PORT, host: '0.0.0.0' });
}

start().catch((err) => {
  console.error(err);
  process.exit(1);
});
