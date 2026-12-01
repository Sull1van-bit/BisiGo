import React, { createContext, useContext, useState, useEffect, useRef, ReactNode } from 'react';
import type { User as SupabaseAuthUser } from '@supabase/supabase-js';
import {
  AppState,
  ComboMilestone,
  CompletionReward,
  Language,
  LessonPerformanceStats,
  Theme,
  User,
} from '../types';
import { CURRICULUM } from '../curriculum';
import { CURRENT_SCHEMA_VERSION, normalizeAndMigrateState } from '../utils/stateMigration';
import {
  applyDailyStreak,
  calculateLessonReward,
  getComboMilestone,
  getLocalDateKey,
  getXpLevelInfo,
} from '../utils/progression';
import {
  fetchCloudProgress,
  isSupabaseConfigured,
  mergeCloudAndLocalState,
  supabase,
  upsertCloudProgress,
} from '../lib/supabase';

export type CloudSyncStatus = 'idle' | 'syncing' | 'synced' | 'error';

export interface AuthActionResult {
  error?: string;
  needsEmailConfirmation?: boolean;
}

interface AppContextType extends AppState {
  isCloudEnabled: boolean;
  authLoading: boolean;
  cloudSyncStatus: CloudSyncStatus;
  setLanguage: (lang: Language) => void;
  setTheme: (theme: Theme) => void;
  toggleTheme: () => void;
  loginAsGuest: () => void;
  loginUser: (email: string, password: string) => Promise<AuthActionResult>;
  registerUser: (name: string, email: string, password: string) => Promise<AuthActionResult>;
  logout: () => Promise<void>;
  recordCorrectAnswer: () => {
    combo: number;
    bestCombo: number;
    isNewBest: boolean;
    milestone: ComboMilestone | null;
  };
  recordWrongAnswer: () => { brokenCombo: number };
  completeLevel: (levelId: string, stats?: LessonPerformanceStats) => CompletionReward;
  completePracticeSession: (
    signClasses: string[],
    stats?: LessonPerformanceStats,
    delta?: number
  ) => CompletionReward;
  recordCharacterPractice: (signClasses: string[], delta?: number) => void;
  getCharacterMastery: (signClass: string) => number;
  resetProgress: () => void;
  t: (idText: string, enText: string) => string;
}

const STORAGE_KEY = 'bisigo_state';

export const DEFAULT_UNLOCKED_LEVELS = ['1.1', '2.1', '3.1', '4.1'];

export const LEVEL_FLOW: Record<string, string> = {
  '1.1': '1.2',
  '1.2': '1.3',
  '1.3': '1.4',
  '2.1': '2.2',
  '2.2': '2.3',
  '2.3': '2.4',
  '3.1': '3.2',
  '3.2': '3.3',
  '3.3': '3.4',
  '4.1': '4.2',
  '4.2': '4.3',
  '4.3': '4.4',
};

const VALID_LEVEL_IDS = new Set(
  CURRICULUM.flatMap(unit => unit.levels.map(level => level.id))
);

const getSystemTheme = (): Theme => {
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
};

const getInitialState = (): AppState => {
  const fallbackTheme = getSystemTheme();
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      return normalizeAndMigrateState(
        parsed,
        VALID_LEVEL_IDS,
        DEFAULT_UNLOCKED_LEVELS,
        fallbackTheme
      );
    }
  } catch (e) {
    console.error('Failed to parse bisigo_state from localStorage:', e);
  }

  return normalizeAndMigrateState(
    null,
    VALID_LEVEL_IDS,
    DEFAULT_UNLOCKED_LEVELS,
    fallbackTheme
  );
};

const mapAuthError = (message: string, lang: Language): string => {
  const lower = message.toLowerCase();
  if (lower.includes('invalid login credentials')) {
    return lang === 'en'
      ? 'Incorrect email or password. Please try again.'
      : 'Email atau kata sandi salah. Silakan coba lagi.';
  }
  if (lower.includes('email not confirmed')) {
    return lang === 'en'
      ? 'Please confirm your email address from the verification link we sent before signing in.'
      : 'Email belum diverifikasi. Silakan klik tautan verifikasi di kotak masuk emailmu terlebih dahulu.';
  }
  if (lower.includes('user already registered')) {
    return lang === 'en'
      ? 'This email is already registered. Try signing in instead.'
      : 'Email ini sudah terdaftar. Silakan masuk ke akunmu.';
  }
  if (lower.includes('password') && lower.includes('6')) {
    return lang === 'en'
      ? 'Password must be at least 6 characters.'
      : 'Kata sandi minimal 6 karakter.';
  }
  return message;
};

