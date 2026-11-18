import { addDays, defaultMealForTime } from './dates';
import { eligibleDates, proteinMvps, proteinTrend, type AnalyticsLog } from './proteinAnalytics';
import { isWeekend, weeklySummary } from './progress';
import type { LocalDate, MealType, ProteinRange } from './types';

export type InsightCategory = 'meal_period' | 'weekday_weekend' | 'improvement' | 'goal_completion' | 'mvp';

export interface ProteinInsight {
  id: string;
  category: InsightCategory;
  /** Short card title. Headline stays as the factual sentence. */
  title?: string;
  headline: string;
  supporting: string;
  score: number;
}

const MEAL_LABEL: Record<MealType, string> = {
  breakfast: 'Breakfast',
  lunch: 'Lunch',
  dinner: 'Dinner',
  snack: 'Snacks',
};

function mealPeriodInsight(logs: readonly AnalyticsLog[], start: LocalDate, end: LocalDate): ProteinInsight | null {
  const entries = logs.filter(log => !log.deleted_at && log.log_date >= start && log.log_date <= end && log.protein_g > 0);
  if (entries.length < 5) return null;
  const grams: Record<MealType, number> = { breakfast: 0, lunch: 0, dinner: 0, snack: 0 };
  let total = 0;
  for (const log of entries) {
    const meal = defaultMealForTime(new Date(log.logged_at));
    grams[meal] += log.protein_g;
    total += log.protein_g;
  }
  if (!(total > 0)) return null;
  const winner = (Object.keys(grams) as MealType[]).sort((a, b) => grams[b] - grams[a])[0];
  if (!winner) return null;
  const share = grams[winner] / total;
  if (share < 0.4) return null;
  const pct = Math.round(share * 100);
  return {
    id: `meal_period:${winner}`,
    category: 'meal_period',
    title: `${MEAL_LABEL[winner]} is your protein powerhouse.`,
    headline: `${MEAL_LABEL[winner]} contributed ${pct}% of your logged protein this week.`,
    supporting: `${pct}% of the protein you logged this week came from ${MEAL_LABEL[winner].toLowerCase()}.`,
    score: 50 + pct,
  };
}

function weekdayInsight(
  totalsByDate: Readonly<Record<LocalDate, number>>,
  end: LocalDate,
  range: ProteinRange,
): ProteinInsight | null {
  const summary = weeklySummary(totalsByDate, end, range, 7);
  const weekdays = summary.days.filter(d => d.tracked && !isWeekend(d.date));
  const weekends = summary.days.filter(d => d.tracked && isWeekend(d.date));
  if (weekdays.length < 2 || weekends.length < 2) return null;
  const weekdayAvg = Math.round(weekdays.reduce((s, d) => s + d.total, 0) / weekdays.length);
  const weekendAvg = Math.round(weekends.reduce((s, d) => s + d.total, 0) / weekends.length);
  const gap = weekdayAvg - weekendAvg;
  if (Math.abs(gap) < 15) return null;
  const more = gap > 0 ? 'weekdays' : 'weekends';
  return {
    id: `weekday_weekend:${more}`,
    category: 'weekday_weekend',
    title: `Your average protein intake is higher on ${more}.`,
    headline: `You logged an average of ${Math.abs(gap)}g more protein on ${more}.`,
    supporting: 'That’s based on days you logged, not days left blank.',
    score: 40 + Math.min(Math.abs(gap), 40),
  };
}

function improvementInsight(
  totalsByDate: Readonly<Record<LocalDate, number>>,
  today: LocalDate,
): ProteinInsight | null {
  const trend = proteinTrend(totalsByDate, today, 7);
  if (trend.deltaG === null || Math.abs(trend.deltaG) < 10 || trend.loggedDays < 3) return null;
  if (trend.deltaG > 0) {
    return {
      id: 'improvement:up',
      category: 'improvement',
      headline: `Your average logged protein increased by ${trend.deltaG}g compared with last week.`,
      supporting: 'You’re building a more consistent routine.',
      score: 45 + Math.min(trend.deltaG, 30),
    };
  }
  return {
    id: 'improvement:down',
    category: 'improvement',
    headline: `Your average logged protein was ${Math.abs(trend.deltaG)}g lower than last week.`,
    supporting: 'Logged days only — unlogged days are left out of the average.',
    score: 20 + Math.min(Math.abs(trend.deltaG), 20),
  };
}

function goalInsight(
  totalsByDate: Readonly<Record<LocalDate, number>>,
  end: LocalDate,
  range: ProteinRange,
): ProteinInsight | null {
  const summary = weeklySummary(totalsByDate, end, range, 7);
  if (summary.trackedDays < 4) return null;
  return {
    id: `goal_completion:${summary.goalDays}/${summary.trackedDays}`,
    category: 'goal_completion',
    title: `You reached your goal on ${summary.goalDays} logged days.`,
    headline: `You reached your protein goal on ${summary.goalDays} of your ${summary.trackedDays} logged days.`,
    supporting: `Hitting ${range.min}g counts. Going above ${range.max}g still counts.`,
    score: 30 + Math.round((summary.goalDays / summary.trackedDays) * 40),
  };
}

function mvpInsight(logs: readonly AnalyticsLog[], today: LocalDate): ProteinInsight | null {
  const start = addDays(today, -29);
  const end = addDays(today, -1);
  const top = proteinMvps(logs, start, end, 'contributors')[0];
  if (!top || top.times < 2 || top.totalG < 80) return null;
  return {
    id: `mvp:${top.key}`,
    category: 'mvp',
    headline: `Your ${top.name} contributed ${top.totalG}g of logged protein this month.`,
    supporting: `${top.times} times logged · ${top.averageG}g average.`,
    score: 25 + Math.min(top.times * 4, 30),
  };
}

export function insightWeekStart(today: LocalDate): LocalDate {
  return addDays(today, -7);
}

/** Ranked, eligible insights only. Never invents stats. */
export function buildProteinInsights(
  logs: readonly AnalyticsLog[],
  totalsByDate: Readonly<Record<LocalDate, number>>,
  range: ProteinRange,
  today: LocalDate,
): ProteinInsight[] {
  if (eligibleDates(totalsByDate, today).length < 2) return [];
  const weekEnd = addDays(today, -1);
  const weekStart = addDays(weekEnd, -6);
  const candidates = [
    mealPeriodInsight(logs, weekStart, weekEnd),
    weekdayInsight(totalsByDate, weekEnd, range),
    improvementInsight(totalsByDate, today),
    goalInsight(totalsByDate, weekEnd, range),
    mvpInsight(logs, today),
  ].filter((insight): insight is ProteinInsight => insight !== null);
  return candidates.sort((a, b) => b.score - a.score);
}

export function pickPrimaryInsight(
  insights: readonly ProteinInsight[],
  persisted: { id: string | null; weekStart: LocalDate | null },
  weekStart: LocalDate,
): ProteinInsight | null {
  if (!insights.length) return null;
  if (persisted.weekStart === weekStart) {
    const same = insights.find(insight => insight.id === persisted.id);
    if (same) return same;
  }
  if (persisted.weekStart && persisted.weekStart !== weekStart && persisted.id) {
    const next = insights.find(insight => insight.id !== persisted.id);
    if (next) return next;
  }
  return insights[0] ?? null;
}
