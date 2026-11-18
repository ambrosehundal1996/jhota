import { describe, expect, it } from 'vitest';
import {
  acknowledgeMilestones,
  addDays,
  appendGoalChange,
  displayFoodName,
  journeyTrend,
  mealDistribution,
  milestoneState,
  periodDelta,
  proteinMvps,
  resolveGoal,
  selectAchievement,
  weeklySummary,
  computeTrackingStreak,
  type FoodLog,
} from '..';

const TODAY = '2026-11-18';
const RANGE = { min: 145, max: 180 };

const log = (over: Partial<FoodLog>): FoodLog => ({
  id: over.id ?? '1',
  user_id: 'u',
  log_date: over.log_date ?? '2026-11-17',
  logged_at: over.logged_at ?? new Date(2026, 10, 17, 12).toISOString(),
  meal_type: over.meal_type ?? null,
  food_name: over.food_name ?? 'Chicken',
  brand: null,
  serving_quantity: 1,
  serving_unit: 'serving',
  protein_g: over.protein_g ?? 40,
  calories: null,
  carbs_g: null,
  fat_g: null,
  source: over.source ?? 'search',
  external_provider: null,
  external_food_id: null,
  custom_food_id: over.custom_food_id ?? null,
  ai_analysis_id: null,
  ai_original_protein_g: null,
  ai_was_edited: null,
  notes: over.notes ?? null,
  created_at: '',
  updated_at: '',
  deleted_at: null,
});

function fill(start: string, days: number, value: number): Record<string, number> {
  const totals: Record<string, number> = {};
  for (let i = 0; i < days; i++) totals[addDays(start, i)] = value;
  return totals;
}

describe('food display names', () => {
  it('shortens preparation and portion text without touching stored protein', () => {
    expect(displayFoodName('Cooked salmon (flaked) · about 120g')).toBe('Salmon');
    expect(displayFoodName("Cow's milk (drunk/shaker) · about 250ml")).toBe('Milk');
    expect(displayFoodName('Grilled chicken kebab (cubes on skewers)')).toBe('Chicken kebab');
    expect(displayFoodName('Fried rice')).toBe('Fried rice');
    expect(displayFoodName('Protein shake')).toBe('Protein shake');
  });
});

describe('recorded zeros and week windows', () => {
  it('includes an explicit zero in the average and ignores missing days', () => {
    const summary = weeklySummary({ '2026-11-17': 0, [TODAY]: 100 }, TODAY, RANGE);
    expect(summary.trackedDays).toBe(2);
    expect(summary.average).toBe(50);
    expect(summary.days.filter(day => !day.tracked).length).toBe(5);
  });

  it('counts an explicit zero toward the logging streak', () => {
    expect(computeTrackingStreak({ '2026-11-17': 0, [TODAY]: 20 }, TODAY)).toBe(2);
  });

  it('uses the same 7-day window for the journey average, including today', () => {
    const totals = { '2026-11-16': 100, '2026-11-17': 140, [TODAY]: 120 };
    expect(journeyTrend(totals, TODAY, 7, RANGE).average).toBe(weeklySummary(totals, TODAY, RANGE).average);
    expect(journeyTrend(totals, TODAY, 7, RANGE).points.some(point => point.date === TODAY)).toBe(true);
    expect(journeyTrend(totals, TODAY, 7, RANGE).points.find(point => point.date === '2026-11-12')?.tracked).toBe(false);
  });
});

describe('period comparisons', () => {
  it('hides a percentage when the previous average is too small', () => {
    expect(periodDelta(100, 20, 5, 5)).toEqual({ grams: 80, percent: null });
  });

  it('hides the comparison until both periods have two logged days', () => {
    expect(periodDelta(140, 100, 1, 4)).toEqual({ grams: null, percent: null });
  });

  it('shows a percentage when both periods are solid', () => {
    expect(periodDelta(116, 77, 6, 6)).toEqual({ grams: 39, percent: 51 });
  });
});

describe('achievement hero', () => {
  it('starts a new user without inventing progress', () => {
    expect(selectAchievement({ totals: {}, today: TODAY, range: RANGE }).kind).toBe('new');
  });

  it('does not celebrate more protein once logged days are already in range', () => {
    const totals = {
      ...fill('2026-11-05', 7, 100),
      ...fill('2026-11-12', 7, 160),
    };
    const hero = selectAchievement({ totals, today: TODAY, range: RANGE });
    expect(hero.kind).not.toBe('intake');
    expect(hero.value.includes('-')).toBe(false);
  });

  it('shows a real intake gain when the person is still short of the goal', () => {
    const totals = {
      ...fill('2026-11-05', 7, 70),
      ...fill('2026-11-12', 6, 100),
    };
    const hero = selectAchievement({ totals, today: TODAY, range: RANGE });
    expect(hero.kind).toBe('intake');
    expect(hero.value).toBe('+30g');
    expect(hero.sparkline?.some(point => point === null)).toBe(true);
  });

  it('does not use a decline as the hero', () => {
    const totals = {
      ...fill('2026-11-05', 7, 120),
      '2026-11-16': 80,
      '2026-11-17': 80,
    };
    const hero = selectAchievement({ totals, today: TODAY, range: RANGE });
    expect(hero.kind).not.toBe('intake');
    expect(hero.value.startsWith('-') || hero.value.includes('less')).toBe(false);
  });

  it('names an active goal streak', () => {
    const totals = { '2026-11-16': 150, '2026-11-17': 160, [TODAY]: 170 };
    expect(selectAchievement({ totals, today: TODAY, range: RANGE }).kind).toBe('streak');
  });

  it('welcomes someone back without scolding the gap', () => {
    const totals = { '2026-11-01': 100, '2026-11-10': 100 };
    const hero = selectAchievement({ totals, today: TODAY, range: RANGE });
    expect(hero.kind).toBe('returning');
    expect(hero.supporting.toLowerCase()).not.toContain('miss');
  });
});

