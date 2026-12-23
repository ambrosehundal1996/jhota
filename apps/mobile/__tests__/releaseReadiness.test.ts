import { foodFitsBoth, scalePortion } from '@jota/domain';
import { addFoodLog, relogRecent, resetRelogGuard, undoLogs } from '../src/features/logging/actions';
import { completeOnboarding, setOnboardingGoal, setOnboardingWeight, setShowCalories } from '../src/features/profile/actions';
import { buildWidgetSnapshot } from '../src/services/widget/widgetBridge';
import { getState, initialAppData, useAppStore } from '../src/state/appStore';
import { selectDay, selectRecents, selectTotalsByDate } from '../src/state/selectors';
import type { LoggableFood } from '../src/types/models';

const DATE = '2026-12-22';

function food(overrides: Partial<LoggableFood> = {}): LoggableFood {
  return {
    food_name: 'Chicken wrap',
    brand: null,
    serving_quantity: 1,
    serving_unit: 'wrap',
    serving_description: '1 wrap',
    serving_grams: null,
    protein_g: 110,
    calories: 900,
    carbs_g: null,
    fat_g: null,
    external_provider: null,
    external_food_id: null,
    custom_food_id: null,
    barcode: null,
    ...overrides,
  };
}

beforeEach(() => {
  useAppStore.setState(initialAppData(), true);
  resetRelogGuard();
  setOnboardingGoal('build_muscle');
  setOnboardingWeight(185, 'lb');
  completeOnboarding({ min: 141, max: 176 }, false);
});

test('combined logging adds protein and calories without treating the day as complete early', () => {
  setShowCalories(true);
  addFoodLog({ food: food({ food_name: 'Breakfast', protein_g: 60, calories: 450 }), date: DATE, source: 'search' });
  addFoodLog({ food: food(), date: DATE, source: 'recent' });
  const day = selectDay(getState(), DATE);
  expect(Math.round(day.total.total)).toBe(170);
  const calories = day.logs.reduce((sum, log) => sum + (log.calories ?? 0), 0);
  expect(calories).toBe(1350);
  expect(1500 - calories).toBe(150);
  expect(day.status.reached).toBe(true);
});

test('half portion scales protein and calories and leaves missing calories missing', () => {
  expect(scalePortion(110, 900, 0.5)).toEqual({ proteinG: 55, calories: 450 });
  expect(scalePortion(110, null, 0.5).calories).toBeNull();
});

test('undo restores totals after a recent food is logged', () => {
  addFoodLog({ food: food({ protein_g: 60, calories: 450, food_name: 'Eggs' }), date: DATE, source: 'search' });
  const before = selectTotalsByDate(getState())[DATE];
  const recent = selectRecents(getState(), 5)[0]!;
  const logged = relogRecent(recent, DATE, 'app_today_recents');
  expect(logged).toBeTruthy();
  undoLogs([logged!.id]);
  expect(selectTotalsByDate(getState())[DATE]).toBe(before);
  expect(getState().logs[logged!.id]?.deleted_at).toBeTruthy();
});

test('missing calories are not stored as zero and incomplete days stay incomplete', () => {
  setShowCalories(true);
  const log = addFoodLog({
    food: food({ food_name: 'Salad', protein_g: 12, calories: null }),
    date: DATE,
    source: 'search',
  });
  expect(log?.protein_g).toBe(12);
  expect(log?.calories).toBeNull();
  const snapshot = buildWidgetSnapshot(new Date(2026, 11, 22, 12));
  expect(snapshot.caloriesComplete).toBe(false);
  expect(
    foodFitsBoth({
      showCalories: true,
      proteinG: 12,
      range: { min: 141, max: 176 },
      caloriesEaten: null,
      calorieGoal: 1500,
      caloriesComplete: false,
      foodProteinG: 110,
      foodCalories: 900,
    }),
  ).toBe(false);
});

test('protein-only snapshots omit calorie values on shortcuts', () => {
  addFoodLog({ food: food(), date: DATE, source: 'search' });
  const snapshot = buildWidgetSnapshot(new Date(2026, 11, 22, 12));
  expect(snapshot.showCalories).toBe(false);
  expect(snapshot.calories).toBeNull();
  expect(snapshot.recents[0]?.calories).toBeNull();
});

test('rapid duplicate shortcut taps are ignored and a later serving still logs', () => {
  addFoodLog({ food: food(), date: DATE, source: 'search' });
  const recent = selectRecents(getState(), 5)[0]!;
  const first = relogRecent(recent, DATE);
  const duplicate = relogRecent(recent, DATE);
  expect(first).toBeTruthy();
  expect(duplicate).toBeUndefined();
  resetRelogGuard();
  const later = relogRecent(recent, DATE);
  expect(later).toBeTruthy();
});
