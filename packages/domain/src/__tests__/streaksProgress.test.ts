import { describe, expect, it } from 'vitest';
import {
  buildInsights,
  buildPatternInsight,
  computeGoalStreak,
  computeTotalsByDate,
  computeTrackingStreak,
  fourWeekGoalDays,
  longestGoalStreak,
  monthSummary,
  weekDelta,
  weeklyMealsSummary,
  weeklySummary,
  type FoodLog,
} from '..';

const TODAY = '2026-10-09';

describe('streaks', () => {
  const totals = {
    '2026-10-05': 140,
    '2026-10-06': 118,
    '2026-10-07': 134,
    '2026-10-08': 165,
  };

  it('goal streak counts consecutive days at or above the minimum', () => {
    // Today not yet reached: streak runs through yesterday.
    expect(computeGoalStreak(totals, TODAY, 130)).toBe(2);
  });

  it('today counts once reached', () => {
    expect(computeGoalStreak({ ...totals, [TODAY]: 131 }, TODAY, 130)).toBe(3);
  });

  it('going above the max still counts', () => {
    expect(computeGoalStreak({ '2026-10-08': 400, [TODAY]: 300 }, TODAY, 130)).toBe(2);
  });

  it('manual daily totals count toward streaks', () => {
    const byDate = computeTotalsByDate(
      [{ protein_g: 40, deleted_at: null, log_date: '2026-10-08' }],
      [{ protein_total_g: 135, deleted_at: null, log_date: '2026-10-08' }],
    );
    expect(computeGoalStreak(byDate, TODAY, 130)).toBe(1);
  });

  it('recalculates when a past day is edited', () => {
    const edited = { ...totals, '2026-10-06': 132 };
    expect(computeGoalStreak(edited, TODAY, 130)).toBe(4);
  });

  it('tracking streak only needs some protein recorded', () => {
    expect(computeTrackingStreak(totals, TODAY)).toBe(4);
    expect(computeTrackingStreak({}, TODAY)).toBe(0);
  });
});

describe('weekly summary', () => {
  const range = { min: 130, max: 150 };

  it('averages tracked days and counts goal days', () => {
    const summary = weeklySummary(
      { '2026-10-03': 146, '2026-10-04': 152, '2026-10-05': 158, '2026-10-06': 121, '2026-10-07': 155, '2026-10-08': 150, [TODAY]: 151 },
      TODAY,
      range,
    );
    expect(summary.days).toHaveLength(7);
    expect(summary.days[0]?.date).toBe('2026-10-03');
    expect(summary.average).toBe(148);
    expect(summary.goalDays).toBe(6);
  });

  it('insights avoid judgmental language', () => {
    const summary = weeklySummary({ [TODAY]: 100, '2026-10-08': 90 }, TODAY, range);
    const text = buildInsights(summary, range).map(i => i.text).join(' ').toLowerCase();
    for (const word of ['fail', 'missed', 'bad', 'should have']) expect(text).not.toContain(word);
    expect(text).toContain('95g of protein per day');
  });

  it('empty week has a helpful insight', () => {
    const summary = weeklySummary({}, TODAY, range);
    expect(summary.average).toBeNull();
    expect(buildInsights(summary, range)[0]?.id).toBe('empty');
  });

  it('returns a single fallback insight', () => {
    const summary = weeklySummary({ [TODAY]: 140 }, TODAY, range);
    expect(buildInsights(summary, range)).toHaveLength(1);
  });

  it('counts in-range days separately from goal days', () => {
    const summary = weeklySummary({ [TODAY]: 140, '2026-10-08': 200 }, TODAY, range);
    expect(summary.goalDays).toBe(2);
    expect(summary.inRangeDays).toBe(1);
  });

  it('week delta is null until both weeks have tracked days', () => {
    const current = weeklySummary({ [TODAY]: 140 }, TODAY, range);
    const empty = weeklySummary({}, '2026-10-02', range);
    expect(weekDelta(current, empty).averageG).toBeNull();
    const previous = weeklySummary({ '2026-10-02': 128 }, '2026-10-02', range);
    expect(weekDelta(current, previous).averageG).toBe(12);
  });

  it('four-week goal days are oldest to newest', () => {
    const counts = fourWeekGoalDays(
      {
        '2026-09-18': 140,
        '2026-09-25': 140,
        '2026-09-26': 140,
        '2026-10-02': 140,
        '2026-10-03': 140,
        '2026-10-08': 140,
        [TODAY]: 140,
      },
      TODAY,
      range,
    );
    expect(counts).toHaveLength(4);
    expect(counts[3]).toBe(3);
  });
});

describe('longest streak', () => {
  it('keeps a longer past run when the current streak is shorter', () => {
    const totals = {
      '2026-09-28': 140,
      '2026-09-29': 140,
      '2026-09-30': 140,
      '2026-10-01': 140,
      '2026-10-08': 140,
      [TODAY]: 140,
    };
    expect(computeGoalStreak(totals, TODAY, 130)).toBe(2);
    expect(longestGoalStreak(totals, TODAY, 130)).toBe(4);
  });
});

