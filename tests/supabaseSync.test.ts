import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeCloudAndLocalState,
  toProgressRow,
  type LearnerProgressRow,
} from '../src/lib/supabase.ts';
import type { AppState } from '../src/types.ts';
import { CURRENT_SCHEMA_VERSION } from '../src/utils/stateMigration.ts';

const VALID_LEVELS = new Set(['1.1', '1.2', '1.3', '2.1', '3.1', '4.1']);
const DEFAULTS = ['1.1', '2.1', '3.1', '4.1'];

function makeState(overrides: Partial<AppState> = {}): AppState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    user: null,
    language: 'id',
    theme: 'light',
    streak: 0,
    lastCompletedDate: null,
    completedDates: [],
    xp: 0,
    dailyXp: 0,
    dailyXpDate: null,
    currentCombo: 0,
    bestCombo: 0,
    perfectLessons: 0,
    unlockedLevels: [...DEFAULTS],
    completedLevels: [],
    characterMastery: {},
    ...overrides,
  };
}

test('toProgressRow serializes AppState cleanly and enforces best_combo >= current_combo', () => {
  const row = toProgressRow(
    '00000000-0000-0000-0000-000000000001',
    '  Budi  ',
    makeState({
      streak: 4,
      lastCompletedDate: '2026-12-01',
      completedDates: ['2026-11-30', '2026-11-29', 'invalid'],
      xp: 120,
      dailyXp: 35,
      dailyXpDate: '2026-12-01',
      currentCombo: 7,
      bestCombo: 5,
      completedLevels: ['1.1', '1.1'],
    })
  );

  assert.equal(row.display_name, 'Budi');
  assert.deepEqual(row.completed_dates, ['2026-11-29', '2026-11-30', '2026-12-01']);
  assert.equal(row.current_combo, 7);
  assert.equal(row.best_combo, 7);
  assert.deepEqual(row.completed_levels, ['1.1']);
});

test('mergeCloudAndLocalState uses cloud as source of truth for returning user sign-in', () => {
  const local = makeState({ xp: 999, streak: 9, completedLevels: ['1.1'] });
  const cloud: LearnerProgressRow = {
    user_id: 'u1',
    display_name: 'Sari',
    language: 'en',
    theme: 'dark',
    streak: 3,
    last_completed_date: '2026-12-01',
    completed_dates: ['2026-11-29', '2026-11-30', '2026-12-01'],
    xp: 85,
    daily_xp: 20,
    daily_xp_date: '2026-12-01',
    current_combo: 4,
    best_combo: 6,
    perfect_lessons: 2,
    unlocked_levels: ['1.1', '1.2', '9.9'],
    completed_levels: ['1.1', 'bad'],
    character_mastery: { A: 68, B: 140 },
  };

  const merged = mergeCloudAndLocalState({
    local,
    cloud,
    includeLocalProgress: false,
    validLevelIds: VALID_LEVELS,
    defaultUnlocked: DEFAULTS,
  });

  assert.equal(merged.xp, 85);
  assert.equal(merged.streak, 3);
  assert.equal(merged.language, 'en');
  assert.equal(merged.theme, 'dark');
  assert.deepEqual(merged.completedDates, ['2026-11-29', '2026-11-30', '2026-12-01']);
  assert.deepEqual(merged.completedLevels, ['1.1']);
  assert.deepEqual(merged.unlockedLevels, ['1.1', '2.1', '3.1', '4.1', '1.2']);
  assert.deepEqual(merged.characterMastery, { A: 68, B: 100 });
});

test('mergeCloudAndLocalState merges guest progress non-destructively into cloud row', () => {
  const guestLocal = makeState({
    user: { id: 'guest_1', name: 'Tamu', isGuest: true },
    streak: 2,
    lastCompletedDate: '2026-12-01',
    completedDates: ['2026-11-30', '2026-12-01'],
    xp: 60,
    dailyXp: 40,
    dailyXpDate: '2026-12-01',
    currentCombo: 5,
    bestCombo: 5,
    perfectLessons: 1,
    unlockedLevels: ['1.1', '1.2', '2.1', '3.1', '4.1'],
    completedLevels: ['1.1'],
    characterMastery: { A: 68, C: 34 },
  });

  const existingCloud: LearnerProgressRow = {
    user_id: 'u1',
    display_name: 'Sari',
    language: 'id',
    theme: 'light',
    streak: 1,
    last_completed_date: '2026-11-29',
    completed_dates: ['2026-11-29'],
    xp: 45,
    daily_xp: 20,
    daily_xp_date: '2026-11-29',
    current_combo: 2,
    best_combo: 8,
    perfect_lessons: 0,
    unlocked_levels: ['1.1', '2.1', '3.1', '4.1'],
    completed_levels: ['2.1'],
    character_mastery: { A: 34, B: 100 },
  };

  const merged = mergeCloudAndLocalState({
    local: guestLocal,
    cloud: existingCloud,
    includeLocalProgress: true,
    validLevelIds: VALID_LEVELS,
    defaultUnlocked: DEFAULTS,
  });

  assert.equal(merged.xp, 60);
  assert.equal(merged.streak, 2);
  assert.equal(merged.lastCompletedDate, '2026-12-01');
  assert.deepEqual(merged.completedDates, ['2026-11-29', '2026-11-30', '2026-12-01']);
  assert.equal(merged.dailyXp, 40);
  assert.equal(merged.bestCombo, 8);
  assert.equal(merged.currentCombo, 5);
  assert.deepEqual(merged.completedLevels, ['2.1', '1.1']);
  assert.deepEqual(merged.characterMastery, { A: 68, B: 100, C: 34 });
});
