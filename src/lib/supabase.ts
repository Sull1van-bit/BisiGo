import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { AppState, Language, Theme } from '../types.ts';
import { CURRENT_SCHEMA_VERSION } from '../utils/stateMigration.ts';

const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_STORED_DATES = 365;

const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
const supabaseUrl = env?.VITE_SUPABASE_URL?.trim() || '';
const supabaseAnonKey = env?.VITE_SUPABASE_ANON_KEY?.trim() || '';

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export interface LearnerProgressRow {
  user_id: string;
  display_name: string;
  language: Language;
  theme: Theme;
  streak: number;
  last_completed_date: string | null;
  completed_dates: string[];
  xp: number;
  daily_xp: number;
  daily_xp_date: string | null;
  current_combo: number;
  best_combo: number;
  perfect_lessons: number;
  unlocked_levels: string[];
  completed_levels: string[];
  character_mastery: Record<string, number>;
  updated_at?: string;
}

const cleanInt = (val: unknown): number =>
  typeof val === 'number' && Number.isFinite(val) && val >= 0 ? Math.floor(val) : 0;

const cleanDate = (val: unknown): string | null =>
  typeof val === 'string' && DATE_KEY_RE.test(val) ? val : null;

const cleanDates = (dates: unknown, extraDate: string | null): string[] => {
  const list = Array.isArray(dates)
    ? dates.filter((d): d is string => typeof d === 'string' && DATE_KEY_RE.test(d))
    : [];
  if (extraDate && DATE_KEY_RE.test(extraDate)) {
    list.push(extraDate);
  }
  return Array.from(new Set(list)).sort().slice(-MAX_STORED_DATES);
};

export function toProgressRow(
  userId: string,
  displayName: string,
  state: AppState
): LearnerProgressRow {
  const currentCombo = cleanInt(state.currentCombo);
  const bestCombo = Math.max(currentCombo, cleanInt(state.bestCombo));
  const lastCompletedDate = cleanDate(state.lastCompletedDate);

  return {
    user_id: userId,
    display_name: displayName.trim() || 'Sahabat BISINDO',
    language: state.language === 'en' ? 'en' : 'id',
    theme: state.theme === 'dark' ? 'dark' : 'light',
    streak: cleanInt(state.streak),
    last_completed_date: lastCompletedDate,
    completed_dates: cleanDates(state.completedDates, lastCompletedDate),
    xp: cleanInt(state.xp),
    daily_xp: cleanInt(state.dailyXp),
    daily_xp_date: cleanDate(state.dailyXpDate),
    current_combo: currentCombo,
    best_combo: bestCombo,
    perfect_lessons: cleanInt(state.perfectLessons),
    unlocked_levels: Array.from(new Set(state.unlockedLevels)),
    completed_levels: Array.from(new Set(state.completedLevels)),
    character_mastery: state.characterMastery ?? {},
  };
}

/**
 * Merges a Supabase progress row into local state.
 * - When `includeLocalProgress` is true (e.g. guest migrating to an account), unions progress non-destructively.
 * - When `includeLocalProgress` is false (returning user signing in on a device), cloud state is authoritative.
 */
