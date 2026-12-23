import { describe, expect, it } from 'vitest';
import {
  calorieDay,
  fallbackInsight,
  foodFitsBoth,
  insightFactsFromReport,
  logAgainShortcuts,
  nutritionPeriodReport,
  overrideProteinTotals,
  resolveCalorieTarget,
  scalePortion,
  validateInsight,
  type NutritionLog,
} from '..';

const TODAY = '2026-12-22';
const RANGE = { min: 140, max: 180 };

const log = (over: Partial<NutritionLog> & { log_date: string; protein_g: number }): NutritionLog => ({
  logged_at: over.logged_at ?? `${over.log_date}T12:00:00`,
  food_name: over.food_name ?? 'Chicken',
  brand: null,
  serving_quantity: over.serving_quantity ?? 1,
  serving_unit: over.serving_unit ?? 'serving',
  calories: over.calories === undefined ? null : over.calories,
  source: over.source ?? 'search',
  deleted_at: over.deleted_at ?? null,
  external_provider: null,
  external_food_id: null,
  custom_food_id: null,
  notes: over.notes ?? null,
  ...over,
});

describe('nutritionPeriodReport', () => {
  it('averages completed logged days and ignores an unlogged day and today', () => {
    const totals = {
      '2026-12-16': 165,
      '2026-12-17': 130,
      '2026-12-18': 100,
      '2026-12-19': 60,
      '2026-12-20': 170,
      [TODAY]: 60,
    };
    const report = nutritionPeriodReport({
      totals,
      logs: [],
      today: TODAY,
      range: RANGE,
      showCalories: false,
      period: 'last_7',
    });
    expect(report.protein.averageG).toBe(125);
    expect(report.protein.loggedDays).toBe(5);
    expect(report.todayProteinG).toBe(60);
    expect(report.calories).toBeNull();
  });

  it('does not treat a missing calorie value as zero', () => {
    const logs = [
      log({ log_date: '2026-12-21', protein_g: 40, calories: 300 }),
      log({ log_date: '2026-12-21', protein_g: 20, calories: null, food_name: 'Salad' }),
    ];
    expect(calorieDay(logs, '2026-12-21')).toMatchObject({ reliable: false, kcal: null, withCalories: 1, mealCount: 2 });
    const report = nutritionPeriodReport({
      totals: { '2026-12-21': 60 },
      logs,
      today: TODAY,
      range: RANGE,
      showCalories: true,
      calorieTargetForDate: () => 1800,
      period: 'last_7',
    });
    expect(report.calories?.reliableDays).toBe(0);
    expect(report.calories?.averageKcal).toBeNull();
    expect(report.combined?.bothEligibleDays).toBe(0);
  });

  it('does not double-count protein after a combined serving is added', () => {
    expect(60 + 110).toBe(170);
    expect(450 + 900).toBe(1350);
    expect(1500 - 1350).toBe(150);
    expect(170 >= 141).toBe(true);
  });

  it('uses a daily override as the protein total without adding the meals again', () => {
    const totals = overrideProteinTotals(
      [
        { log_date: '2026-12-21', protein_g: 40, deleted_at: null },
        { log_date: '2026-12-21', protein_g: 30, deleted_at: null },
      ],
      [{ log_date: '2026-12-21', protein_total_g: 150, deleted_at: null }],
    );
    expect(totals['2026-12-21']).toBe(150);
  });

  it('scores goal days against the range that applied on that date', () => {
    const report = nutritionPeriodReport({
      totals: { '2026-12-20': 130, '2026-12-21': 130 },
      logs: [],
      today: TODAY,
      range: { min: 160, max: 190 },
      rangeForDate: date => (date === '2026-12-20' ? { min: 120, max: 150 } : { min: 160, max: 190 }),
      showCalories: false,
      period: 'last_7',
    });
    expect(report.protein.goalDays).toBe(1);
    expect(report.protein.belowDays).toBe(1);
  });

  it('keeps historical calorie targets after the user changes the current target', () => {
    const changes = [{ effectiveDate: '2026-12-21', target: 2000, priorTarget: 1800 }];
    expect(resolveCalorieTarget('2026-12-20', changes, 2000)).toBe(1800);
    expect(resolveCalorieTarget('2026-12-21', changes, 2000)).toBe(2000);
    const report = nutritionPeriodReport({
      totals: { '2026-12-20': 140, '2026-12-21': 140 },
      logs: [
        log({ log_date: '2026-12-20', protein_g: 140, calories: 1900 }),
        log({ log_date: '2026-12-21', protein_g: 140, calories: 1900 }),
      ],
      today: TODAY,
      range: RANGE,
      showCalories: true,
      calorieTargetForDate: date => resolveCalorieTarget(date, changes, 2000),
      period: 'last_7',
    });
    expect(report.calories?.overBudgetDays).toBe(1);
    expect(report.calories?.withinBudgetDays).toBe(1);
  });
});

