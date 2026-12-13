import type { DrillSpec, PracticeGate, PracticePathTemplate } from './types';

/** Local calendar day "YYYY-MM-DD" recorded when a session ends; never recomputed from UTC. */
export type DayKey = string;

export type ResultUnit = 'perMinute' | 'bpm' | 'percent' | 'ms';

export interface BlockResult {
  blockId: string;
  drillKey: string;
  drillType: DrillSpec['type'];
  label: string;
  value: number;
  unit: ResultUnit;
  higherIsBetter: boolean;
}

export interface SessionLog {
  id: string;
  templateId: string;
  templateName: string;
  endedAt: number;
  day: DayKey;
  durationMs: number;
  results: BlockResult[];
  pathId?: string;
  week?: number;
  dayOfWeek?: number;
}

export interface PersonalBest {
  drillKey: string;
  label: string;
  value: number;
  unit: ResultUnit;
  higherIsBetter: boolean;
  achievedAt: number;
  logId: string;
}

export interface PathProgress {
  pathId: string;
  startedAt: number;
  /** Completed days as "week-day", e.g. "2-3". */
  completedDays: string[];
  /** Weeks the user unlocked manually by skipping ahead. */
  unlockedWeeks: number[];
}

export const STREAK_MINIMUM_MS = 5 * 60 * 1000;

const pad = (value: number) => value.toString().padStart(2, '0');

export function toDayKey(date: Date): DayKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Calendar arithmetic in UTC so DST changes and device time zones never skip or repeat a day. */
export function addDays(day: DayKey, amount: number): DayKey {
  const [year, month, date] = day.split('-').map(Number);
  const value = new Date(Date.UTC(year, month - 1, date + amount));
  return `${value.getUTCFullYear()}-${pad(value.getUTCMonth() + 1)}-${pad(value.getUTCDate())}`;
}

/** Monday of the week containing the day. */
export function weekStart(day: DayKey): DayKey {
  const [year, month, date] = day.split('-').map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, date)).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

export function minutesByDay(logs: readonly SessionLog[]): Map<DayKey, number> {
  const totals = new Map<DayKey, number>();
  for (const log of logs) totals.set(log.day, (totals.get(log.day) ?? 0) + log.durationMs);
  return totals;
}

/** Consecutive days with at least five minutes of practice, ending today or yesterday. */
export function computeStreak(logs: readonly SessionLog[], today: DayKey): number {
  const totals = minutesByDay(logs);
  const qualifies = (day: DayKey) => (totals.get(day) ?? 0) >= STREAK_MINIMUM_MS;
  let day = qualifies(today) ? today : addDays(today, -1);
  let streak = 0;
  while (qualifies(day)) {
    streak += 1;
    day = addDays(day, -1);
  }
  return streak;
}

export function minutesThisWeek(logs: readonly SessionLog[], today: DayKey): number {
  const start = weekStart(today);
  const end = addDays(start, 7);
  const ms = logs
    .filter((log) => log.day >= start && log.day < end)
    .reduce((sum, log) => sum + log.durationMs, 0);
  return Math.round(ms / 60000);
}

/** Minutes for the last `weeks` weeks, oldest first. */
export function weeklyMinutes(
  logs: readonly SessionLog[],
  today: DayKey,
  weeks = 8,
): { weekStart: DayKey; minutes: number }[] {
  const current = weekStart(today);
  return Array.from({ length: weeks }, (_, index) => {
    const start = addDays(current, -7 * (weeks - 1 - index));
    const end = addDays(start, 7);
    const ms = logs
      .filter((log) => log.day >= start && log.day < end)
      .reduce((sum, log) => sum + log.durationMs, 0);
    return { weekStart: start, minutes: Math.round(ms / 60000) };
  });
}

export function isBetter(value: number, previous: number, higherIsBetter: boolean): boolean {
  return higherIsBetter ? value > previous : value < previous;
}

export function updatePersonalBests(
  bests: Readonly<Record<string, PersonalBest>>,
  log: SessionLog,
): { bests: Record<string, PersonalBest>; newBests: PersonalBest[] } {
  const next = { ...bests };
  const newBests: PersonalBest[] = [];
  for (const result of log.results) {
    const current = next[result.drillKey];
    if (current && !isBetter(result.value, current.value, result.higherIsBetter)) continue;
    const best: PersonalBest = {
      drillKey: result.drillKey,
      label: result.label,
      value: result.value,
      unit: result.unit,
      higherIsBetter: result.higherIsBetter,
      achievedAt: log.endedAt,
      logId: log.id,
    };
    next[result.drillKey] = best;
    newBests.push(best);
  }
  return { bests: next, newBests };
}

/** Running personal-best values for a drill, one point per session that set a new best. */
export function personalBestHistory(
  logs: readonly SessionLog[],
  drillKey: string,
): { endedAt: number; value: number }[] {
  const history: { endedAt: number; value: number }[] = [];
  for (const log of [...logs].sort((left, right) => left.endedAt - right.endedAt)) {
    for (const result of log.results) {
      if (result.drillKey !== drillKey) continue;
      const last = history[history.length - 1];
      if (!last || isBetter(result.value, last.value, result.higherIsBetter)) {
        history.push({ endedAt: log.endedAt, value: result.value });
      }
    }
  }
  return history;
}

