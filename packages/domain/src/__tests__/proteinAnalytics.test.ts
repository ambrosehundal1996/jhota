import { describe, expect, it } from 'vitest';
import {
  addDays,
  buildProteinInsights,
  consistencyScore,
  dailyScore,
  eligibleDates,
  lastNDates,
  pickPrimaryInsight,
  personalRecords,
  proteinMvps,
  proteinTrend,
  type FoodLog,
} from '..';

const TODAY = '2026-11-14';
const RANGE = { min: 130, max: 150 };

const log = (over: Partial<FoodLog>): FoodLog => ({
  id: over.id ?? '1',
  user_id: 'u',
  log_date: over.log_date ?? '2026-11-13',
  logged_at: over.logged_at ?? new Date(2026, 10, 13, 12).toISOString(),
  meal_type: null,
  food_name: over.food_name ?? 'Chicken',
  brand: over.brand ?? null,
  serving_quantity: 1,
  serving_unit: 'bowl',
  protein_g: over.protein_g ?? 40,
  calories: null,
  carbs_g: null,
  fat_g: null,
  source: over.source ?? 'search',
  external_provider: over.external_provider ?? null,
  external_food_id: over.external_food_id ?? null,
  custom_food_id: over.custom_food_id ?? null,
  ai_analysis_id: null,
  ai_original_protein_g: null,
  ai_was_edited: null,
  notes: over.notes ?? null,
  created_at: '',
  updated_at: '',
  deleted_at: over.deleted_at ?? null,
});

function fill(start: string, days: number, value: number): Record<string, number> {
  const totals: Record<string, number> = {};
  for (let i = 0; i < days; i++) totals[addDays(start, i)] = value;
  return totals;
}

describe('eligible dates', () => {
  it('omits today, unlogged days, and non-positive totals', () => {
    expect(
      eligibleDates({ '2026-11-14': 140, '2026-11-13': 90, '2026-11-12': 0, '2026-11-11': 40 }, TODAY),
    ).toEqual(['2026-11-11', '2026-11-13']);
  });
});

describe('daily score', () => {
  it('caps at 100 when at or above the min, including above the max', () => {
    expect(dailyScore(65, 130)).toBe(50);
    expect(dailyScore(130, 130)).toBe(100);
    expect(dailyScore(400, 130)).toBe(100);
  });

  it('treats missing or invalid protein as 0', () => {
    expect(dailyScore(Number.NaN, 130)).toBe(0);
    expect(dailyScore(-4, 130)).toBe(0);
  });
});

describe('consistency score', () => {
  it('returns null with no logs or a single logged day', () => {
    expect(consistencyScore({}, TODAY, RANGE)).toBeNull();
    expect(consistencyScore({ '2026-11-13': 140 }, TODAY, RANGE)).toBeNull();
  });

  it('averages the last eligible days and ignores the incomplete current day', () => {
    const days: Record<string, number> = { [TODAY]: 999, ...fill('2026-11-01', 13, 65) };
    days['2026-11-02'] = 130;
    days['2026-11-04'] = 130;
    days['2026-11-06'] = 130;
    days['2026-11-08'] = 130;
    days['2026-11-10'] = 130;
    days['2026-11-12'] = 130;
    const result = consistencyScore(days, TODAY, RANGE);
    expect(result?.provisional).toBe(true);
    expect(result?.eligibleDays).toBe(13);
    expect(result?.score).toBeGreaterThan(50);
    expect(result?.score).toBeLessThanOrEqual(100);
    expect(result?.previousScore).toBeNull();
  });

  it('compares to the preceding eligible window when enough history exists', () => {
    const totals = {
      ...fill('2026-10-17', 14, 65),
      ...fill('2026-10-31', 14, 130),
    };
    const result = consistencyScore(totals, TODAY, RANGE);
    expect(result?.score).toBe(100);
    expect(result?.previousScore).toBe(50);
    expect(result?.delta).toBe(50);
    expect(result?.goalDays).toBe(14);
  });

  it('scores history with the provided range because goal history is not stored', () => {
    const totals = fill('2026-11-01', 10, 100);
    expect(consistencyScore(totals, TODAY, { min: 90, max: 110 })?.score).toBe(100);
    expect(consistencyScore(totals, TODAY, { min: 130, max: 150 })?.score).toBe(77);
  });
});

describe('protein trend', () => {
  it('returns an empty average when nothing is logged', () => {
    const trend = proteinTrend({}, TODAY, 7);
    expect(trend.average).toBeNull();
    expect(trend.loggedDays).toBe(0);
    expect(trend.deltaG).toBeNull();
  });

  it('excludes today from the completed period and does not invent zeros', () => {
    const trend = proteinTrend({ [TODAY]: 200, '2026-11-13': 140, '2026-11-12': 100 }, TODAY, 7);
    expect(trend.points.some(p => p.date === TODAY)).toBe(false);
    expect(trend.loggedDays).toBe(2);
    expect(trend.average).toBe(120);
    expect(trend.points.find(p => p.date === '2026-11-11')?.tracked).toBe(false);
  });

  it('omits percent change when the previous average is zero or missing', () => {
    expect(proteinTrend({ '2026-11-13': 140 }, TODAY, 7).percentChange).toBeNull();
    expect(proteinTrend({ '2026-11-13': 140, '2026-11-06': 0 }, TODAY, 7).percentChange).toBeNull();
  });

  it('does not treat a drop in logging frequency as a drop in average intake', () => {
    const totals = {
      ...fill('2026-10-31', 7, 140),
      '2026-11-12': 140,
      '2026-11-13': 140,
    };
    const trend = proteinTrend(totals, TODAY, 7);
    expect(trend.average).toBe(140);
    expect(trend.loggedDays).toBe(2);
    expect(trend.previousAverage).toBe(140);
    expect(trend.deltaG).toBe(0);
  });

  it('keeps calendar days across DST transitions', () => {
    expect(lastNDates('2026-03-09', 3)).toEqual(['2026-03-07', '2026-03-08', '2026-03-09']);
    expect(lastNDates('2026-11-02', 3)).toEqual(['2026-10-31', '2026-11-01', '2026-11-02']);
  });
});

