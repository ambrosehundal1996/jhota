import { describe, expect, it } from 'vitest';
import {
  computeDailyTotal,
  computeTotalsByDate,
  goalStatus,
  goalStatusHeadline,
  isGoalReached,
  loggedCaloriesCopy,
  parseCalorieGoal,
  parseOptionalCalories,
  sumLoggedCalories,
} from '..';

const log = (protein_g: number, deleted = false, log_date = '2026-10-09') => ({
  protein_g,
  deleted_at: deleted ? '2026-10-09T12:00:00Z' : null,
  log_date,
});

describe('computeDailyTotal', () => {
  it('sums non-deleted food logs', () => {
    expect(computeDailyTotal([log(28), log(42), log(30), log(99, true)])).toEqual({
      total: 100,
      loggedTotal: 100,
      source: 'logs',
      entryCount: 3,
    });
  });

  it('a manual override replaces (does not add to) the logged total', () => {
    const result = computeDailyTotal([log(28), log(42), log(30)], { protein_total_g: 137, deleted_at: null });
    expect(result).toMatchObject({ total: 137, loggedTotal: 100, source: 'override' });
  });

  it('override works with no logs at all', () => {
    expect(computeDailyTotal([], { protein_total_g: 135, deleted_at: null })).toMatchObject({
      total: 135,
      source: 'override',
    });
  });

  it('removing the override returns to the calculated total', () => {
    const removed = { protein_total_g: 137, deleted_at: '2026-10-09T23:00:00Z' };
    expect(computeDailyTotal([log(28), log(42), log(30)], removed)).toMatchObject({
      total: 100,
      source: 'logs',
    });
  });

  it('computes per-date totals honoring overrides', () => {
    const totals = computeTotalsByDate(
      [log(50, false, '2026-10-07'), log(20, false, '2026-10-08'), log(30, false, '2026-10-08')],
      [{ protein_total_g: 140, deleted_at: null, log_date: '2026-10-08' }],
    );
    expect(totals).toEqual({ '2026-10-07': 50, '2026-10-08': 140 });
  });
});

describe('sumLoggedCalories', () => {
  const kcal = (calories: number | null, deleted = false) => ({
    calories,
    deleted_at: deleted ? '2026-10-09T12:00:00Z' : null,
  });

  it('returns zero total when every meal is missing calories', () => {
    expect(sumLoggedCalories([kcal(null), kcal(null)])).toEqual({
      total: 0,
      mealsWithCalories: 0,
      mealCount: 2,
    });
    expect(loggedCaloriesCopy(sumLoggedCalories([kcal(null)]))).toEqual({
      line: 'No calorie info yet',
      caption: null,
    });
  });

  it('sums only meals with calorie values and omits the rest', () => {
    expect(sumLoggedCalories([kcal(180), kcal(null), kcal(240)])).toEqual({
      total: 420,
      mealsWithCalories: 2,
      mealCount: 3,
    });
    expect(loggedCaloriesCopy(sumLoggedCalories([kcal(180), kcal(null)]))).toEqual({
      line: '180 kcal logged',
      caption: 'From meals with calorie info',
    });
  });

  it('skips deleted rows and invalid values', () => {
    expect(sumLoggedCalories([kcal(200), kcal(500, true), kcal(-12), kcal(Number.NaN)])).toEqual({
      total: 200,
      mealsWithCalories: 1,
      mealCount: 3,
    });
  });
});

describe('parseOptionalCalories', () => {
  it('treats empty as unknown, not zero', () => {
    expect(parseOptionalCalories('')).toEqual({ value: null, valid: true });
    expect(parseOptionalCalories('  ')).toEqual({ value: null, valid: true });
  });

  it('parses a typed amount', () => {
    expect(parseOptionalCalories('420')).toEqual({ value: 420, valid: true });
  });
});

describe('parseCalorieGoal', () => {
  it('treats an empty field as no target', () => {
    expect(parseCalorieGoal('')).toEqual({ value: null, valid: true });
    expect(parseCalorieGoal('  ')).toEqual({ value: null, valid: true });
  });

  it('accepts a daily target, including a thousands comma', () => {
    expect(parseCalorieGoal('2200')).toEqual({ value: 2200, valid: true });
    expect(parseCalorieGoal('2,200')).toEqual({ value: 2200, valid: true });
  });

  it('rejects zero, negatives, and amounts above 20,000', () => {
    expect(parseCalorieGoal('0').valid).toBe(false);
    expect(parseCalorieGoal('-5').valid).toBe(false);
    expect(parseCalorieGoal('20001').valid).toBe(false);
  });
});

describe('goal status', () => {
  const range = { min: 130, max: 150 };

  it.each([
    [129, false],
    [130, true],
    [145, true],
    [150, true],
    [165, true],
  ])('%ig against 130–150g → reached=%s', (total, reached) => {
    expect(isGoalReached(total, range)).toBe(reached);
    expect(goalStatus(total, range).reached).toBe(reached);
  });

  it('going above the max is never a failure state', () => {
    const status = goalStatus(220, range);
    expect(status.state).toBe('reached');
    expect(status.reached).toBe(true);
    expect(status.toGoal).toBe(0);
    expect(status.progress).toBe(1);
    expect(status.aboveMax).toBe(true);
    expect(status.atLowerBound).toBe(false);
  });

  it('reports grams to goal against the minimum', () => {
    expect(goalStatus(92, range)).toMatchObject({ toGoal: 38, state: 'in_progress', reached: false });
    expect(goalStatus(0, { min: 125, max: 180 })).toMatchObject({ toGoal: 125, state: 'not_started' });
  });

  it('matches the day-1 scenario from the spec', () => {
    const r = { min: 125, max: 180 };
    expect(goalStatus(28, r).toGoal).toBe(97);
    expect(goalStatus(70, r).toGoal).toBe(55);
    expect(goalStatus(100, r).toGoal).toBe(25);
    expect(goalStatus(137, r).reached).toBe(true);
  });

  it('describes empty, below, at-min, within, and above without treating overage as failure', () => {
    const r = { min: 112, max: 160 };
    expect(goalStatusHeadline(goalStatus(0, r))).toBe('Let’s make some progress today.');
    expect(goalStatusHeadline(goalStatus(85, r))).toBe('27g until you reach your goal.');
    expect(goalStatusHeadline(goalStatus(112, r))).toBe('Goal reached! Nice work.');
    expect(goalStatusHeadline(goalStatus(125, r))).toBe('You’re in your protein range!');
    expect(goalStatusHeadline(goalStatus(160, r))).toBe('You’re in your protein range!');
    expect(goalStatusHeadline(goalStatus(168, r))).toBe('Goal reached! Great consistency.');
  });
});