export function drillTrend(
  logs: readonly SessionLog[],
  drillKey: string,
  count = 7,
): { endedAt: number; value: number }[] {
  return [...logs]
    .sort((left, right) => left.endedAt - right.endedAt)
    .flatMap((log) => {
      const result = log.results.find((item) => item.drillKey === drillKey);
      return result ? [{ endedAt: log.endedAt, value: result.value }] : [];
    })
    .slice(-count);
}

/** The most recent earlier result for the same drill, for "compared with last time". */
export function previousResult(
  logs: readonly SessionLog[],
  drillKey: string,
  beforeLogId: string,
): BlockResult | null {
  const sorted = [...logs].sort((left, right) => right.endedAt - left.endedAt);
  const startIndex = sorted.findIndex((log) => log.id === beforeLogId);
  for (const log of sorted.slice(startIndex + 1)) {
    const result = log.results.find((item) => item.drillKey === drillKey);
    if (result) return result;
  }
  return null;
}

/** The drill whose result best represents the session: tempo first, then changes, notes, strums, chords. */
export function mainResult(results: readonly BlockResult[]): BlockResult | null {
  const priority: DrillSpec['type'][] = ['tempoLadder', 'chordChanges', 'noteSequence', 'strumPattern', 'chordCheck'];
  for (const type of priority) {
    const result = results.find((item) => item.drillType === type);
    if (result) return result;
  }
  return null;
}

export function evaluateGate(gate: PracticeGate, bests: Readonly<Record<string, PersonalBest>>): boolean {
  const best = bests[gate.key];
  return best !== undefined && best.value >= gate.minimum;
}

export type WeekStatus = 'locked' | 'unlocked' | 'current';

export interface PathWeekState {
  week: number;
  status: WeekStatus;
  gatePassed: boolean | null;
  completedDays: number[];
}

export interface PathState {
  weeks: PathWeekState[];
  currentWeek: number;
  /** Next day to practice in the current week; repeats the last day while its gate is unmet. */
  today: { week: number; day: number; sessionId: string };
  completedCount: number;
  totalDays: number;
  fraction: number;
}

export function pathState(
  path: PracticePathTemplate,
  progress: PathProgress | undefined,
  bests: Readonly<Record<string, PersonalBest>>,
): PathState {
  const completed = new Set(progress?.completedDays ?? []);
  const manual = new Set(progress?.unlockedWeeks ?? []);
  const unlocked: boolean[] = [];
  const weekStates = path.weeks.map((week, index) => {
    const previous = path.weeks[index - 1];
    const previousDone = previous
      ? previous.days.every((day) => completed.has(`${previous.week}-${day.day}`))
      : true;
    const previousGate = previous?.gate ? evaluateGate(previous.gate, bests) : previousDone;
    const open = index === 0 || manual.has(week.week) || (unlocked[index - 1] && previousGate);
    unlocked.push(open);
    return {
      week: week.week,
      status: (open ? 'unlocked' : 'locked') as WeekStatus,
      gatePassed: week.gate ? evaluateGate(week.gate, bests) : null,
      completedDays: week.days.map((day) => day.day).filter((day) => completed.has(`${week.week}-${day}`)),
    };
  });
  const currentIndex = unlocked.lastIndexOf(true);
  weekStates[currentIndex].status = 'current';
  const currentWeek = path.weeks[currentIndex];
  const nextDay = currentWeek.days.find((day) => !completed.has(`${currentWeek.week}-${day.day}`))
    ?? currentWeek.days[currentWeek.days.length - 1];
  const totalDays = path.weeks.reduce((sum, week) => sum + week.days.length, 0);
  const completedCount = path.weeks.reduce(
    (sum, week) => sum + week.days.filter((day) => completed.has(`${week.week}-${day.day}`)).length,
    0,
  );
  return {
    weeks: weekStates,
    currentWeek: currentWeek.week,
    today: { week: currentWeek.week, day: nextDay.day, sessionId: nextDay.sessionId },
    completedCount,
    totalDays,
    fraction: totalDays === 0 ? 0 : completedCount / totalDays,
  };
}

/**
 * The drill key with the weakest recent showing relative to its personal best, among `candidates`.
 * Drills never attempted rank weakest of all so new material gets practised.
 */
export function weakestDrill(
  logs: readonly SessionLog[],
  bests: Readonly<Record<string, PersonalBest>>,
  candidates: readonly string[],
  recentCount = 10,
): string | null {
  if (candidates.length === 0) return null;
  const recent = [...logs].sort((left, right) => right.endedAt - left.endedAt).slice(0, recentCount);
  let weakest: { key: string; score: number } | null = null;
  for (const key of candidates) {
    const best = bests[key];
    const latest = recent.flatMap((log) => log.results).find((result) => result.drillKey === key);
    let score = 0;
    if (best && latest && best.value !== 0) {
      score = best.higherIsBetter ? latest.value / best.value : best.value / Math.max(latest.value, 1);
    } else if (best) {
      score = 0.5;
    }
    if (!weakest || score < weakest.score) weakest = { key, score };
  }
  return weakest?.key ?? null;
}
