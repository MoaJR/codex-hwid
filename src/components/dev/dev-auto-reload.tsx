"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";

interface DevReloadPayload {
  bootId?: string;
  seq?: number;
  action?: "hmr" | "refresh" | "reload";
}

interface HmrTrackerState {
  installed: boolean;
  sockets: Set<WebSocket>;
  lastMessageAt: number;
}

function getOrInstallHmrTracker(): HmrTrackerState | null {
  if (process.env.NODE_ENV !== "development" || typeof window === "undefined") {
    return null;
  }

  const win = window as Window & { __douglasVazHmrTracker?: HmrTrackerState };
  if (win.__douglasVazHmrTracker?.installed) {
    return win.__douglasVazHmrTracker;
  }

  const NativeWebSocket = window.WebSocket;
  if (typeof NativeWebSocket !== "function") {
    return null;
  }

  const state: HmrTrackerState = {
    installed: true,
    sockets: new Set<WebSocket>(),
    lastMessageAt: 0,
  };

  window.WebSocket = new Proxy(NativeWebSocket, {
    construct(target, args, newTarget) {
      const ws = Reflect.construct(target, args, newTarget) as WebSocket;
      const rawUrl = typeof args[0] === "string" ? args[0] : String(args[0] ?? "");
      if (rawUrl.includes("/_next/webpack-hmr")) {
        state.sockets.add(ws);
        ws.addEventListener("message", () => {
          state.lastMessageAt = Date.now();
        });
        const remove = () => {
          state.sockets.delete(ws);
        };
        ws.addEventListener("close", remove, { once: true });
        ws.addEventListener("error", remove, { once: true });
      }
      return ws;
    },
  });

  win.__douglasVazHmrTracker = state;
  return state;
}

function hasActiveHmrSocket(tracker: HmrTrackerState | null): boolean {
  if (!tracker) return false;
  for (const ws of tracker.sockets) {
    if (ws.readyState === WebSocket.OPEN) {
      return true;
    }
  }
  return false;
}

export function DevAutoReload() {
  const router = useRouter();
  const routerRef = useRef(router);
  routerRef.current = router;

  if (
    process.env.NODE_ENV === "development" &&
    typeof window !== "undefined" &&
    !window.navigator?.webdriver
  ) {
    getOrInstallHmrTracker();
  }

  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    if (typeof window === "undefined" || typeof EventSource === "undefined") return;
    if (window.navigator?.webdriver) return;

    const tracker = getOrInstallHmrTracker();
    let bootId: string | null = null;
    let lastSeq: number | null = null;
    let source: EventSource | null = null;
    let actionTimer: ReturnType<typeof setTimeout> | null = null;
    let disposed = false;

    const clearPendingTimer = () => {
      if (actionTimer) {
        clearTimeout(actionTimer);
        actionTimer = null;
      }
    };

    const closeSource = () => {
      clearPendingTimer();
      if (source) {
        source.close();
        source = null;
      }
    };

    const scheduleBrowserUpdate = (action: "hmr" | "refresh" | "reload") => {
      clearPendingTimer();
      const eventArrivedAt = Date.now();

      if (action === "reload") {
        actionTimer = setTimeout(() => {
          if (!disposed) window.location.reload();
        }, 100);
        return;
      }

      if (action === "refresh") {
        actionTimer = setTimeout(() => {
          if (disposed) return;
          if (!hasActiveHmrSocket(tracker)) {
            window.location.reload();
            return;
          }
          const hmrHandledRecently =
            tracker !== null && tracker.lastMessageAt >= eventArrivedAt - 350;
          if (!hmrHandledRecently) {
            routerRef.current.refresh();
          }
        }, 280);
        return;
      }

      // action === "hmr": let Fast Refresh apply in-place if the HMR WebSocket is alive;
      // if the socket dropped (e.g. idle tab, WSL2 reset, or Simple Browser iframe), reload automatically.
      actionTimer = setTimeout(() => {
        if (disposed) return;
        const hmrAlive = hasActiveHmrSocket(tracker);
        const hmrDelivered =
          tracker !== null && tracker.lastMessageAt >= eventArrivedAt - 400;

        if (!hmrAlive || !hmrDelivered) {
          window.location.reload();
        }
      }, 450);
    };

    const connectTimer = setTimeout(() => {
      if (disposed) return;

      source = new EventSource("/api/dev/reload");
      source.onmessage = (event) => {
        if (disposed) return;
        try {
          const payload = JSON.parse(event.data) as DevReloadPayload;
          if (typeof payload.bootId !== "string" || typeof payload.seq !== "number") {
            return;
          }

          if (bootId === null || lastSeq === null) {
            bootId = payload.bootId;
            lastSeq = payload.seq;
            return;
          }

          if (payload.bootId !== bootId) {
            bootId = payload.bootId;
            lastSeq = payload.seq;
            scheduleBrowserUpdate("reload");
            return;
          }

          if (payload.seq > lastSeq) {
            lastSeq = payload.seq;
            scheduleBrowserUpdate(payload.action ?? "refresh");
          }
        } catch {
          // Ignore malformed event payloads
        }
      };
    }, 150);

    window.addEventListener("pagehide", closeSource);
    window.addEventListener("beforeunload", closeSource);

    return () => {
      disposed = true;
      clearTimeout(connectTimer);
      window.removeEventListener("pagehide", closeSource);
      window.removeEventListener("beforeunload", closeSource);
      closeSource();
    };
  }, []);

  return null;
}
