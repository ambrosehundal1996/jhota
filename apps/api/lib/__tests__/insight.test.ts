import { describe, expect, it } from 'vitest';
import { insightFactsFromReport, validateInsight } from '@jota/domain';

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

describe('insight API validation', () => {
  it('rejects invalid JSON-shaped payloads and unsupported claims', () => {
    expect(validateInsight(null, facts, { showCalories: false, recentMessages: [] }).reason).toBe('invalid_json');
    expect(
      validateInsight(
        {
          status: 'success',
          category: 'goal',
          headline: 'Nice',
          message: 'You hit 99 goal days.',
          evidenceIds: ['protein_goal_days_7d'],
          actionType: null,
        },
        facts,
        { showCalories: false, recentMessages: [] },
      ).reason,
    ).toBe('unsupported_number');
  });

  it('accepts insufficient data without inventing copy', () => {
    const result = validateInsight({ status: 'insufficient_data' }, facts, { showCalories: false, recentMessages: [] });
    expect(result.ok).toBe(true);
    expect(result.insight?.status).toBe('insufficient_data');
  });
});
