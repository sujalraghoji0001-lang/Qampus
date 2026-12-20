import { buildPollSnapshot, getPollByCode, subscribeChannel } from '@/lib/platform-store';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const upper = code.trim().toUpperCase();
  const poll = getPollByCode(upper);
  if (!poll) return new Response('Poll not found', { status: 404 });

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      const send = (payload: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // closed
        }
      };
      send(buildPollSnapshot(poll));
      const unsub = subscribeChannel(`poll:${upper}`, (_evt, payload) => {
        send(payload);
      });
      const keepAlive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': ping\n\n'));
        } catch {
          // closed
        }
      }, 15000);
      cleanup = () => {
        clearInterval(keepAlive);
        unsub();
      };
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
    },
  });
}
