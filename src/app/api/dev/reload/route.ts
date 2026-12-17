import {
  type DevReloadSnapshot,
  getDevReloadSnapshot,
  subscribeDevReload,
} from "@/server/dev/live-reload-watcher";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  if (process.env.NODE_ENV !== "development" || process.env.VERCEL_ENV === "production") {
    return new Response(null, { status: 404 });
  }

  const encoder = new TextEncoder();
  let cleanup: (() => void) | null = null;

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;

      const sendSnapshot = (snapshot: DevReloadSnapshot) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`data: ${JSON.stringify(snapshot)}\n\n`));
        } catch {
          teardown();
        }
      };

      const unsubscribe = subscribeDevReload(sendSnapshot);
      const heartbeat = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(": ping\n\n"));
        } catch {
          teardown();
        }
      }, 15_000);
      heartbeat.unref?.();

      const teardown = () => {
        if (closed) return;
        closed = true;
        clearInterval(heartbeat);
        unsubscribe();
        request.signal.removeEventListener("abort", teardown);
        try {
          controller.close();
        } catch {
          // Stream already closed
        }
      };

      cleanup = teardown;
      request.signal.addEventListener("abort", teardown, { once: true });

      controller.enqueue(encoder.encode("retry: 800\n"));
      sendSnapshot(getDevReloadSnapshot());
    },
    cancel() {
      cleanup?.();
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-store, no-cache, must-revalidate, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
