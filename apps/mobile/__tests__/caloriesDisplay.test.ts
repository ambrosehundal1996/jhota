import { addFoodLog, quickAdd, updateFoodLog } from '../src/features/logging/actions';
import { completeOnboarding, setOnboardingGoal, setOnboardingWeight, setShowCalories } from '../src/features/profile/actions';
import { buildWidgetSnapshot } from '../src/services/widget/widgetBridge';
import { getState, initialAppData, useAppStore } from '../src/state/appStore';
import type { LoggableFood } from '../src/types/models';

const DATE = '2026-10-09';
const now = new Date(2026, 9, 9, 12);

function food(overrides: Partial<LoggableFood> = {}): LoggableFood {
  return {
    food_name: 'Chicken',
    brand: null,
    serving_quantity: 1,
    serving_unit: 'serving',
    serving_description: '1 serving',
    serving_grams: 100,
    protein_g: 30,
    calories: 180,
    carbs_g: null,
    fat_g: null,
    external_provider: 'usda',
    external_food_id: 'c1',
    custom_food_id: null,
    barcode: null,
    ...overrides,
  };
}

beforeEach(() => {
  useAppStore.setState(initialAppData(), true);
  setOnboardingGoal('build_muscle');
  setOnboardingWeight(185, 'lb');
  completeOnboarding({ min: 130, max: 185 }, false);
});

test('quickAdd stores kcal when provided and null when omitted', () => {
  expect(quickAdd({ grams: 30, date: DATE })!.calories).toBeNull();
  expect(quickAdd({ grams: 30, date: DATE, calories: 220 })!.calories).toBe(220);
});

test('food detail can save entered kcal instead of a scaled food value', () => {
  const log = addFoodLog({ food: food(), servings: 2, date: DATE, source: 'search', calories: 350 });
  expect(log!.calories).toBe(350);
  expect(log!.protein_g).toBe(60);
});

test('food detail still scales database kcal when calories are not overridden', () => {
  expect(addFoodLog({ food: food(), servings: 2, date: DATE, source: 'search' })!.calories).toBe(360);
});

test('editing a log can set or clear kcal independently of protein', () => {
  const log = quickAdd({ grams: 40, date: DATE, calories: 200 })!;
  updateFoodLog(log.id, { calories: null });
  expect(getState().logs[log.id]!.calories).toBeNull();
  updateFoodLog(log.id, { calories: 410, protein_g: 40 });
  expect(getState().logs[log.id]).toMatchObject({ calories: 410, protein_g: 40 });
});

test('buildWidgetSnapshot includes logged kcal only from meals that have it', () => {
  setShowCalories(true);
  quickAdd({ grams: 20, date: DATE, calories: 180 });
  quickAdd({ grams: 20, date: DATE });
  quickAdd({ grams: 20, date: DATE, calories: 240 });
  const snapshot = buildWidgetSnapshot(now);
  expect(snapshot.showCalories).toBe(true);
  expect(snapshot.calories).toBe(420);
});

test('buildWidgetSnapshot omits kcal when the toggle is off or nothing has calorie info', () => {
  quickAdd({ grams: 20, date: DATE, calories: 180 });
  expect(buildWidgetSnapshot(now)).toMatchObject({ showCalories: false, calories: null });

  setShowCalories(true);
  expect(buildWidgetSnapshot(now).calories).toBe(180);
  updateFoodLog(Object.keys(getState().logs)[0]!, { calories: null });
  expect(buildWidgetSnapshot(now)).toMatchObject({ showCalories: true, calories: null });
});
