export type DevReloadAction = "hmr" | "refresh" | "reload";

export function normalizeWatchedRelativePath(rawPath: string): string;
export function shouldIgnoreDevWatchPath(rawPath: string): boolean;
export function hasUseClientHeader(fileHead: string): boolean;
export function classifyDevWatchAction(
  rawPath: string,
  options?: { hasUseClientDirective?: boolean }
): DevReloadAction | null;
export function mergeDevReloadActions(
  currentAction: DevReloadAction | null | undefined,
  nextAction: DevReloadAction | null | undefined
): DevReloadAction | null;
