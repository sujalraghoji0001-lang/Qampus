import { getFormByCode, subscribeChannel } from '@/lib/platform-store';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> }
) {
  const { slug: code } = await context.params;
  const form = getFormByCode(code);
  if (!form) return new Response('Form not found', { status: 404 });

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
      send({ submissionCount: form.submissions.length, submissions: form.submissions });
      const unsub = subscribeChannel(`form:${form.code}`, () => {
        const live = getFormByCode(form.code);
        if (live) {
          send({ submissionCount: live.submissions.length, submissions: live.submissions });
        }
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