describe('protein MVPs', () => {
  it('groups by stable food id and skips deleted or generic unnamed meals', () => {
    const rows = proteinMvps(
      [
        log({ id: '1', food_name: 'Bowl', external_provider: 'usda', external_food_id: 'a', protein_g: 40 }),
        log({ id: '2', food_name: 'Bowl', external_provider: 'usda', external_food_id: 'a', protein_g: 50 }),
        log({ id: '3', food_name: 'Quick add', source: 'quick_add', protein_g: 90 }),
        log({ id: '4', food_name: 'Meal', source: 'ai_photo', protein_g: 80 }),
        log({ id: '5', food_name: 'Bowl', deleted_at: 'x', protein_g: 200 }),
      ],
      '2026-11-01',
      '2026-11-13',
      'contributors',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ times: 2, totalG: 90, averageG: 45 });
  });

  it('does not merge unrelated duplicate names with different identities', () => {
    const rows = proteinMvps(
      [
        log({ id: '1', food_name: 'Shake', custom_food_id: 'c1', protein_g: 30 }),
        log({ id: '2', food_name: 'Shake', custom_food_id: 'c2', protein_g: 50 }),
      ],
      '2026-11-01',
      '2026-11-13',
      'frequent',
    );
    expect(rows).toHaveLength(2);
  });

  it('groups AI meals only when notes match', () => {
    const rows = proteinMvps(
      [
        log({ id: '1', food_name: 'Meal', source: 'ai_photo', notes: 'chicken\nrice', protein_g: 40 }),
        log({ id: '2', food_name: 'Meal', source: 'ai_photo', notes: 'chicken\nrice', protein_g: 42 }),
        log({ id: '3', food_name: 'Meal', source: 'ai_photo', notes: 'salmon', protein_g: 50 }),
      ],
      '2026-11-01',
      '2026-11-13',
      'contributors',
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]?.times).toBe(2);
  });

  it('uses the stored protein amount, including after an edit', () => {
    const rows = proteinMvps(
      [log({ id: '1', food_name: 'Yogurt', protein_g: 22, custom_food_id: 'y' })],
      '2026-11-01',
      '2026-11-13',
    );
    expect(rows[0]).toMatchObject({ totalG: 22, averageG: 22, times: 1 });
  });
});

describe('personal records', () => {
  it('finds the month with the most goal days', () => {
    const records = personalRecords(
      {
        '2026-10-01': 140,
        '2026-10-02': 140,
        '2026-11-01': 140,
        '2026-11-13': 40,
      },
      TODAY,
      RANGE,
    );
    expect(records.bestGoalMonth).toMatchObject({ year: 2026, month: 9, goalDays: 2 });
    expect(records.bestLoggedMonth?.trackedDays).toBe(2);
    expect(records.bestAverageMonth).toBeNull();
    expect(records.longestStreak).toBeGreaterThanOrEqual(1);
  });
});

describe('insights', () => {
  it('returns none without enough history', () => {
    expect(buildProteinInsights([], {}, RANGE, TODAY)).toEqual([]);
    expect(buildProteinInsights([], { '2026-11-13': 140 }, RANGE, TODAY)).toEqual([]);
  });

  it('surfaces goal completion on logged days only', () => {
    const totals = {
      '2026-11-09': 140,
      '2026-11-10': 140,
      '2026-11-11': 90,
      '2026-11-12': 140,
      '2026-11-13': 140,
    };
    const insights = buildProteinInsights([], totals, RANGE, TODAY);
    const goal = insights.find(i => i.category === 'goal_completion');
    expect(goal?.headline).toContain('4 of your 5 logged days');
  });

  it('names the strongest meal period when one window dominates', () => {
    const logs = Array.from({ length: 5 }, (_, i) =>
      log({
        id: String(i),
        log_date: '2026-11-12',
        protein_g: 40,
        logged_at: new Date(2026, 10, 12, 12).toISOString(),
      }),
    );
    const totals = {
      '2026-11-09': 140,
      '2026-11-10': 140,
      '2026-11-11': 140,
      '2026-11-12': 200,
      '2026-11-13': 140,
    };
    const insights = buildProteinInsights(logs, totals, RANGE, TODAY);
    expect(insights.some(i => i.headline.includes('Lunch contributed'))).toBe(true);
  });

  it('keeps the persisted insight for the same week', () => {
    const insights = [
      { id: 'a', category: 'improvement' as const, headline: 'A', supporting: '', score: 10 },
      { id: 'b', category: 'mvp' as const, headline: 'B', supporting: '', score: 9 },
    ];
    expect(pickPrimaryInsight(insights, { id: 'b', weekStart: '2026-11-08' }, '2026-11-08')?.id).toBe('b');
    expect(pickPrimaryInsight(insights, { id: 'b', weekStart: '2026-11-01' }, '2026-11-08')?.id).toBe('a');
  });
});