const buildSyncSignature = (s: AppState): string =>
  JSON.stringify({
    name: s.user?.name ?? '',
    language: s.language,
    theme: s.theme,
    streak: s.streak,
    lastCompletedDate: s.lastCompletedDate,
    completedDates: s.completedDates,
    xp: s.xp,
    dailyXp: s.dailyXp,
    dailyXpDate: s.dailyXpDate,
    currentCombo: s.currentCombo,
    bestCombo: s.bestCombo,
    perfectLessons: s.perfectLessons,
    unlockedLevels: s.unlockedLevels,
    completedLevels: s.completedLevels,
    characterMastery: s.characterMastery,
  });

const AppContext = createContext<AppContextType | undefined>(undefined);

export const AppProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [state, setState] = useState<AppState>(getInitialState);
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<CloudSyncStatus>('idle');

  const stateRef = useRef<AppState>(state);
  stateRef.current = state;

  // Tracks which Supabase user ID has completed initial cloud fetch so we never overwrite cloud with stale local state
  const hydratedUserIdRef = useRef<string | null>(null);
  const lastSyncedSignatureRef = useRef<string>('');
  const syncTimerRef = useRef<number | null>(null);

  const commitState = (updater: (prev: AppState) => AppState) => {
    setState(prev => {
      const next = updater(prev);
      stateRef.current = next;
      return next;
    });
  };

  const pushStateToCloud = async (userId: string, displayName: string, nextState: AppState) => {
    if (!supabase) return;
    setCloudSyncStatus('syncing');
    try {
      await upsertCloudProgress(userId, displayName, nextState);
      lastSyncedSignatureRef.current = buildSyncSignature(nextState);
      setCloudSyncStatus('synced');
    } catch (err) {
      console.error('Failed to sync progress to Supabase:', err);
      setCloudSyncStatus('error');
    }
  };

  const hydrateFromSupabaseUser = async (
    authUser: SupabaseAuthUser,
    fallbackName?: string
  ) => {
    if (!supabase) return;
    const localSnapshot = stateRef.current;
    const wasGuest = Boolean(localSnapshot.user?.isGuest);
    const metaName =
      typeof authUser.user_metadata?.display_name === 'string'
        ? authUser.user_metadata.display_name.trim()
        : '';

    setCloudSyncStatus('syncing');
    try {
      const cloudRow = await fetchCloudProgress(authUser.id);
      const displayName =
        fallbackName?.trim() ||
        cloudRow?.display_name?.trim() ||
        metaName ||
        authUser.email?.split('@')[0] ||
        'Sahabat BISINDO';

      const nextUser: User = {
        id: authUser.id,
        name: displayName,
        email: authUser.email ?? undefined,
        isGuest: false,
      };

      const merged = mergeCloudAndLocalState({
        local: stateRef.current,
        cloud: cloudRow,
        includeLocalProgress: wasGuest,
        validLevelIds: VALID_LEVEL_IDS,
        defaultUnlocked: DEFAULT_UNLOCKED_LEVELS,
      });

      const finalState: AppState = { ...merged, user: nextUser };
      hydratedUserIdRef.current = authUser.id;
      commitState(() => finalState);

      // Push up immediately if guest migrated progress or cloud row did not exist yet
      if (wasGuest || !cloudRow) {
        await pushStateToCloud(authUser.id, displayName, finalState);
      } else {
        lastSyncedSignatureRef.current = buildSyncSignature(finalState);
        setCloudSyncStatus('synced');
      }
    } catch (err) {
      console.error('Failed to load learner_progress from Supabase:', err);
      const displayName =
        fallbackName?.trim() || metaName || authUser.email?.split('@')[0] || 'Sahabat BISINDO';
      hydratedUserIdRef.current = authUser.id;
      commitState(prev => ({
        ...prev,
        user: {
          id: authUser.id,
          name: displayName,
          email: authUser.email ?? undefined,
          isGuest: false,
        },
      }));
      setCloudSyncStatus('error');
    }
  };

  // Bootstrap and subscribe to Supabase Auth session changes when configured
  useEffect(() => {
    if (!supabase) {
      setAuthLoading(false);
      return;
    }

    let active = true;
    void supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!active) return;
        if (data.session?.user) {
          await hydrateFromSupabaseUser(data.session.user);
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });

    const { data: subscription } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'SIGNED_OUT') {
        hydratedUserIdRef.current = null;
        lastSyncedSignatureRef.current = '';
        setCloudSyncStatus('idle');
        return;
      }
      if (
        (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') &&
        session?.user &&
        hydratedUserIdRef.current !== session.user.id
      ) {
        void hydrateFromSupabaseUser(session.user);
      }
    });

    return () => {
      active = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  // Synchronize theme class and browser theme-color with active state
  useEffect(() => {
    const isDark = state.theme === 'dark';
    document.documentElement.classList.toggle('dark', isDark);
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) {
      meta.setAttribute('content', isDark ? '#0F172A' : '#1A8CFF');
    }
  }, [state.theme]);

  // Synchronize state changes to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (e) {
      console.error('Failed to save bisigo_state to localStorage:', e);
    }
  }, [state]);

  // Debounced cloud sync for authenticated Supabase learners
  useEffect(() => {
    if (!supabase) return;
    const activeUser = state.user;
    if (!activeUser || activeUser.isGuest) return;
    if (hydratedUserIdRef.current !== activeUser.id) return;

    const sig = buildSyncSignature(state);
    if (sig === lastSyncedSignatureRef.current) return;

    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }

    const snapshot = state;
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void pushStateToCloud(activeUser.id, activeUser.name, snapshot);
    }, 500);

    return () => {
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
        syncTimerRef.current = null;
      }
    };
  }, [state]);

  const setLanguage = (language: Language) => {
    commitState(prev => ({ ...prev, language }));
  };

  const setTheme = (theme: Theme) => {
    commitState(prev => ({ ...prev, theme }));
  };

  const toggleTheme = () => {
    commitState(prev => ({ ...prev, theme: prev.theme === 'dark' ? 'light' : 'dark' }));
  };

  const loginAsGuest = () => {
    const guestUser: User = {
      id: `guest_${Date.now()}`,
      name: stateRef.current.language === 'en' ? 'Guest Learner' : 'Tamu Belajar',
      isGuest: true,
    };
    commitState(prev => ({ ...prev, user: guestUser }));
  };

  const loginUser = async (email: string, password: string): Promise<AuthActionResult> => {
    const trimmedEmail = email.trim();
    if (supabase) {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (error) {
        return { error: mapAuthError(error.message, stateRef.current.language) };
      }
      if (data.user) {
        await hydrateFromSupabaseUser(data.user);
      }
      return {};
    }

    const existing = stateRef.current.user;
    const displayName = trimmedEmail.split('@')[0] || 'Sahabat BISINDO';
    const user: User = {
      id: existing?.id || `user_${Date.now()}`,
      name: displayName,
      email: trimmedEmail,
      isGuest: false,
    };
    commitState(prev => ({ ...prev, user }));
    return {};
  };

  const registerUser = async (
    name: string,
    email: string,
    password: string
  ): Promise<AuthActionResult> => {
    const trimmedName = name.trim() || 'Sahabat BISINDO';
    const trimmedEmail = email.trim();

    if (supabase) {
      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: {
          data: { display_name: trimmedName },
        },
      });
      if (error) {
        return { error: mapAuthError(error.message, stateRef.current.language) };
      }
      if (!data.session || !data.user) {
        return { needsEmailConfirmation: true };
      }
      await hydrateFromSupabaseUser(data.user, trimmedName);
      return {};
    }

    // Local fallback guest migration: preserves existing progress
    const user: User = {
      id: `user_${Date.now()}`,
      name: trimmedName,
      email: trimmedEmail,
      isGuest: false,
    };
    commitState(prev => ({ ...prev, user }));
    return {};
  };

  const logout = async (): Promise<void> => {
    const wasRegistered = Boolean(stateRef.current.user && !stateRef.current.user.isGuest);
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }
    hydratedUserIdRef.current = null;
    lastSyncedSignatureRef.current = '';
    setCloudSyncStatus('idle');

    if (supabase && wasRegistered) {
      await supabase.auth.signOut().catch(err => {
        console.error('Supabase signOut error:', err);
      });
    }

    // Clear account progress on registered sign-out so a different account signing in next never inherits it
    commitState(prev =>
      wasRegistered && isSupabaseConfigured
        ? {
            ...prev,
            schemaVersion: CURRENT_SCHEMA_VERSION,
            user: null,
            streak: 0,
            lastCompletedDate: null,
            completedDates: [],
            xp: 0,
            dailyXp: 0,
            dailyXpDate: null,
            currentCombo: 0,
            bestCombo: 0,
            perfectLessons: 0,
            unlockedLevels: [...DEFAULT_UNLOCKED_LEVELS],
            completedLevels: [],
            characterMastery: {},
          }
        : { ...prev, user: null }
    );
  };

  const recordCorrectAnswer = () => {
    const prev = stateRef.current;
    const nextCombo = prev.currentCombo + 1;
    const isNewBest = nextCombo > prev.bestCombo;
    const nextBest = Math.max(prev.bestCombo, nextCombo);
    const milestone = getComboMilestone(nextCombo);
    const milestoneXp = milestone?.bonusXp ?? 0;
    const todayKey = getLocalDateKey();

    commitState(curr => {
      const currDailyXp = curr.dailyXpDate === todayKey ? curr.dailyXp : 0;
      return {
        ...curr,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        currentCombo: nextCombo,
        bestCombo: Math.max(curr.bestCombo, nextCombo),
        xp: curr.xp + milestoneXp,
        dailyXp: currDailyXp + milestoneXp,
        dailyXpDate: milestoneXp > 0 ? todayKey : curr.dailyXpDate,
      };
    });

    return { combo: nextCombo, bestCombo: nextBest, isNewBest, milestone };
  };

  const recordWrongAnswer = () => {
    const brokenCombo = stateRef.current.currentCombo;
    if (brokenCombo > 0) {
      commitState(curr => ({
        ...curr,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        currentCombo: 0,
      }));
    }
    return { brokenCombo };
  };

  const completeLevel = (levelId: string, stats?: LessonPerformanceStats): CompletionReward => {
    const prev = stateRef.current;
    const todayKey = getLocalDateKey();
    const isReplay = prev.completedLevels.includes(levelId);
    const streakUpdate = applyDailyStreak(
      prev.streak,
      prev.lastCompletedDate,
      prev.completedDates,
      todayKey
    );
    const rewardCalc = calculateLessonReward({
      isReplay,
      isCharacterPractice: false,
      stats,
      resultingStreak: streakUpdate.streak,
    });

    const previousXp = prev.xp;
    const newXp = previousXp + rewardCalc.totalXp;
    const previousLevel = getXpLevelInfo(previousXp).level;
    const newLevel = getXpLevelInfo(newXp).level;
    const isNewBestCombo =
      Boolean(stats?.maxSessionCombo) &&
      (stats?.maxSessionCombo ?? 0) >= prev.bestCombo &&
      prev.bestCombo >= 3;

    commitState(curr => {
      const newCompleted = curr.completedLevels.includes(levelId)
        ? curr.completedLevels
        : [...curr.completedLevels, levelId];

      const nextLevelId = LEVEL_FLOW[levelId];
      const newUnlocked = [...curr.unlockedLevels];
      if (nextLevelId && !newUnlocked.includes(nextLevelId)) {
        newUnlocked.push(nextLevelId);
      }

      const currDailyXp = curr.dailyXpDate === todayKey ? curr.dailyXp : 0;

      return {
        ...curr,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        xp: curr.xp + rewardCalc.totalXp,
        dailyXp: currDailyXp + rewardCalc.totalXp,
        dailyXpDate: todayKey,
        streak: streakUpdate.streak,
        lastCompletedDate: streakUpdate.lastCompletedDate,
        completedDates: streakUpdate.completedDates,
        perfectLessons: curr.perfectLessons + (rewardCalc.isPerfect ? 1 : 0),
        completedLevels: newCompleted,
        unlockedLevels: newUnlocked,
      };
    });

    return {
      xpEarned: rewardCalc.totalXp,
      baseXp: rewardCalc.baseXp,
      comboBonus: rewardCalc.comboBonus,
      perfectBonus: rewardCalc.perfectBonus,
      streakBonus: rewardCalc.streakBonus,
      previousXp,
      newXp,
      previousLevel,
      newLevel,
      leveledUp: newLevel > previousLevel,
      streak: streakUpdate.streak,
      streakIncremented: streakUpdate.streakIncremented,
      isPerfect: rewardCalc.isPerfect,
      isNewBestCombo,
      bestCombo: prev.bestCombo,
    };
  };

  const recordCharacterPractice = (signClasses: string[], delta = 34) => {
    const uniqueClasses = Array.from(
      new Set(signClasses.map(s => s.trim()).filter(Boolean))
    );
    if (uniqueClasses.length === 0) return;

    const safeDelta = Number.isFinite(delta) ? Math.round(delta) : 34;

    commitState(prev => {
      const nextMastery = { ...prev.characterMastery };
      for (const signClass of uniqueClasses) {
        const current = nextMastery[signClass] ?? 0;
        nextMastery[signClass] = Math.max(0, Math.min(100, current + safeDelta));
      }
      return {
        ...prev,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        characterMastery: nextMastery,
      };
    });
  };

  const completePracticeSession = (
    signClasses: string[],
    stats?: LessonPerformanceStats,
    delta = 34
  ): CompletionReward => {
    const prev = stateRef.current;
    const todayKey = getLocalDateKey();
    const streakUpdate = applyDailyStreak(
      prev.streak,
      prev.lastCompletedDate,
      prev.completedDates,
      todayKey
    );
    const rewardCalc = calculateLessonReward({
      isReplay: false,
      isCharacterPractice: true,
      stats,
      resultingStreak: streakUpdate.streak,
    });

    const previousXp = prev.xp;
    const newXp = previousXp + rewardCalc.totalXp;
    const previousLevel = getXpLevelInfo(previousXp).level;
    const newLevel = getXpLevelInfo(newXp).level;
    const uniqueClasses = Array.from(new Set(signClasses.map(s => s.trim()).filter(Boolean)));
    const safeDelta = Number.isFinite(delta) ? Math.round(delta) : 34;

    commitState(curr => {
      const nextMastery = { ...curr.characterMastery };
      for (const signClass of uniqueClasses) {
        const current = nextMastery[signClass] ?? 0;
        nextMastery[signClass] = Math.max(0, Math.min(100, current + safeDelta));
      }
      const currDailyXp = curr.dailyXpDate === todayKey ? curr.dailyXp : 0;

      return {
        ...curr,
        schemaVersion: CURRENT_SCHEMA_VERSION,
        xp: curr.xp + rewardCalc.totalXp,
        dailyXp: currDailyXp + rewardCalc.totalXp,
        dailyXpDate: todayKey,
        streak: streakUpdate.streak,
        lastCompletedDate: streakUpdate.lastCompletedDate,
        completedDates: streakUpdate.completedDates,
        perfectLessons: curr.perfectLessons + (rewardCalc.isPerfect ? 1 : 0),
        characterMastery: nextMastery,
      };
    });

    return {
      xpEarned: rewardCalc.totalXp,
      baseXp: rewardCalc.baseXp,
      comboBonus: rewardCalc.comboBonus,
      perfectBonus: rewardCalc.perfectBonus,
      streakBonus: rewardCalc.streakBonus,
      previousXp,
      newXp,
      previousLevel,
      newLevel,
      leveledUp: newLevel > previousLevel,
      streak: streakUpdate.streak,
      streakIncremented: streakUpdate.streakIncremented,
      isPerfect: rewardCalc.isPerfect,
      isNewBestCombo:
        Boolean(stats?.maxSessionCombo) &&
        (stats?.maxSessionCombo ?? 0) >= prev.bestCombo &&
        prev.bestCombo >= 3,
      bestCombo: prev.bestCombo,
    };
  };

  const getCharacterMastery = (signClass: string): number => {
    const trimmed = signClass.trim();
    if (!trimmed) return 0;
    const direct = state.characterMastery[trimmed];
    if (typeof direct === 'number') {
      return Math.max(0, Math.min(100, direct));
    }
    const lower = trimmed.toLowerCase();
    for (const [key, val] of Object.entries(state.characterMastery)) {
      if (key.toLowerCase() === lower) {
        return Math.max(0, Math.min(100, val));
      }
    }
    return 0;
  };

  const resetProgress = () => {
    const activeUser = stateRef.current.user;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
      syncTimerRef.current = null;
    }

    const resetState: AppState = {
      ...stateRef.current,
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
      unlockedLevels: [...DEFAULT_UNLOCKED_LEVELS],
      completedLevels: [],
      characterMastery: {},
    };

    commitState(() => resetState);

    if (supabase && activeUser && !activeUser.isGuest) {
      void pushStateToCloud(activeUser.id, activeUser.name, resetState);
    }
  };

  // Quick translation helper
  const t = (idText: string, enText: string) => {
    return state.language === 'en' ? enText : idText;
  };

  return (
    <AppContext.Provider
      value={{
        ...state,
        isCloudEnabled: isSupabaseConfigured,
        authLoading,
        cloudSyncStatus,
        setLanguage,
        setTheme,
        toggleTheme,
        loginAsGuest,
        loginUser,
        registerUser,
        logout,
        recordCorrectAnswer,
        recordWrongAnswer,
        completeLevel,
        completePracticeSession,
        recordCharacterPractice,
        getCharacterMastery,
        resetProgress,
        t,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = (): AppContextType => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
