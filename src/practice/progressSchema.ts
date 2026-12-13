import type { BlockResult, PathProgress, PersonalBest, SessionLog } from './progress';
import { isBetter, updatePersonalBests } from './progress';
import { type CustomRoutine, isRoutineId } from './routines';
import { type UserSong, validateSong } from './songs';
import { validatePracticePreset } from './validation';

export const PROGRESS_SCHEMA_VERSION = 1;
/** Oldest logs are dropped beyond this to keep storage compact. */
export const MAX_SESSION_LOGS = 1000;
export const DEFAULT_WEEKLY_GOAL_MINUTES = 60;

export interface ProgressData {
  logs: SessionLog[];
  personalBests: Record<string, PersonalBest>;
  paths: Record<string, PathProgress>;
  activePathIds: string[];
  weeklyGoalMinutes: number;
  routines: CustomRoutine[];
  userSongs: UserSong[];
}

export const EMPTY_PROGRESS: ProgressData = {
  logs: [],
  personalBests: {},
  paths: {},
  activePathIds: [],
  weeklyGoalMinutes: DEFAULT_WEEKLY_GOAL_MINUTES,
  routines: [],
  userSongs: [],
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;
const UNITS = ['perMinute', 'bpm', 'percent', 'ms'];

function isBlockResult(value: unknown): value is BlockResult {
  return isRecord(value)
    && isText(value.blockId)
    && isText(value.drillKey)
    && isText(value.drillType)
    && typeof value.label === 'string'
    && isFiniteNumber(value.value)
    && UNITS.includes(String(value.unit))
    && typeof value.higherIsBetter === 'boolean';
}

function isSessionLog(value: unknown): value is SessionLog {
  return isRecord(value)
    && isText(value.id)
    && isText(value.templateId)
    && typeof value.templateName === 'string'
    && isFiniteNumber(value.endedAt)
    && typeof value.day === 'string'
    && /^\d{4}-\d{2}-\d{2}$/.test(value.day)
    && isFiniteNumber(value.durationMs)
    && value.durationMs >= 0
    && Array.isArray(value.results)
    && value.results.every(isBlockResult);
}

function isPersonalBest(value: unknown, key: string): value is PersonalBest {
  return isRecord(value)
    && value.drillKey === key
    && typeof value.label === 'string'
    && isFiniteNumber(value.value)
    && UNITS.includes(String(value.unit))
    && typeof value.higherIsBetter === 'boolean'
    && isFiniteNumber(value.achievedAt)
    && isText(value.logId);
}

function isPathProgress(value: unknown): value is PathProgress {
  return isRecord(value)
    && isText(value.pathId)
    && isFiniteNumber(value.startedAt)
    && Array.isArray(value.completedDays)
    && value.completedDays.every((day) => typeof day === 'string' && /^\d+-\d+$/.test(day))
    && Array.isArray(value.unlockedWeeks)
    && value.unlockedWeeks.every((week) => Number.isInteger(week) && Number(week) > 0);
}

function isRoutine(value: unknown): value is CustomRoutine {
  return isRecord(value)
    && isRoutineId(value.id)
    && validatePracticePreset({ ...value, reviewed: false }).ok;
}

function isUserSong(value: unknown): value is UserSong {
  return isRecord(value) && value.kind === 'user' && validateSong(value).length === 0;
}

/**
 * Restores stored progress, dropping malformed entries instead of failing so one bad record never
 * loses the rest of the user's history. Personal bests are rebuilt from the surviving logs.
 */
export function sanitizeProgress(raw: unknown): { data: ProgressData; dropped: number } {
  if (!isRecord(raw)) return { data: EMPTY_PROGRESS, dropped: raw === undefined || raw === null ? 0 : 1 };
  const rawLogs = Array.isArray(raw.logs) ? raw.logs : [];
  const logs = rawLogs.filter(isSessionLog)
    .sort((left, right) => left.endedAt - right.endedAt)
    .slice(-MAX_SESSION_LOGS);
  const rawPaths = isRecord(raw.paths) ? raw.paths : {};
  const paths: Record<string, PathProgress> = {};
  let droppedPaths = 0;
  for (const [id, value] of Object.entries(rawPaths)) {
    if (isPathProgress(value) && value.pathId === id) paths[id] = value;
    else droppedPaths += 1;
  }
  // Saved bests outlive trimmed logs; bests rebuilt from logs only replace them when better.
  let personalBests: Record<string, PersonalBest> = {};
  let droppedBests = 0;
  for (const [key, value] of Object.entries(isRecord(raw.personalBests) ? raw.personalBests : {})) {
    if (isPersonalBest(value, key)) personalBests[key] = value;
    else droppedBests += 1;
  }
  for (const [key, best] of Object.entries(logs.reduce(
    (bests, log) => updatePersonalBests(bests, log).bests,
    {} as Record<string, PersonalBest>,
  ))) {
    const saved = personalBests[key];
    if (!saved || isBetter(best.value, saved.value, best.higherIsBetter)) personalBests[key] = best;
  }
  const activePathIds = Array.isArray(raw.activePathIds)
    ? raw.activePathIds.filter((id): id is string => typeof id === 'string' && id in paths)
    : [];
  const weeklyGoalMinutes = isFiniteNumber(raw.weeklyGoalMinutes)
    && raw.weeklyGoalMinutes >= 5
    && raw.weeklyGoalMinutes <= 2000
    ? Math.round(raw.weeklyGoalMinutes)
    : DEFAULT_WEEKLY_GOAL_MINUTES;
  const rawRoutines = Array.isArray(raw.routines) ? raw.routines : [];
  const routines = rawRoutines.filter(isRoutine);
  const rawSongs = Array.isArray(raw.userSongs) ? raw.userSongs : [];
  const userSongs = rawSongs.filter(isUserSong);
  return {
    data: { logs, personalBests, paths, activePathIds, weeklyGoalMinutes, routines, userSongs },
    dropped: rawLogs.length - logs.length + droppedPaths + droppedBests
      + rawRoutines.length - routines.length + rawSongs.length - userSongs.length,
  };
}

/** Upgrades persisted progress from an older schema version. Version 1 is the first stored schema. */
export function migrateProgress(persisted: unknown, version: number): unknown {
  if (version === PROGRESS_SCHEMA_VERSION) return persisted;
  throw new Error(`Unsupported practice progress version: ${version}`);
}

export function exportProgress(data: ProgressData, extra: Record<string, unknown> = {}): string {
  return JSON.stringify({
    app: 'guitar-tuner',
    kind: 'practice-progress',
    schemaVersion: PROGRESS_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    ...data,
    ...extra,
  }, null, 2);
}
