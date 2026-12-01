import React from 'react';
import { useApp } from '../context/AppContext';
import { DuoButton } from './DuoButton';
import {
  DAILY_XP_GOAL,
  getLocalDateKey,
  getStreakStatus,
  getWeekCalendar,
  getXpLevelInfo,
} from '../utils/progression';
import {
  Flame,
  Lightning,
  Trophy,
  Check,
  Crown,
  Sparkle,
} from '@phosphor-icons/react';

export const UserStatusCard: React.FC = () => {
  const {
    user,
    streak,
    lastCompletedDate,
    completedDates,
    xp,
    dailyXp,
    dailyXpDate,
    currentCombo,
    bestCombo,
    perfectLessons,
    completedLevels,
    characterMastery,
    language,
    setLanguage,
    t,
  } = useApp();

  const todayKey = getLocalDateKey();
  const streakInfo = getStreakStatus(streak, lastCompletedDate, todayKey);
  const weekDays = getWeekCalendar(completedDates, lastCompletedDate);
  const levelInfo = getXpLevelInfo(xp);

  const daysId = ['M', 'S', 'S', 'R', 'K', 'J', 'S'];
  const daysEn = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  const dayLabels = language === 'en' ? daysEn : daysId;

  const todayXp = dailyXpDate === todayKey ? dailyXp : 0;
  const xpQuestProgress = Math.min(todayXp, DAILY_XP_GOAL);
  const xpQuestPercent = Math.round((xpQuestProgress / DAILY_XP_GOAL) * 100);

  const practicedCharactersCount = Object.values(characterMastery).filter(v => v > 0).length;
  const practicedSignsProgress = Math.min(
    3,
    completedLevels.length * 3 + practicedCharactersCount
  );
  const practicedSignsPercent = Math.round((practicedSignsProgress / 3) * 100);

  return (
    <div className="space-y-5 w-80 shrink-0 select-none">
      {/* 1. Top Status Row: Language Pill, Streak, XP */}
      <div className="flex items-center justify-between px-2 py-1">
        <div className="inline-flex rounded-xl border-2 border-[#E2E8F0] dark:border-[#334155] p-0.5 bg-[#F8FAFC] dark:bg-[#1E293B]">
          <button
            type="button"
            onClick={() => setLanguage('id')}
            className={`px-2.5 py-1 text-xs font-black rounded-lg transition-colors ${
              language === 'id'
                ? 'bg-white dark:bg-[#0F172A] text-[#1A8CFF] dark:text-[#60B2FF] shadow-sm'
                : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-[#F8FAFC]'
            }`}
          >
            ID
          </button>
          <button
            type="button"
            onClick={() => setLanguage('en')}
            className={`px-2.5 py-1 text-xs font-black rounded-lg transition-colors ${
              language === 'en'
                ? 'bg-white dark:bg-[#0F172A] text-[#3B5BDB] dark:text-[#8EA4FF] shadow-sm'
                : 'text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E293B] dark:hover:text-[#F8FAFC]'
            }`}
          >
            EN
          </button>
        </div>

        <div
          className={`flex items-center gap-1.5 font-black text-lg ${
            streakInfo.isActiveToday
              ? 'text-[#FF9600]'
              : streakInfo.status === 'at-risk'
              ? 'text-[#E68A00]'
              : 'text-[#94A3B8] dark:text-[#64748B]'
          }`}
        >
          <Flame
            size={24}
            weight="fill"
            className={
              streakInfo.isActiveToday
                ? 'text-[#FF9600]'
                : streakInfo.status === 'at-risk'
                ? 'text-[#FF9600] animate-pulse'
                : 'text-[#CBD5E1] dark:text-[#475569]'
            }
          />
          <span>{streakInfo.effectiveStreak}</span>
        </div>

        <div className="flex items-center gap-1.5 font-black text-lg text-[#1A8CFF]">
          <Lightning size={24} weight="fill" className="text-[#1A8CFF]" />
          <span>{xp}</span>
        </div>
      </div>

      {/* 1B. XP Level & Combo Card */}
      <div className="border-2 border-[#E2E8F0] dark:border-[#334155] rounded-2xl p-4 bg-white dark:bg-[#1E293B] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-[#FFF8DB] dark:bg-[#FFC800]/15 border-2 border-[#FFC800] flex items-center justify-center text-[#E5B400] dark:text-[#FFD43B] shrink-0">
              <Crown size={18} weight="fill" />
            </div>
            <div className="min-w-0">
              <span className="text-[11px] font-black uppercase tracking-wider text-[#94A3B8] dark:text-[#64748B] block">
                LEVEL {levelInfo.level}
              </span>
              <p className="font-black text-sm text-[#1E293B] dark:text-[#F8FAFC] truncate">
                {language === 'en' ? levelInfo.titleEn : levelInfo.titleId}
              </p>
            </div>
          </div>
          <span className="text-xs font-black text-[#1A8CFF] dark:text-[#60B2FF] shrink-0">
            {levelInfo.xpInLevel}/{levelInfo.xpNeededForLevel} XP
          </span>
        </div>

        <div className="h-3 w-full bg-[#E2E8F0] dark:bg-[#0F172A] rounded-full overflow-hidden p-0.5">
          <div
            className="h-full bg-gradient-to-r from-[#1A8CFF] to-[#38D9A9] rounded-full transition-all duration-500"
            style={{ width: `${Math.max(4, levelInfo.progressPercent)}%` }}
          />
        </div>

        <div className="grid grid-cols-2 gap-2 pt-0.5">
          <div
            className={`px-3 py-2 rounded-xl border-2 flex items-center justify-between ${
              currentCombo >= 3
                ? 'bg-[#FFF3E0] dark:bg-[#FF9600]/15 border-[#FF9600] text-[#E65100] dark:text-[#FFB74D]'
                : 'bg-[#F8FAFC] dark:bg-[#162032] border-[#E2E8F0] dark:border-[#334155] text-[#1E293B] dark:text-[#F8FAFC]'
            }`}
          >
            <span className="text-[11px] font-extrabold opacity-80">
              {t('Kombo Aktif', 'Live Combo')}
            </span>
            <span className="font-black text-sm flex items-center gap-0.5">
              <Flame size={14} weight="fill" className={currentCombo > 0 ? 'text-[#FF9600]' : 'text-[#94A3B8]'} />
              {currentCombo}x
            </span>
          </div>

          <div className="px-3 py-2 rounded-xl border-2 bg-[#F8FAFC] dark:bg-[#162032] border-[#E2E8F0] dark:border-[#334155] text-[#1E293B] dark:text-[#F8FAFC] flex items-center justify-between">
            <span className="text-[11px] font-extrabold text-[#64748B] dark:text-[#94A3B8]">
              {t('Rekor', 'Best')}
            </span>
            <span className="font-black text-sm text-[#E5B400] dark:text-[#FFD43B] flex items-center gap-0.5">
              <Sparkle size={14} weight="fill" />
              {bestCombo}x
            </span>
          </div>
        </div>
      </div>

      {/* 2. Daily Streak Widget Card */}
      <div className="border-2 border-[#E2E8F0] dark:border-[#334155] rounded-2xl p-5 bg-white dark:bg-[#1E293B] space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="font-extrabold text-base text-[#1E293B] dark:text-[#F8FAFC]">
            {t('Hari Beruntun', 'Daily Streak')}
          </h3>
          <span
            className={`text-xs font-black uppercase tracking-wide ${
              streakInfo.isActiveToday
                ? 'text-[#FF9600]'
                : streakInfo.status === 'at-risk'
                ? 'text-[#E68A00]'
                : 'text-[#94A3B8]'
            }`}
          >
            {streakInfo.effectiveStreak} {t('HARI', 'DAYS')}
          </span>
        </div>

        <div className="grid grid-cols-7 gap-1.5 text-center">
          {weekDays.map((day, idx) => (
            <div key={day.dateKey} className="flex flex-col items-center gap-1.5">
              <span
                className={`text-[11px] font-black ${
                  day.isToday
                    ? 'text-[#FF9600]'
                    : 'text-[#94A3B8] dark:text-[#64748B]'
                }`}
              >
                {dayLabels[idx]}
              </span>
              <div
                className={`w-8 h-8 rounded-full flex items-center justify-center font-black text-xs transition-all ${
                  day.isCompleted
                    ? 'bg-[#FF9600] text-white shadow-[0_2px_0_#CC7800]'
                    : day.isToday
                    ? 'border-2 border-dashed border-[#FF9600] text-[#FF9600] bg-[#FFF8DB] dark:bg-[#FF9600]/15'
                    : 'border-2 border-[#E2E8F0] dark:border-[#334155] text-[#94A3B8] bg-[#F8FAFC] dark:bg-[#162032]'
                }`}
              >
                {day.isCompleted ? (
                  <Check size={16} weight="bold" />
                ) : (
                  <Flame
                    size={14}
                    weight="fill"
                    className={
                      day.isToday
                        ? 'text-[#FF9600]'
                        : 'text-[#CBD5E1] dark:text-[#475569]'
                    }
                  />
                )}
              </div>
            </div>
          ))}
        </div>

        <p className="text-xs text-[#64748B] dark:text-[#94A3B8] font-bold text-center">
          {streakInfo.isActiveToday
            ? t(
                `Streak ${streakInfo.effectiveStreak} hari aman hari ini! Bonus +5 XP aktif.`,
                `${streakInfo.effectiveStreak}-day streak locked in today! Keep the fire burning.`
              )
            : streakInfo.status === 'at-risk'
            ? t(
                `Selesaikan 1 latihan hari ini agar streak ${streakInfo.effectiveStreak} harimu tidak padam!`,
                `Finish 1 lesson today to keep your ${streakInfo.effectiveStreak}-day streak alive!`
              )
            : streakInfo.status === 'broken'
            ? t(
                'Streak sempat padam. Selesaikan 1 level hari ini untuk menyalakannya lagi!',
                'Streak cooled down. Complete 1 lesson today to reignite it!'
              )
            : t(
                'Selesaikan 1 level hari ini untuk menyalakan apimu!',
                'Complete 1 level today to ignite your streak!'
              )}
        </p>
      </div>

      {/* 3. Daily Quests Card */}
      <div className="border-2 border-[#E2E8F0] dark:border-[#334155] rounded-2xl p-5 bg-white dark:bg-[#1E293B] space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Trophy size={22} weight="fill" className="text-[#FFC800]" />
            <h3 className="font-extrabold text-base text-[#1E293B] dark:text-[#F8FAFC]">
              {t('Target Harian', 'Daily Quests')}
            </h3>
          </div>
          {perfectLessons > 0 && (
            <span className="text-[11px] font-black text-[#0CA678] dark:text-[#38D9A9] bg-[#E6FCF5] dark:bg-[#0B2B23] px-2 py-0.5 rounded-lg">
              ✦ {perfectLessons} {t('Sempurna', 'Flawless')}
            </span>
          )}
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-extrabold">
            <span className="text-[#1E293B] dark:text-[#F8FAFC]">
              {t(`Dapatkan ${DAILY_XP_GOAL} XP Hari Ini`, `Earn ${DAILY_XP_GOAL} XP Today`)}
            </span>
            <span className="text-[#64748B] dark:text-[#94A3B8]">
              {xpQuestProgress} / {DAILY_XP_GOAL} XP
            </span>
          </div>
          <div className="h-3 w-full bg-[#E2E8F0] dark:bg-[#0F172A] rounded-full overflow-hidden p-0.5 relative">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                xpQuestPercent >= 100 ? 'bg-[#12B886]' : 'bg-[#1A8CFF]'
              }`}
              style={{ width: `${xpQuestPercent}%` }}
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="flex justify-between text-xs font-extrabold">
            <span className="text-[#1E293B] dark:text-[#F8FAFC]">
              {t('Praktikkan 3 Isyarat Kamera', 'Practice 3 Camera Signs')}
            </span>
            <span className="text-[#64748B] dark:text-[#94A3B8]">
              {practicedSignsProgress} / 3
            </span>
          </div>
          <div className="h-3 w-full bg-[#E2E8F0] dark:bg-[#0F172A] rounded-full overflow-hidden p-0.5 relative">
            <div
              className="h-full bg-[#3B5BDB] rounded-full transition-all duration-300"
              style={{ width: `${practicedSignsPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* 4. Guest Profile Prompt Card */}
      {user?.isGuest && (
        <div className="border-2 border-[#1A8CFF] rounded-2xl p-5 bg-[#E6F3FF] dark:bg-[#1A8CFF]/15 space-y-3">
          <h4 className="font-black text-lg text-[#0066CC] dark:text-[#60B2FF]">
            {t('Simpan Progresmu!', 'Create a Profile!')}
          </h4>
          <p className="text-xs text-[#1E293B] dark:text-[#E2E8F0] font-bold leading-relaxed">
            {t(
              'Buat profil gratis untuk menyimpan streak, rekor kombo, dan level XP-mu.',
              'Create a free profile to save your streak, combo record, and XP level.'
            )}
          </p>
          <div className="space-y-2 pt-1">
            <DuoButton variant="blue" size="md" fullWidth to="/auth">
              {t('BUAT PROFIL', 'CREATE PROFILE')}
            </DuoButton>
            <DuoButton variant="white-blue" size="md" fullWidth to="/auth">
              {t('MASUK', 'SIGN IN')}
            </DuoButton>
          </div>
        </div>
      )}
    </div>
  );
};
