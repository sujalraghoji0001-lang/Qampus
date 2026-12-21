import { getAuthenticatedHostId } from '@/lib/host-auth';
import { buildArenaPublicSnapshot, getArenaByCode, subscribeChannel } from '@/lib/platform-store';

export const dynamic = 'force-dynamic';

export async function GET(
  request: Request,
  context: { params: Promise<{ code: string }> }
) {
  const { code } = await context.params;
  const upper = code.trim().toUpperCase();
  const url = new URL(request.url);
  const wantsHost = url.searchParams.get('role') === 'host';
  const arena = getArenaByCode(upper);

  if (!arena) {
    return new Response('Arena not found', { status: 404 });
  }

  // Strictly require authenticated Google host session before exposing host details or answer keys.
  const hostId = wantsHost ? await getAuthenticatedHostId() : null;
  const isHost = Boolean(wantsHost && hostId);

  const encoder = new TextEncoder();
  let cleanup = () => {};

  const stream = new ReadableStream({
    start(controller) {
      const send = (payload: unknown) => {
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(payload)}\n\n`));
        } catch {
          // stream closed
        }
      };

      // Send initial snapshot immediately
      send(buildArenaPublicSnapshot(arena, isHost));

      const unsub = subscribeChannel(`arena:${upper}`, (_event, payload) => {
        const data = payload as { public: unknown; host: unknown };
        send(isHost ? data.host : data.public);
      });

      const keepAlive = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': ping\n\n'));
        } catch {
          // stream closed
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