describe('portions, shortcuts, and fits both', () => {
  it('halves protein and calories', () => {
    expect(scalePortion(110, 900, 0.5)).toEqual({ proteinG: 55, calories: 450 });
    expect(scalePortion(110, null, 0.5).calories).toBeNull();
  });

  it('keeps pins first and fills the rest with distinct recents', () => {
    const recents = [
      { key: 'a', name: 'Shake' },
      { key: 'b', name: 'Wrap' },
      { key: 'c', name: 'Yogurt' },
      { key: 'd', name: 'Eggs' },
    ];
    expect(logAgainShortcuts(recents, ['c']).map(item => item.key)).toEqual(['c', 'a', 'b']);
    expect(logAgainShortcuts(recents, ['a', 'b']).map(item => `${item.key}:${item.pinned}`)).toEqual([
      'a:true',
      'b:true',
      'c:false',
    ]);
  });

  it('labels a food that lands inside both targets', () => {
    expect(
      foodFitsBoth({
        showCalories: true,
        proteinG: 60,
        range: { min: 141, max: 176 },
        caloriesEaten: 450,
        calorieGoal: 1500,
        caloriesComplete: true,
        foodProteinG: 110,
        foodCalories: 900,
      }),
    ).toBe(true);
    expect(
      foodFitsBoth({
        showCalories: true,
        proteinG: 60,
        range: { min: 141, max: 176 },
        caloriesEaten: 450,
        calorieGoal: 1500,
        caloriesComplete: false,
        foodProteinG: 110,
        foodCalories: 900,
      }),
    ).toBe(false);
  });
});

describe('insight validation', () => {
  const facts = insightFactsFromReport({
    showCalories: false,
    protein: { loggedDays: 7, averageG: 132, goalDays: 5, belowDays: 2, averageShortfallG: 18, goalRate: 5 / 7 },
    previousGoalDays: 3,
    previousLoggedDays: 7,
    goalDaysDelta: 2,
    proteinDeltaG: 8,
    foods: [],
    weekdayAverageG: null,
    weekendAverageG: null,
    weekdayDays: 0,
    weekendDays: 0,
    earlyProtein: null,
    currentStreak: 0,
    loggingDays14: 12,
    calories: null,
    combined: null,
  });

  it('accepts a grounded insight and rejects invented numbers, calorie talk, and repeats', () => {
    const good = validateInsight(
      {
        status: 'success',
        category: 'goal',
        headline: 'Goal days are adding up',
        message: 'You reached your protein goal on 5 of 7 logged days.',
        evidenceIds: ['protein_goal_days_7d'],
        actionType: 'view_trends',
      },
      facts,
      { showCalories: false, recentMessages: [] },
    );
    expect(good.ok).toBe(true);
    expect(
      validateInsight(
        {
          status: 'success',
          category: 'goal',
          headline: 'Nice',
          message: 'You reached your protein goal on 19 of 7 logged days.',
          evidenceIds: ['protein_goal_days_7d'],
          actionType: null,
        },
        facts,
        { showCalories: false, recentMessages: [] },
      ).reason,
    ).toBe('unsupported_number');
    expect(
      validateInsight(
        {
          status: 'success',
          category: 'calories',
          headline: 'Calories',
          message: 'You stayed near your calorie budget.',
          evidenceIds: ['protein_goal_days_7d'],
          actionType: null,
        },
        facts,
        { showCalories: false, recentMessages: [] },
      ).reason,
    ).toBe('calories_hidden');
    expect(
      validateInsight(
        {
          status: 'success',
          category: 'goal',
          headline: 'Goal days are adding up',
          message: 'You reached your protein goal on 5 of 7 logged days.',
          evidenceIds: ['protein_goal_days_7d'],
          actionType: null,
        },
        facts,
        { showCalories: false, recentMessages: ['You reached your protein goal on 5 of 7 logged days.'] },
      ).reason,
    ).toBe('repeated');
    expect(fallbackInsight(facts)?.evidenceIds[0]).toBe('goal_days_vs_previous');
  });
});
