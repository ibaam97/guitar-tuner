interface MutedWindow {
  startsAtMs: number;
  endsAtMs: number;
  owner?: object;
}

const mutedWindows: MutedWindow[] = [];

export function muteMicWindow(startsAtMs: number, endsAtMs: number, owner?: object): void {
  if (!Number.isFinite(startsAtMs) || !Number.isFinite(endsAtMs) || endsAtMs <= startsAtMs) return;
  mutedWindows.push({ startsAtMs, endsAtMs, owner });
}

export function clearMicWindows(owner: object): void {
  for (let index = mutedWindows.length - 1; index >= 0; index -= 1) {
    if (mutedWindows[index].owner === owner) mutedWindows.splice(index, 1);
  }
}

export function isMicWindowMuted(timeMs: number): boolean {
  while (mutedWindows.length > 0 && mutedWindows[0].endsAtMs < timeMs) mutedWindows.shift();
  return mutedWindows.some((window) => timeMs >= window.startsAtMs && timeMs <= window.endsAtMs);
}
