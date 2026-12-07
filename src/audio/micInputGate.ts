interface MutedWindow {
  startsAtMs: number;
  endsAtMs: number;
}

const mutedWindows: MutedWindow[] = [];

export function muteMicWindow(startsAtMs: number, endsAtMs: number): void {
  if (!Number.isFinite(startsAtMs) || !Number.isFinite(endsAtMs) || endsAtMs <= startsAtMs) return;
  mutedWindows.push({ startsAtMs, endsAtMs });
}

export function isMicWindowMuted(timeMs: number): boolean {
  while (mutedWindows.length > 0 && mutedWindows[0].endsAtMs < timeMs) mutedWindows.shift();
  return mutedWindows.some((window) => timeMs >= window.startsAtMs && timeMs <= window.endsAtMs);
}
