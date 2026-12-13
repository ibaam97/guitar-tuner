import { drillKey } from './drillKeys';
import type { PersonalBest, SessionLog } from './progress';
import { weakestDrill } from './progress';
import type { PracticePreset, SessionBlock } from './types';

/**
 * Replaces a preset's adaptive block with the user's weakest recently practised drill. Candidates are
 * measurable drills from the catalog that appear in recent logs, plus the adaptive block's default.
 */
export function resolveAdaptivePreset(
  preset: PracticePreset,
  catalog: readonly PracticePreset[],
  logs: readonly SessionLog[],
  bests: Readonly<Record<string, PersonalBest>>,
): PracticePreset {
  const index = preset.blocks.findIndex((block) => block.adaptive);
  if (index < 0) return preset;
  const fallback = preset.blocks[index];
  const blocksByKey = new Map<string, SessionBlock>();
  for (const block of catalog.flatMap((item) => item.blocks)) {
    const key = drillKey(block.drill);
    if (key && !blocksByKey.has(key) && (block.drill.type === 'chordChanges' || block.drill.type === 'tempoLadder')) {
      blocksByKey.set(key, block);
    }
  }
  const fallbackKey = drillKey(fallback.drill);
  const recentKeys = new Set(logs.slice(-30).flatMap((log) => log.results.map((result) => result.drillKey)));
  const candidates = [...blocksByKey.keys()].filter((key) => recentKeys.has(key) || key === fallbackKey);
  const weakest = weakestDrill(logs, bests, candidates);
  const chosen = weakest ? blocksByKey.get(weakest) : undefined;
  if (!chosen || weakest === fallbackKey) return preset;
  const blocks = [...preset.blocks];
  blocks[index] = {
    ...chosen,
    id: fallback.id,
    adaptive: true,
    teachingNote: `Chosen from your recent results: ${chosen.drill.label}.`,
    ...(fallback.durationSeconds !== undefined && chosen.durationSeconds === undefined
      ? { durationSeconds: fallback.durationSeconds }
      : {}),
  };
  return { ...preset, blocks };
}