export function mergeCloudAndLocalState(params: {
  local: AppState;
  cloud: LearnerProgressRow | null;
  includeLocalProgress: boolean;
  validLevelIds: Set<string>;
  defaultUnlocked: string[];
}): AppState {
  const { local, cloud, includeLocalProgress, validLevelIds, defaultUnlocked } = params;

  if (!cloud) {
    if (includeLocalProgress) {
      return {
        ...local,
        schemaVersion: CURRENT_SCHEMA_VERSION,
      };
    }
    return {
      ...local,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      streak: 0,
      lastCompletedDate: null,
      completedDates: [],
      xp: 0,
      dailyXp: 0,
      dailyXpDate: null,
      currentCombo: 0,
      bestCombo: 0,
      perfectLessons: 0,
      unlockedLevels: [...defaultUnlocked],
      completedLevels: [],
      characterMastery: {},
    };
  }

  const filterLevels = (ids: unknown): string[] =>
    Array.isArray(ids)
      ? ids.filter((id): id is string => typeof id === 'string' && validLevelIds.has(id))
      : [];

  const cloudLastDate = cleanDate(cloud.last_completed_date);
  const cloudDates = cleanDates(cloud.completed_dates, cloudLastDate);
  const cloudMastery: Record<string, number> = {};
  if (cloud.character_mastery && typeof cloud.character_mastery === 'object') {
    for (const [k, v] of Object.entries(cloud.character_mastery)) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        cloudMastery[k] = Math.max(0, Math.min(100, Math.round(v)));
      }
    }
  }

  if (!includeLocalProgress) {
    const currentCombo = cleanInt(cloud.current_combo);
    return {
      ...local,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      language: cloud.language === 'en' ? 'en' : 'id',
      theme: cloud.theme === 'dark' ? 'dark' : 'light',
      streak: cleanInt(cloud.streak),
      lastCompletedDate: cloudLastDate,
      completedDates: cloudDates,
      xp: cleanInt(cloud.xp),
      dailyXp: cleanInt(cloud.daily_xp),
      dailyXpDate: cleanDate(cloud.daily_xp_date),
      currentCombo,
      bestCombo: Math.max(currentCombo, cleanInt(cloud.best_combo)),
      perfectLessons: cleanInt(cloud.perfect_lessons),
      unlockedLevels: Array.from(new Set([...defaultUnlocked, ...filterLevels(cloud.unlocked_levels)])),
      completedLevels: Array.from(new Set(filterLevels(cloud.completed_levels))),
      characterMastery: cloudMastery,
    };
  }

  // Non-destructive guest migration merge
  const mergedDates = cleanDates(
    [...cloudDates, ...local.completedDates],
    local.lastCompletedDate && (!cloudLastDate || local.lastCompletedDate > cloudLastDate)
      ? local.lastCompletedDate
      : cloudLastDate
  );

  const localLastDate = cleanDate(local.lastCompletedDate);
  let lastCompletedDate = cloudLastDate;
  let streak = cleanInt(cloud.streak);
  if (localLastDate && (!cloudLastDate || localLastDate > cloudLastDate)) {
    lastCompletedDate = localLastDate;
    streak = Math.max(streak, cleanInt(local.streak));
  } else if (localLastDate && cloudLastDate && localLastDate === cloudLastDate) {
    streak = Math.max(streak, cleanInt(local.streak));
  }

  const localDailyDate = cleanDate(local.dailyXpDate);
  const cloudDailyDate = cleanDate(cloud.daily_xp_date);
  let dailyXpDate = cloudDailyDate;
  let dailyXp = cleanInt(cloud.daily_xp);
  if (localDailyDate && (!cloudDailyDate || localDailyDate > cloudDailyDate)) {
    dailyXpDate = localDailyDate;
    dailyXp = cleanInt(local.dailyXp);
  } else if (localDailyDate && cloudDailyDate && localDailyDate === cloudDailyDate) {
    dailyXp = Math.max(dailyXp, cleanInt(local.dailyXp));
  }

  const mergedMastery: Record<string, number> = { ...cloudMastery };
  for (const [k, v] of Object.entries(local.characterMastery ?? {})) {
    if (typeof v === 'number' && Number.isFinite(v)) {
      mergedMastery[k] = Math.max(mergedMastery[k] ?? 0, Math.max(0, Math.min(100, Math.round(v))));
    }
  }

  const currentCombo = Math.max(cleanInt(cloud.current_combo), cleanInt(local.currentCombo));
  const bestCombo = Math.max(currentCombo, cleanInt(cloud.best_combo), cleanInt(local.bestCombo));

  return {
    ...local,
    schemaVersion: CURRENT_SCHEMA_VERSION,
    streak,
    lastCompletedDate,
    completedDates: mergedDates,
    xp: Math.max(cleanInt(cloud.xp), cleanInt(local.xp)),
    dailyXp,
    dailyXpDate,
    currentCombo,
    bestCombo,
    perfectLessons: Math.max(cleanInt(cloud.perfect_lessons), cleanInt(local.perfectLessons)),
    unlockedLevels: Array.from(
      new Set([...defaultUnlocked, ...filterLevels(cloud.unlocked_levels), ...filterLevels(local.unlockedLevels)])
    ),
    completedLevels: Array.from(
      new Set([...filterLevels(cloud.completed_levels), ...filterLevels(local.completedLevels)])
    ),
    characterMastery: mergedMastery,
  };
}

export async function fetchCloudProgress(userId: string): Promise<LearnerProgressRow | null> {
  if (!supabase) return null;
  const { data, error } = await supabase
    .from('learner_progress')
    .select('*')
    .eq('user_id', userId)
    .maybeSingle<LearnerProgressRow>();

  if (error) {
    throw error;
  }
  return data ?? null;
}

export async function upsertCloudProgress(
  userId: string,
  displayName: string,
  state: AppState
): Promise<void> {
  if (!supabase) return;
  const row = toProgressRow(userId, displayName, state);
  const { error } = await supabase
    .from('learner_progress')
    .upsert(row, { onConflict: 'user_id' });

  if (error) {
    throw error;
  }
}