describe('milestones', () => {
  it('offers the closest unfinished milestone and keeps lifetime progress', () => {
    const totals = { '2026-11-16': 160, '2026-11-17': 160, [TODAY]: 100 };
    const board = milestoneState(totals, TODAY, RANGE);
    expect(board.next?.title).toBe('3 goal days this month');
    expect(board.completed.some(item => item.id === 'log-1')).toBe(true);
    expect(board.completed.some(item => item.id === 'log-3')).toBe(true);
    expect(board.completed.some(item => item.id === 'streak-3')).toBe(false);
  });

  it('seeds existing achievements once and celebrates only a new one', () => {
    const ids = ['log-1', 'log-3', 'month-2026-11-goal-1'];
    expect(acknowledgeMilestones(ids, null)).toEqual({ celebrateId: null, nextSeen: ids });
    const next = acknowledgeMilestones([...ids, 'streak-3'], ids);
    expect(next.celebrateId).toBe('streak-3');
    expect(next.nextSeen).toEqual(expect.arrayContaining([...ids, 'streak-3']));
  });

  it('does not reset a lifetime logging milestone in a new month', () => {
    const totals = fill('2026-10-01', 30, 100);
    const october = milestoneState(totals, '2026-10-30', RANGE);
    const november = milestoneState(totals, '2026-11-02', RANGE);
    expect(october.completed.some(item => item.id === 'log-30')).toBe(true);
    expect(november.completed.some(item => item.id === 'log-30')).toBe(true);
    expect(november.completed.some(item => item.id.startsWith('month-2026-10'))).toBe(false);
  });
});

describe('goal history', () => {
  it('uses the saved goal from the day it changed and the prior goal before that', () => {
    const changes = appendGoalChange([], TODAY, { min: 145, max: 180 }, { min: 120, max: 150 });
    expect(resolveGoal(TODAY, changes, RANGE).range).toEqual({ min: 120, max: 150 });
    expect(resolveGoal('2026-11-17', changes, RANGE)).toEqual({
      range: { min: 145, max: 180 },
      recorded: true,
    });
    expect(resolveGoal(TODAY, [], RANGE).recorded).toBe(false);
  });

  it('does not fabricate a second change when the range is unchanged', () => {
    expect(appendGoalChange([], TODAY, RANGE, RANGE)).toEqual([]);
  });
});

describe('journey trend gaps', () => {
  it('does not treat a long empty stretch as zero protein', () => {
    const totals = { '2026-08-01': 100, [TODAY]: 140 };
    const trend = journeyTrend(totals, TODAY, 'all', RANGE);
    expect(trend.aggregation).toBe('weekly');
    expect(trend.average).toBe(120);
    expect(trend.points.some(point => !point.tracked)).toBe(true);
    expect(trend.points.filter(point => point.tracked).every(point => point.total > 0)).toBe(true);
  });
});

describe('food grouping', () => {
  it('groups equivalent verbose names and keeps distinct custom foods apart', () => {
    const rows = proteinMvps(
      [
        log({ id: '1', food_name: 'Cooked salmon (flaked) · about 120g', protein_g: 30 }),
        log({ id: '2', food_name: 'Salmon', protein_g: 28 }),
        log({ id: '3', food_name: 'Shake', custom_food_id: 'a', protein_g: 20 }),
        log({ id: '4', food_name: 'Shake', custom_food_id: 'b', protein_g: 40 }),
      ],
      '2026-11-01',
      TODAY,
    );
    const salmon = rows.find(row => row.name === 'Salmon');
    expect(salmon).toMatchObject({ times: 2, totalG: 58 });
    expect(rows.filter(row => row.rawName === 'Shake' || row.name === 'Shake')).toHaveLength(2);
  });
});

describe('meal distribution', () => {
  it('uses logged meals only and does not invent skipped meals', () => {
    const logs = Array.from({ length: 4 }, (_, i) =>
      log({
        id: String(i),
        log_date: '2026-11-17',
        protein_g: 30,
        logged_at: new Date(2026, 10, 17, 12).toISOString(),
        meal_type: 'lunch',
      }),
    );
    const dist = mealDistribution(logs, '2026-11-12', TODAY);
    expect(dist?.leader?.meal).toBe('lunch');
    expect(dist?.slices.find(slice => slice.meal === 'breakfast')?.grams).toBe(0);
    expect(dist?.sentence?.toLowerCase()).not.toContain('skip');
  });
});
