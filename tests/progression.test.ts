import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDailyStreak,
  calculateLessonReward,
  diffCalendarDays,
  getComboMilestone,
  getStreakStatus,
  getWeekCalendar,
  getXpLevelInfo,
} from '../src/utils/progression.ts';
import { normalizeAndMigrateState, CURRENT_SCHEMA_VERSION } from '../src/utils/stateMigration.ts';

test('streak increments on consecutive days, stays idempotent same day, and resets after gap', () => {
  assert.equal(diffCalendarDays('2026-11-30', '2026-12-01'), 1);

  const day1 = applyDailyStreak(0, null, [], '2026-11-29');
  assert.equal(day1.streak, 1);
  assert.equal(day1.streakIncremented, true);
  assert.deepEqual(day1.completedDates, ['2026-11-29']);

  const day1Again = applyDailyStreak(day1.streak, day1.lastCompletedDate, day1.completedDates, '2026-11-29');
  assert.equal(day1Again.streak, 1);
  assert.equal(day1Again.streakIncremented, false);

  const day2 = applyDailyStreak(day1.streak, day1.lastCompletedDate, day1.completedDates, '2026-11-30');
  assert.equal(day2.streak, 2);
  assert.equal(day2.streakIncremented, true);
  assert.deepEqual(day2.completedDates, ['2026-11-29', '2026-11-30']);

  // At-risk on next day before completion, broken after 2-day gap
  assert.deepEqual(getStreakStatus(2, '2026-11-30', '2026-12-01'), {
    effectiveStreak: 2,
    status: 'at-risk',
    isActiveToday: false,
  });
  assert.deepEqual(getStreakStatus(2, '2026-11-30', '2026-12-02'), {
    effectiveStreak: 0,
    status: 'broken',
    isActiveToday: false,
  });

  const restarted = applyDailyStreak(2, '2026-11-30', day2.completedDates, '2026-12-02');
  assert.equal(restarted.streak, 1);
  assert.equal(restarted.streakIncremented, true);
});

test('getWeekCalendar marks completed days in the current week accurately', () => {
  // 2026-12-02 is Wednesday (day index 3)
  const wednesday = new Date(2026, 11, 2, 12, 0, 0);
  const week = getWeekCalendar(['2026-11-30', '2026-12-01'], '2026-12-01', wednesday);
  assert.equal(week.length, 7);
  assert.equal(week[1].isCompleted, true); // Mon 2026-11-30
  assert.equal(week[2].isCompleted, true); // Tue 2026-12-01
  assert.equal(week[3].isToday, true);     // Wed 2026-12-02
  assert.equal(week[3].isCompleted, false);
  assert.equal(week[4].isFuture, true);
});

test('combo milestones fire at 3x, 5x, and every 5x from 10x upward', () => {
  assert.equal(getComboMilestone(1), null);
  assert.equal(getComboMilestone(2), null);
  assert.equal(getComboMilestone(3)?.tier, 'spark');
  assert.equal(getComboMilestone(4), null);

  const m5 = getComboMilestone(5);
  assert.equal(m5?.tier, 'fire');
  assert.equal(m5?.bonusXp, 5);

  const m10 = getComboMilestone(10);
  assert.equal(m10?.tier, 'legend');
  assert.equal(m10?.bonusXp, 10);

  assert.equal(getComboMilestone(12), null);
  assert.equal(getComboMilestone(15)?.tier, 'legend');
});

test('XP level curve and lesson reward breakdown reward accuracy, combo, and streaks', () => {
  const lv1 = getXpLevelInfo(0);
  assert.equal(lv1.level, 1);
  assert.equal(lv1.xpToNext, 50);

  const lv2 = getXpLevelInfo(50);
  assert.equal(lv2.level, 2);

  const lv6 = getXpLevelInfo(520);
  assert.equal(lv6.level, 6);
  assert.equal(getXpLevelInfo(720).level, 7);

  const flawless = calculateLessonReward({
    isReplay: false,
    isCharacterPractice: false,
    stats: { correctCount: 6, mistakes: 0, skippedCount: 0, maxSessionCombo: 6 },
    resultingStreak: 3,
  });
  assert.equal(flawless.baseXp, 20);
  assert.equal(flawless.comboBonus, 12);
  assert.equal(flawless.perfectBonus, 10);
  assert.equal(flawless.streakBonus, 5);
  assert.equal(flawless.totalXp, 47);
  assert.equal(flawless.isPerfect, true);

  // Skipped or mistaken session gets no perfect bonus; replay uses 10 base XP
  const withMistake = calculateLessonReward({
    isReplay: true,
    isCharacterPractice: false,
    stats: { correctCount: 4, mistakes: 1, skippedCount: 0, maxSessionCombo: 10 },
    resultingStreak: 1,
  });
  assert.equal(withMistake.baseXp, 10);
  assert.equal(withMistake.comboBonus, 15); // capped at 15
  assert.equal(withMistake.perfectBonus, 0);
  assert.equal(withMistake.streakBonus, 0);
  assert.equal(withMistake.isPerfect, false);
});

test('stateMigration normalizes combo, dailyXp, and completedDates safely', () => {
  const normalized = normalizeAndMigrateState(
    {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      streak: 3,
      lastCompletedDate: '2026-12-01',
      completedDates: ['2026-11-30', 'bad-date', '2026-11-30'],
      xp: 90,
      dailyXp: 25,
      dailyXpDate: '2026-12-01',
      currentCombo: 6,
      bestCombo: 4, // must bump to >= currentCombo
      perfectLessons: -2,
    },
    new Set(['1.1', '2.1', '3.1', '4.1']),
    ['1.1', '2.1', '3.1', '4.1']
  );

  assert.deepEqual(normalized.completedDates, ['2026-11-30', '2026-12-01']);
  assert.equal(normalized.currentCombo, 6);
  assert.equal(normalized.bestCombo, 6);
  assert.equal(normalized.dailyXp, 25);
  assert.equal(normalized.perfectLessons, 0);
});
