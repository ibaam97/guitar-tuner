import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import type { PersonalBest, SessionLog } from '../practice/progress';
import { updatePersonalBests } from '../practice/progress';
import {
  EMPTY_PROGRESS,
  MAX_SESSION_LOGS,
  migrateProgress,
  PROGRESS_SCHEMA_VERSION,
  type ProgressData,
  sanitizeProgress,
} from '../practice/progressSchema';
import {
  type CustomRoutine,
  draftFromTemplate,
  nextRoutineId,
  type RoutineDraft,
  type RoutineId,
  validateRoutine,
} from '../practice/routines';
import { type UserSong, validateSong } from '../practice/songs';
import type { PracticeSessionTemplate, PathCategory } from '../practice/types';

type SaveResult<T> = { ok: true; id: T } | { ok: false; error: string };

export interface ProgressState extends ProgressData {
  /** Records a finished session and returns any new personal bests. */
  recordSession: (log: SessionLog) => PersonalBest[];
  startPath: (pathId: string) => void;
  leavePath: (pathId: string) => void;
  unlockWeek: (pathId: string, week: number) => void;
  setWeeklyGoal: (minutes: number) => void;
  saveRoutine: (draft: RoutineDraft, id?: RoutineId) => SaveResult<RoutineId>;
  duplicateTemplate: (template: PracticeSessionTemplate & { category?: PathCategory }) => SaveResult<RoutineId>;
  deleteRoutine: (id: RoutineId) => void;
  saveUserSong: (song: Omit<UserSong, 'kind' | 'id'>, id?: string) => SaveResult<string>;
  deleteUserSong: (id: string) => void;
}

const dataOf = (state: ProgressData): ProgressData => ({
  logs: state.logs,
  personalBests: state.personalBests,
  paths: state.paths,
  activePathIds: state.activePathIds,
  weeklyGoalMinutes: state.weeklyGoalMinutes,
  routines: state.routines,
  userSongs: state.userSongs,
});

export const useProgress = create<ProgressState>()(
  persist<ProgressState, [], [], ProgressData>(
    (set, get) => ({
      ...EMPTY_PROGRESS,
      recordSession: (log) => {
        const state = get();
        const { bests, newBests } = updatePersonalBests(state.personalBests, log);
        const paths = { ...state.paths };
        let activePathIds = state.activePathIds;
        if (log.pathId && log.week !== undefined && log.dayOfWeek !== undefined) {
          const current = paths[log.pathId] ?? {
            pathId: log.pathId,
            startedAt: log.endedAt,
            completedDays: [],
            unlockedWeeks: [],
          };
          const dayKey = `${log.week}-${log.dayOfWeek}`;
          paths[log.pathId] = current.completedDays.includes(dayKey)
            ? current
            : { ...current, completedDays: [...current.completedDays, dayKey] };
          if (!activePathIds.includes(log.pathId)) activePathIds = [...activePathIds, log.pathId];
        }
        set({
          logs: [...state.logs, log].slice(-MAX_SESSION_LOGS),
          personalBests: bests,
          paths,
          activePathIds,
        });
        return newBests;
      },
      startPath: (pathId) => set((state) => ({
        paths: state.paths[pathId]
          ? state.paths
          : { ...state.paths, [pathId]: { pathId, startedAt: Date.now(), completedDays: [], unlockedWeeks: [] } },
        activePathIds: state.activePathIds.includes(pathId) ? state.activePathIds : [...state.activePathIds, pathId],
      })),
      leavePath: (pathId) => set((state) => ({
        activePathIds: state.activePathIds.filter((id) => id !== pathId),
      })),
      unlockWeek: (pathId, week) => set((state) => {
        const current = state.paths[pathId] ?? { pathId, startedAt: Date.now(), completedDays: [], unlockedWeeks: [] };
        if (current.unlockedWeeks.includes(week)) return state;
        return {
          paths: { ...state.paths, [pathId]: { ...current, unlockedWeeks: [...current.unlockedWeeks, week] } },
          activePathIds: state.activePathIds.includes(pathId) ? state.activePathIds : [...state.activePathIds, pathId],
        };
      }),
      setWeeklyGoal: (minutes) => set({ weeklyGoalMinutes: Math.max(5, Math.min(2000, Math.round(minutes))) }),
      saveRoutine: (draft, id) => {
        const { routines } = get();
        if (id && !routines.some((routine) => routine.id === id)) {
          return { ok: false, error: 'This routine no longer exists.' };
        }
        const result = validateRoutine(draft, routines.filter((routine) => routine.id !== id).map((routine) => routine.name));
        if (!result.ok) return result;
        const routine: CustomRoutine = {
          id: id ?? nextRoutineId(routines),
          name: result.value.name,
          description: result.value.description,
          category: result.value.category ?? 'general',
          blocks: result.value.blocks,
          ...(result.value.basedOn ? { basedOn: result.value.basedOn } : {}),
        };
        set({ routines: id ? routines.map((item) => item.id === id ? routine : item) : [...routines, routine] });
        return { ok: true, id: routine.id };
      },
      duplicateTemplate: (template) => {
        const state = get();
        return state.saveRoutine(draftFromTemplate(template, state.routines.map((routine) => routine.name)));
      },
      deleteRoutine: (id) => set((state) => ({ routines: state.routines.filter((routine) => routine.id !== id) })),
      saveUserSong: (draft, id) => {
        const { userSongs } = get();
        let suffix = userSongs.length + 1;
        while (userSongs.some((song) => song.id === `user-song-${suffix}`)) suffix++;
        const song: UserSong = { ...draft, title: draft.title.trim(), kind: 'user', id: id ?? `user-song-${suffix}` };
        if (song.url === '') delete song.url;
        const errors = validateSong(song);
        if (errors.length > 0) return { ok: false, error: errors[0] };
        set({ userSongs: id ? userSongs.map((item) => item.id === id ? song : item) : [...userSongs, song] });
        return { ok: true, id: song.id };
      },
      deleteUserSong: (id) => set((state) => ({ userSongs: state.userSongs.filter((song) => song.id !== id) })),
    }),
    {
      name: 'guitar-practice-progress',
      version: PROGRESS_SCHEMA_VERSION,
      // merge() validates the migrated value before it reaches the store.
      migrate: (persisted, version) => migrateProgress(persisted, version) as ProgressData,
      storage: createJSONStorage(() => AsyncStorage),
      onRehydrateStorage: () => (_state, error) => {
        if (error) console.error('Practice progress could not be restored.', error);
      },
      partialize: dataOf,
      merge: (persisted, current) => {
        const { data, dropped } = sanitizeProgress(persisted);
        if (dropped > 0) console.warn(`${dropped} saved practice record(s) were invalid and have been skipped.`);
        return { ...current, ...data };
      },
    },
  ),
);

export function progressSnapshot(): ProgressData {
  return dataOf(useProgress.getState());
}
