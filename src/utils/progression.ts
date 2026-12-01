import type { ComboMilestone, LessonPerformanceStats } from '../types.ts';

export const DAILY_XP_GOAL = 30;
const MAX_STORED_DATES = 365;
const DATE_KEY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function diffCalendarDays(fromKey: string, toKey: string): number {
  if (!DATE_KEY_RE.test(fromKey) || !DATE_KEY_RE.test(toKey)) return Number.NaN;
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export type StreakStatusKind = 'active' | 'at-risk' | 'broken' | 'idle';

export interface StreakStatus {
  effectiveStreak: number;
  status: StreakStatusKind;
  isActiveToday: boolean;
}

export function getStreakStatus(
  streak: number,
  lastCompletedDate: string | null,
  todayKey: string = getLocalDateKey()
): StreakStatus {
  const safeStreak = Number.isFinite(streak) && streak > 0 ? Math.floor(streak) : 0;
  if (safeStreak === 0) {
    return { effectiveStreak: 0, status: 'idle', isActiveToday: false };
  }
  if (!lastCompletedDate) {
    // Legacy migrated state may have streak > 0 with null date; keep it alive as at-risk.
    return { effectiveStreak: safeStreak, status: 'at-risk', isActiveToday: false };
  }
  const diff = diffCalendarDays(lastCompletedDate, todayKey);
  if (diff <= 0) {
    return { effectiveStreak: safeStreak, status: 'active', isActiveToday: true };
  }
  if (diff === 1) {
    return { effectiveStreak: safeStreak, status: 'at-risk', isActiveToday: false };
  }
  return { effectiveStreak: 0, status: 'broken', isActiveToday: false };
}

export function applyDailyStreak(
  prevStreak: number,
  lastCompletedDate: string | null,
  prevCompletedDates: string[],
  todayKey: string = getLocalDateKey()
): {
  streak: number;
  lastCompletedDate: string;
  completedDates: string[];
  streakIncremented: boolean;
} {
  const safePrev = Number.isFinite(prevStreak) && prevStreak > 0 ? Math.floor(prevStreak) : 0;
  const alreadyToday = lastCompletedDate === todayKey;
  let nextStreak = safePrev;

  if (!alreadyToday) {
    if (!lastCompletedDate) {
      nextStreak = safePrev > 0 ? safePrev + 1 : 1;
    } else {
      const diff = diffCalendarDays(lastCompletedDate, todayKey);
      if (diff === 1) {
        nextStreak = safePrev + 1;
      } else if (diff < 0) {
        // Clock moved backwards; preserve existing streak without shrinking
        nextStreak = Math.max(1, safePrev);
      } else {
        nextStreak = 1;
      }
    }
  } else if (nextStreak === 0) {
    nextStreak = 1;
  }

  const mergedDates = Array.from(
    new Set([...prevCompletedDates.filter(d => DATE_KEY_RE.test(d)), todayKey])
  )
    .sort()
    .slice(-MAX_STORED_DATES);

  return {
    streak: nextStreak,
    lastCompletedDate: todayKey,
    completedDates: mergedDates,
    streakIncremented: !alreadyToday,
  };
}

export interface WeekDayStatus {
  dateKey: string;
  dayIndex: number; // 0 (Sun) .. 6 (Sat)
  isToday: boolean;
  isCompleted: boolean;
  isFuture: boolean;
}

export function getWeekCalendar(
  completedDates: string[],
  lastCompletedDate: string | null,
  today: Date = new Date()
): WeekDayStatus[] {
  const todayKey = getLocalDateKey(today);
  const completedSet = new Set(completedDates);
  if (lastCompletedDate && DATE_KEY_RE.test(lastCompletedDate)) {
    completedSet.add(lastCompletedDate);
  }

  const todayDow = today.getDay();
  const startOfWeek = new Date(today.getFullYear(), today.getMonth(), today.getDate() - todayDow);

  return Array.from({ length: 7 }, (_, idx) => {
    const d = new Date(
      startOfWeek.getFullYear(),
      startOfWeek.getMonth(),
      startOfWeek.getDate() + idx
    );
    const dateKey = getLocalDateKey(d);
    return {
      dateKey,
      dayIndex: idx,
      isToday: dateKey === todayKey,
      isCompleted: completedSet.has(dateKey),
      isFuture: idx > todayDow,
    };
  });
}

export function getComboMilestone(combo: number): ComboMilestone | null {
  if (combo === 3) {
    return {
      combo: 3,
      tier: 'spark',
      bonusXp: 0,
      titleId: '3x Kombo Beruntun!',
      titleEn: '3x Combo Streak!',
      subtitleId: 'Fokusmu makin tajam, lanjutkan sampai 5x!',
      subtitleEn: "You're warming up — aim for 5 in a row!",
      reaction: 'sparkle',
    };
  }
  if (combo === 5) {
    return {
      combo: 5,
      tier: 'fire',
      bonusXp: 5,
      titleId: '5x Tanpa Salah!',
      titleEn: '5 in a Row!',
      subtitleId: 'Luar biasa! Ritme isyarat BISINDO-mu lagi on fire!',
      subtitleEn: 'Unstoppable! Your BISINDO rhythm is on fire!',
      reaction: 'delighted',
    };
  }
  if (combo >= 10 && combo % 5 === 0) {
    return {
      combo,
      tier: 'legend',
      bonusXp: 10,
      titleId: `${combo}x Kombo Sempurna!`,
      titleEn: `${combo}x Flawless Combo!`,
      subtitleId: 'Konsistensi kelas maestro! Jangan kasih kendor!',
      subtitleEn: 'Maestro-level consistency! Keep that streak blazing!',
      reaction: 'heart',
    };
  }
  return null;
}

export interface XpLevelInfo {
  level: number;
  titleId: string;
  titleEn: string;
  currentLevelStartXp: number;
  nextLevelXp: number;
  xpInLevel: number;
  xpNeededForLevel: number;
  xpToNext: number;
  progressPercent: number;
}

const RANK_THRESHOLDS = [
  { minXp: 0, titleId: 'Pemula Isyarat', titleEn: 'Sign Rookie' },
  { minXp: 50, titleId: 'Penjelajah Gerak', titleEn: 'Gesture Explorer' },
  { minXp: 120, titleId: 'Sahabat BISINDO', titleEn: 'BISINDO Friend' },
  { minXp: 220, titleId: 'Penutur Handal', titleEn: 'Fluent Signer' },
  { minXp: 350, titleId: 'Juara Isyarat', titleEn: 'Sign Champion' },
  { minXp: 520, titleId: 'Maestro BISINDO', titleEn: 'BISINDO Maestro' },
] as const;

const POST_MAX_LEVEL_STEP = 200;

export function getXpLevelInfo(xp: number): XpLevelInfo {
  const safeXp = Number.isFinite(xp) && xp > 0 ? Math.floor(xp) : 0;
  const lastTier = RANK_THRESHOLDS[RANK_THRESHOLDS.length - 1];

  if (safeXp >= lastTier.minXp) {
    const extraLevels = Math.floor((safeXp - lastTier.minXp) / POST_MAX_LEVEL_STEP);
    const level = RANK_THRESHOLDS.length + extraLevels;
    const startXp = lastTier.minXp + extraLevels * POST_MAX_LEVEL_STEP;
    const nextXp = startXp + POST_MAX_LEVEL_STEP;
    const xpInLevel = safeXp - startXp;
    return {
      level,
      titleId: lastTier.titleId,
      titleEn: lastTier.titleEn,
      currentLevelStartXp: startXp,
      nextLevelXp: nextXp,
      xpInLevel,
      xpNeededForLevel: POST_MAX_LEVEL_STEP,
      xpToNext: nextXp - safeXp,
      progressPercent: Math.round((xpInLevel / POST_MAX_LEVEL_STEP) * 100),
    };
  }

  let tierIdx = 0;
  for (let i = RANK_THRESHOLDS.length - 1; i >= 0; i--) {
    if (safeXp >= RANK_THRESHOLDS[i].minXp) {
      tierIdx = i;
      break;
    }
  }

  const currentTier = RANK_THRESHOLDS[tierIdx];
  const nextTier = RANK_THRESHOLDS[tierIdx + 1];
  const xpNeededForLevel = nextTier.minXp - currentTier.minXp;
  const xpInLevel = safeXp - currentTier.minXp;

  return {
    level: tierIdx + 1,
    titleId: currentTier.titleId,
    titleEn: currentTier.titleEn,
    currentLevelStartXp: currentTier.minXp,
    nextLevelXp: nextTier.minXp,
    xpInLevel,
    xpNeededForLevel,
    xpToNext: nextTier.minXp - safeXp,
    progressPercent: Math.round((xpInLevel / xpNeededForLevel) * 100),
  };
}

export function calculateLessonReward(params: {
  isReplay: boolean;
  isCharacterPractice: boolean;
  stats?: LessonPerformanceStats;
  resultingStreak: number;
}): {
  baseXp: number;
  comboBonus: number;
  perfectBonus: number;
  streakBonus: number;
  totalXp: number;
  isPerfect: boolean;
} {
  const baseXp = params.isCharacterPractice ? 10 : params.isReplay ? 10 : 20;
  const stats = params.stats;
  const maxCombo = Math.max(0, Math.floor(stats?.maxSessionCombo ?? 0));
  const correctCount = Math.max(0, Math.floor(stats?.correctCount ?? 0));
  const mistakes = Math.max(0, Math.floor(stats?.mistakes ?? 0));
  const skippedCount = Math.max(0, Math.floor(stats?.skippedCount ?? 0));

  const comboBonus = maxCombo >= 2 ? Math.min(15, maxCombo * 2) : 0;
  const isPerfect = Boolean(stats) && mistakes === 0 && skippedCount === 0 && correctCount >= 2;
  const perfectBonus = isPerfect ? 10 : 0;
  const streakBonus = params.resultingStreak >= 2 ? 5 : 0;

  return {
    baseXp,
    comboBonus,
    perfectBonus,
    streakBonus,
    totalXp: baseXp + comboBonus + perfectBonus + streakBonus,
    isPerfect,
  };
}
