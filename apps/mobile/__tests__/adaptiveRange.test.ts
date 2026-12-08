import { computeGoalStreak, parseLocalDate } from '@jota/domain';
import { quickAdd } from '../src/features/logging/actions';
import { completeOnboarding, setAdaptiveRange, setOnboardingGoal, setOnboardingWeight } from '../src/features/profile/actions';
import { buildWidgetSnapshot } from '../src/services/widget/widgetBridge';
import { getState, initialAppData, setState, useAppStore } from '../src/state/appStore';
import { selectDay, selectRangeForDate, selectTotalsByDate } from '../src/state/selectors';
import { zustandStorage } from '../src/state/storage';

// 2026-12-07 is Monday; 2026-12-08 is Tuesday.
const MON = '2026-12-07';
const TUE = '2026-12-08';

beforeEach(() => {
  setState(initialAppData(), true);
  setOnboardingGoal('build_muscle');
  setOnboardingWeight(160, 'lb');
  completeOnboarding({ min: 140, max: 160 }, true);
});

test('adaptive_range defaults to false and toggles cleanly', () => {
  expect(getState().profile!.adaptive_range).toBe(false);
  setAdaptiveRange(true);
  expect(getState().profile!.adaptive_range).toBe(true);
  setAdaptiveRange(false);
  expect(getState().profile!.adaptive_range).toBe(false);
});

test('selectDay and buildWidgetSnapshot use adjusted range when enabled', () => {
  quickAdd({ grams: 100, date: MON }); // 40g behind on Monday

  // Off: Tuesday stays at 140-160g
  expect(selectDay(getState(), TUE).range).toEqual({ min: 140, max: 160 });

  // On: Tuesday shifts +7g to 147-167g
  setAdaptiveRange(true);
  const tue = selectDay(getState(), TUE);
  expect(tue.range).toEqual({ min: 147, max: 167 });
  expect(tue.adaptive.delta).toBe(7);
  expect(tue.adaptive.weeklyBalance).toBe(-40);

  const snapshot = buildWidgetSnapshot(parseLocalDate(TUE));
  expect(snapshot.goalMin).toBe(147);
  expect(snapshot.goalMax).toBe(167);
  expect(snapshot.toGoal).toBe(147);
});

test('streaks use the adjusted floor when adaptive_range is enabled', () => {
  // Monday: 185g (+45g ahead) -> Tuesday eases -8g to 132-152g
  quickAdd({ grams: 185, date: MON });
  quickAdd({ grams: 135, date: TUE }); // Above 132g adjusted floor, below 140g base
  setAdaptiveRange(true);

  const totals = selectTotalsByDate(getState());
  const rangeForDate = selectRangeForDate(getState());
  expect(computeGoalStreak(totals, TUE, rangeForDate(TUE).min, rangeForDate)).toBe(2);

  // Turning adaptive_range off reverts Tuesday to 140g base
  setAdaptiveRange(false);
  const baseRangeForDate = selectRangeForDate(getState());
  expect(computeGoalStreak(totals, TUE, baseRangeForDate(TUE).min, baseRangeForDate)).toBe(1);
});

test('older persisted profiles without adaptive_range default to false on migration', async () => {
  const raw = JSON.parse(zustandStorage.getItem('jota-app') as string);
  raw.version = 10;
  delete raw.state.profile.adaptive_range;
  zustandStorage.setItem('jota-app', JSON.stringify(raw));
  await useAppStore.persist.rehydrate();
  expect(getState().profile!.adaptive_range).toBe(false);
});