describe('month summary', () => {
  it('ignores future days and averages tracked days', () => {
    const summary = monthSummary(
      { '2026-10-01': 140, '2026-10-08': 90, '2026-10-20': 200 },
      2026,
      9,
      { min: 130, max: 150 },
      TODAY,
    );
    expect(summary.goalDays).toBe(1);
    expect(summary.trackedDays).toBe(2);
    expect(summary.average).toBe(115);
  });
});

const logBase: FoodLog = {
  id: '1',
  user_id: 'u',
  log_date: TODAY,
  logged_at: new Date(2026, 9, 9, 19).toISOString(),
  meal_type: null,
  food_name: 'Chicken Bowl',
  brand: null,
  serving_quantity: 1,
  serving_unit: 'bowl',
  protein_g: 42,
  calories: null,
  carbs_g: null,
  fat_g: null,
  source: 'search',
  external_provider: null,
  external_food_id: null,
  custom_food_id: null,
  ai_analysis_id: null,
  ai_original_protein_g: null,
  ai_was_edited: null,
  created_at: '',
  updated_at: '',
  deleted_at: null,
};

describe('weekly meals', () => {
  it('ranks staples by protein and skips generic quick add when named foods exist', () => {
    const entries: FoodLog[] = [
      { ...logBase, id: 'a', protein_g: 40, food_name: 'Chicken Bowl' },
      { ...logBase, id: 'b', protein_g: 40, food_name: 'Chicken Bowl' },
      { ...logBase, id: 'c', protein_g: 24, food_name: 'Greek yogurt' },
      { ...logBase, id: 'd', protein_g: 50, food_name: 'Quick add', source: 'quick_add' },
      { ...logBase, id: 'e', protein_g: 12, food_name: 'Eggs' },
    ];
    const summary = weeklyMealsSummary(entries, '2026-10-03', TODAY);
    expect(summary.count).toBe(5);
    expect(summary.averageG).toBe(33);
    expect(summary.staples.map(s => s.name)).toEqual(['Chicken Bowl', 'Greek yogurt', 'Eggs']);
    expect(summary.staples[0]).toMatchObject({ times: 2, protein_g: 80 });
  });

  it('keeps generic quick add when that is the only staple', () => {
    const entries: FoodLog[] = [{ ...logBase, food_name: 'Quick add', source: 'quick_add', protein_g: 30 }];
    const summary = weeklyMealsSummary(entries, '2026-10-03', TODAY);
    expect(summary.staples[0]).toMatchObject({ name: 'Quick add', times: 1, protein_g: 30 });
  });
});

describe('pattern insights', () => {
  const range = { min: 130, max: 150 };
  const week = { start: '2026-10-03' as const, end: TODAY };

  it('skips override-only weeks with no logs', () => {
    expect(buildPatternInsight([], { [TODAY]: 140 }, range, week)).toBeNull();
  });

  it('needs five logs before a time-of-day insight', () => {
    const logs: FoodLog[] = Array.from({ length: 4 }, (_, i) => ({
      ...logBase,
      id: String(i),
      protein_g: 40,
      logged_at: new Date(2026, 9, 8, 19).toISOString(),
    }));
    expect(buildPatternInsight(logs, {}, range, week)?.id).not.toBe('time_of_day');
  });

  it('prefers dinner when it is at least 40% of grams', () => {
    const logs: FoodLog[] = Array.from({ length: 5 }, (_, i) => ({
      ...logBase,
      id: String(i),
      log_date: '2026-10-08',
      protein_g: 40,
      logged_at: new Date(2026, 9, 8, 19).toISOString(),
    }));
    const insight = buildPatternInsight(logs, {}, range, week);
    expect(insight?.id).toBe('time_of_day');
    expect(insight?.text).toBe('Most of your protein landed at dinner.');
  });

  it('uses weekday vs weekend when time of day is mixed', () => {
    const hours = [8, 12, 19, 16, 8, 12];
    const logs: FoodLog[] = hours.map((hour, i) => ({
      ...logBase,
      id: String(i),
      log_date: `2026-10-0${3 + (i % 5)}`,
      protein_g: 20,
      logged_at: new Date(2026, 9, 3 + (i % 5), hour).toISOString(),
    }));
    const totals = {
      '2026-10-03': 100,
      '2026-10-04': 100,
      '2026-10-05': 160,
      '2026-10-06': 160,
      '2026-10-07': 160,
    };
    const insight = buildPatternInsight(logs, totals, range, week);
    expect(insight?.id).toBe('weekday_weekend');
    expect(insight?.text).toBe('Weekdays averaged 60g more than weekends.');
  });

  it('falls back to logging method when no time or weekday pattern', () => {
    const hours = [8, 12, 16, 19, 8, 12];
    const logs: FoodLog[] = hours.map((hour, i) => ({
      ...logBase,
      id: String(i),
      log_date: `2026-10-0${5 + (i % 3)}`,
      protein_g: 30,
      source: 'ai_photo',
      logged_at: new Date(2026, 9, 5 + (i % 3), hour).toISOString(),
    }));
    const totals = {
      '2026-10-03': 140,
      '2026-10-04': 140,
      '2026-10-05': 140,
      '2026-10-06': 140,
    };
    const insight = buildPatternInsight(logs, totals, range, week);
    expect(insight?.id).toBe('method');
    expect(insight?.text).toBe('Photos logged 100% of your protein this week.');
  });
});
