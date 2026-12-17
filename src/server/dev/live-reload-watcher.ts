import "server-only";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import {
  classifyDevWatchAction,
  type DevReloadAction,
  hasUseClientHeader,
  mergeDevReloadActions,
  shouldIgnoreDevWatchPath,
} from "@/modules/dev/live-reload-policy.mjs";

export interface DevReloadSnapshot {
  bootId: string;
  seq: number;
  action: DevReloadAction;
}

type DevReloadListener = (snapshot: DevReloadSnapshot) => void;

interface DevReloadController {
  bootId: string;
  seq: number;
  action: DevReloadAction;
  listeners: Set<DevReloadListener>;
  watchers: fs.FSWatcher[];
  pendingAction: DevReloadAction | null;
  debounceTimer: ReturnType<typeof setTimeout> | null;
  started: boolean;
}

const globalForDevReload = globalThis as unknown as {
  __douglasVazDevReload?: DevReloadController;
};

function isDevEnvironment(): boolean {
  return process.env.NODE_ENV === "development" && process.env.VERCEL_ENV !== "production";
}

function readFileHeaderSafe(absPath: string, maxBytes = 320): string {
  try {
    const stat = fs.statSync(absPath);
    if (!stat.isFile() || stat.size === 0) return "";
    const fd = fs.openSync(absPath, "r");
    try {
      const length = Math.min(stat.size, maxBytes);
      const buffer = Buffer.alloc(length);
      const bytesRead = fs.readSync(fd, buffer, 0, length, 0);
      return buffer.subarray(0, bytesRead).toString("utf8");
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return "";
  }
}

function attachDirectoryWatcher(
  absDir: string,
  relPrefix: string,
  onRelativeChange: (relPath: string) => void,
  watchers: fs.FSWatcher[]
): void {
  if (!fs.existsSync(absDir)) return;

  try {
    const watcher = fs.watch(absDir, { recursive: true }, (_eventType, filename) => {
      if (!filename) return;
      const rel = path.posix.join(relPrefix, String(filename).replace(/\\/g, "/"));
      onRelativeChange(rel);
    });
    watcher.unref?.();
    watchers.push(watcher);
    return;
  } catch {
    // Fallback for platforms without recursive fs.watch support
  }

  const walkAndWatch = (dir: string, prefix: string) => {
    try {
      const watcher = fs.watch(dir, (_eventType, filename) => {
        if (!filename) return;
        const name = String(filename).replace(/\\/g, "/");
        const rel = prefix ? `${prefix}/${name}` : name;
        onRelativeChange(rel);
      });
      watcher.unref?.();
      watchers.push(watcher);

      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        const childRel = prefix ? `${prefix}/${entry.name}` : entry.name;
        if (shouldIgnoreDevWatchPath(childRel)) continue;
        walkAndWatch(path.join(dir, entry.name), childRel);
      }
    } catch {
      // Ignore transient directory removal during editing
    }
  };

  walkAndWatch(absDir, relPrefix);
}

function ensureController(): DevReloadController {
  if (!globalForDevReload.__douglasVazDevReload) {
    globalForDevReload.__douglasVazDevReload = {
      bootId: crypto.randomUUID(),
      seq: 0,
      action: "hmr",
      listeners: new Set(),
      watchers: [],
      pendingAction: null,
      debounceTimer: null,
      started: false,
    };
  }

  const controller = globalForDevReload.__douglasVazDevReload;
  if (!controller.started && isDevEnvironment()) {
    controller.started = true;
    const rootDir = process.cwd();

    const handleRelativeChange = (relPath: string) => {
      if (shouldIgnoreDevWatchPath(relPath)) return;

      let hasUseClientDirective = false;
      if (relPath.startsWith("src/app/") && /\.(tsx|ts|jsx|js)$/.test(relPath)) {
        const head = readFileHeaderSafe(path.join(rootDir, relPath));
        hasUseClientDirective = hasUseClientHeader(head);
      }

      const classified = classifyDevWatchAction(relPath, { hasUseClientDirective });
      if (!classified) return;

      controller.pendingAction = mergeDevReloadActions(controller.pendingAction, classified);
      if (controller.debounceTimer) {
        clearTimeout(controller.debounceTimer);
      }

      controller.debounceTimer = setTimeout(() => {
        const finalAction = controller.pendingAction;
        controller.pendingAction = null;
        controller.debounceTimer = null;
        if (!finalAction) return;

        controller.seq += 1;
        controller.action = finalAction;
        const snapshot: DevReloadSnapshot = {
          bootId: controller.bootId,
          seq: controller.seq,
          action: controller.action,
        };

        for (const listener of controller.listeners) {
          try {
            listener(snapshot);
          } catch {
            // Listener cleanup handles closed streams
          }
        }
      }, 120);
      controller.debounceTimer.unref?.();
    };

    for (const dirName of ["src", "public", "prisma"]) {
      attachDirectoryWatcher(
        path.join(rootDir, dirName),
        dirName,
        handleRelativeChange,
        controller.watchers
      );
    }

    const nextConfigPath = path.join(rootDir, "next.config.mjs");
    if (fs.existsSync(nextConfigPath)) {
      try {
        const cfgWatcher = fs.watch(nextConfigPath, () => {
          handleRelativeChange("next.config.mjs");
        });
        cfgWatcher.unref?.();
        controller.watchers.push(cfgWatcher);
      } catch {
        // Ignore if file watch unavailable
      }
    }
  }

  return controller;
}

export function getDevReloadSnapshot(): DevReloadSnapshot {
  const controller = ensureController();
  return {
    bootId: controller.bootId,
    seq: controller.seq,
    action: controller.action,
  };
}

export function subscribeDevReload(listener: DevReloadListener): () => void {
  const controller = ensureController();
  controller.listeners.add(listener);
  return () => {
    controller.listeners.delete(listener);
  };
}
