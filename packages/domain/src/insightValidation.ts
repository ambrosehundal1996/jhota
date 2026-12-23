export const INSIGHT_CATEGORIES = [
  'improvement',
  'consistency',
  'logging',
  'goal',
  'calories',
  'combined',
  'foods',
  'timing',
  'weekend',
  'recovery',
  'milestone',
] as const;

export type InsightCategoryId = (typeof INSIGHT_CATEGORIES)[number];

export const INSIGHT_ACTIONS = ['view_trends', 'view_foods', 'view_day', 'log_recent_food'] as const;
export type InsightAction = (typeof INSIGHT_ACTIONS)[number];

export interface InsightFact {
  id: string;
  /** Numbers the model may cite for this fact. */
  values: number[];
  text: string;
  calorie: boolean;
}

export interface InsightPayload {
  status: 'success' | 'insufficient_data';
  category: InsightCategoryId | null;
  headline: string;
  message: string;
  evidenceIds: string[];
  actionType: InsightAction | null;
}

export interface InsightValidation {
  ok: boolean;
  reason: string | null;
  insight: InsightPayload | null;
}

const WORD_LIMIT = 35;
const CALORIE_WORDS = /\b(calorie|calories|kcal|budget)\b/i;

function words(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function sentences(text: string): number {
  return text
    .split(/[.!?]+/)
    .map(part => part.trim())
    .filter(Boolean).length;
}

function citedNumbers(text: string): number[] {
  return [...text.matchAll(/-?\d+(?:\.\d+)?/g)].map(match => Number(match[0])).filter(n => Number.isFinite(n));
}

function near(value: number, allowed: readonly number[]): boolean {
  return allowed.some(item => Math.abs(item - value) < 0.51 || Math.abs(item - value) <= Math.max(1, Math.abs(item) * 0.02));
}

function normalize(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function insightsTooSimilar(a: string, b: string): boolean {
  const left = normalize(a);
  const right = normalize(b);
  if (!left || !right) return false;
  if (left === right) return true;
  const leftWords = new Set(left.split(' '));
  const rightWords = right.split(' ');
  const overlap = rightWords.filter(word => leftWords.has(word)).length;
  return overlap / Math.max(rightWords.length, 1) >= 0.8;
}

/** Rejects invented numbers, calorie talk for protein-only users, and repeats. */
export function validateInsight(
  raw: unknown,
  facts: readonly InsightFact[],
  options: { showCalories: boolean; recentMessages: readonly string[] },
): InsightValidation {
  if (!raw || typeof raw !== 'object') return { ok: false, reason: 'invalid_json', insight: null };
  const body = raw as Record<string, unknown>;
  if (body.status === 'insufficient_data') {
    return {
      ok: true,
      reason: null,
      insight: {
        status: 'insufficient_data',
        category: null,
        headline: '',
        message: '',
        evidenceIds: [],
        actionType: null,
      },
    };
  }
  if (body.status !== 'success') return { ok: false, reason: 'bad_status', insight: null };
  const category = body.category;
  if (typeof category !== 'string' || !(INSIGHT_CATEGORIES as readonly string[]).includes(category)) {
    return { ok: false, reason: 'bad_category', insight: null };
  }
  const headline = typeof body.headline === 'string' ? body.headline.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!headline || !message) return { ok: false, reason: 'empty_copy', insight: null };
  if (words(`${headline} ${message}`) > WORD_LIMIT) return { ok: false, reason: 'too_long', insight: null };
  if (sentences(message) > 2) return { ok: false, reason: 'too_many_sentences', insight: null };
  if (!options.showCalories && (CALORIE_WORDS.test(headline) || CALORIE_WORDS.test(message) || category === 'calories' || category === 'combined')) {
    return { ok: false, reason: 'calories_hidden', insight: null };
  }
  const evidence = Array.isArray(body.evidenceIds) ? body.evidenceIds.filter((id): id is string => typeof id === 'string') : [];
  if (!evidence.length) return { ok: false, reason: 'missing_evidence', insight: null };
  const factById = new Map(facts.map(fact => [fact.id, fact]));
  if (evidence.some(id => !factById.has(id))) return { ok: false, reason: 'unknown_evidence', insight: null };
  if (!options.showCalories && evidence.some(id => factById.get(id)?.calorie)) {
    return { ok: false, reason: 'calories_hidden', insight: null };
  }
  const allowed = evidence.flatMap(id => factById.get(id)?.values ?? []);
  const cited = citedNumbers(`${headline} ${message}`);
  if (cited.some(value => !near(value, allowed))) return { ok: false, reason: 'unsupported_number', insight: null };
  if (options.recentMessages.some(prev => insightsTooSimilar(prev, message) || insightsTooSimilar(prev, headline))) {
    return { ok: false, reason: 'repeated', insight: null };
  }
  const action = body.actionType;
  const actionType =
    action == null ? null : typeof action === 'string' && (INSIGHT_ACTIONS as readonly string[]).includes(action) ? (action as InsightAction) : undefined;
  if (actionType === undefined) return { ok: false, reason: 'bad_action', insight: null };
  return {
    ok: true,
    reason: null,
    insight: {
      status: 'success',
      category: category as InsightCategoryId,
      headline,
      message,
      evidenceIds: evidence,
      actionType,
    },
  };
}

export function insightFactsFromReport(report: {
  showCalories: boolean;
  protein: {
    loggedDays: number;
    averageG: number | null;
    goalDays: number;
    belowDays: number;
    averageShortfallG: number | null;
    goalRate: number | null;
  };
  previousGoalDays: number | null;
  previousLoggedDays: number | null;
  goalDaysDelta: number | null;
  proteinDeltaG: number | null;
  foods: { name: string; times: number; totalG: number; share: number }[];
  weekdayAverageG: number | null;
  weekendAverageG: number | null;
  weekdayDays: number;
  weekendDays: number;
  earlyProtein: { thresholdG: number; earlyDays: number; earlyGoalRate: number; otherDays: number; otherGoalRate: number } | null;
  currentStreak: number;
  loggingDays14: number | null;
  calories: { reliableDays: number; averageKcal: number | null; withinBudgetDays: number } | null;
  combined: { bothGoalDays: number; bothEligibleDays: number } | null;
}): InsightFact[] {
  const facts: InsightFact[] = [];
  const p = report.protein;
  if (p.loggedDays >= 3 && p.averageG != null) {
    facts.push({
      id: 'protein_avg_7d',
      values: [p.averageG, p.loggedDays],
      text: `Average protein on ${p.loggedDays} completed logged days: ${p.averageG}g.`,
      calorie: false,
    });
  }
  if (p.loggedDays >= 3) {
    facts.push({
      id: 'protein_goal_days_7d',
      values: [p.goalDays, p.loggedDays, Math.round((p.goalRate ?? 0) * 100)],
      text: `Protein goal reached on ${p.goalDays} of ${p.loggedDays} completed logged days.`,
      calorie: false,
    });
  }
  if (report.previousGoalDays != null && report.previousLoggedDays != null && report.goalDaysDelta != null && p.loggedDays >= 3) {
    facts.push({
      id: 'goal_days_vs_previous',
      values: [p.goalDays, report.previousGoalDays, report.goalDaysDelta, p.loggedDays, report.previousLoggedDays],
      text: `Goal days this period: ${p.goalDays}. Previous equivalent period: ${report.previousGoalDays}.`,
      calorie: false,
    });
  }
  if (report.proteinDeltaG != null && p.averageG != null) {
    facts.push({
      id: 'protein_avg_delta',
      values: [p.averageG, report.proteinDeltaG, Math.abs(report.proteinDeltaG)],
      text: `Completed-day protein average changed by ${report.proteinDeltaG}g versus the previous period.`,
      calorie: false,
    });
  }
  if (p.averageShortfallG != null && p.belowDays >= 2) {
    facts.push({
      id: 'protein_shortfall',
      values: [p.averageShortfallG, p.belowDays],
      text: `On ${p.belowDays} logged days, protein was short of the range by ${p.averageShortfallG}g on average.`,
      calorie: false,
    });
  }
  const top = report.foods[0];
  if (top && top.times >= 2 && p.loggedDays >= 3) {
    const pct = Math.round(top.share * 100);
    facts.push({
      id: 'top_food_share',
      values: [pct, top.times, top.totalG],
      text: `${top.name} was logged ${top.times} times and contributed ${pct}% of logged protein.`,
      calorie: false,
    });
  }
  if (
    report.weekdayAverageG != null &&
    report.weekendAverageG != null &&
    report.weekdayDays >= 2 &&
    report.weekendDays >= 2
  ) {
    const gap = report.weekdayAverageG - report.weekendAverageG;
    facts.push({
      id: 'weekday_weekend_gap',
      values: [report.weekdayAverageG, report.weekendAverageG, Math.abs(gap)],
      text: `Weekday average ${report.weekdayAverageG}g across ${report.weekdayDays} days. Weekend average ${report.weekendAverageG}g across ${report.weekendDays} days.`,
      calorie: false,
    });
  }
  if (report.earlyProtein) {
    const early = Math.round(report.earlyProtein.earlyGoalRate * 100);
    const other = Math.round(report.earlyProtein.otherGoalRate * 100);
    facts.push({
      id: 'early_protein_link',
      values: [report.earlyProtein.thresholdG, early, other, report.earlyProtein.earlyDays, report.earlyProtein.otherDays],
      text: `On days with at least ${report.earlyProtein.thresholdG}g before noon, the goal was reached ${early}% of the time, versus ${other}% on other logged days.`,
      calorie: false,
    });
  }
  if (report.currentStreak >= 2) {
    facts.push({
      id: 'goal_streak',
      values: [report.currentStreak],
      text: `Current protein goal streak: ${report.currentStreak} days.`,
      calorie: false,
    });
  }
  if (report.loggingDays14 != null && report.loggingDays14 >= 3) {
    facts.push({
      id: 'logging_14d',
      values: [report.loggingDays14, 14],
      text: `Meals were logged on ${report.loggingDays14} of the last 14 completed days.`,
      calorie: false,
    });
  }
  if (report.showCalories && report.calories && report.calories.reliableDays >= 3 && report.calories.averageKcal != null) {
    facts.push({
      id: 'calorie_avg',
      values: [report.calories.averageKcal, report.calories.reliableDays, report.calories.withinBudgetDays],
      text: `Average calories on ${report.calories.reliableDays} fully logged days: ${report.calories.averageKcal} kcal.`,
      calorie: true,
    });
  }
  if (report.showCalories && report.combined && report.combined.bothEligibleDays >= 3) {
    facts.push({
      id: 'both_goals',
      values: [report.combined.bothGoalDays, report.combined.bothEligibleDays],
      text: `Protein goal and calorie budget were both met on ${report.combined.bothGoalDays} of ${report.combined.bothEligibleDays} fully logged days.`,
      calorie: true,
    });
  }
  return facts;
}

/** Factual fallback built only from calculated facts. Not used as the daily AI insight when generation succeeds. */
export function fallbackInsight(facts: readonly InsightFact[]): InsightPayload | null {
  const preferred = ['goal_days_vs_previous', 'protein_goal_days_7d', 'top_food_share', 'logging_14d', 'protein_avg_7d'];
  const fact = preferred.map(id => facts.find(item => item.id === id)).find(Boolean) ?? facts[0];
  if (!fact) return null;
  return {
    status: 'success',
    category: fact.id.startsWith('top_food') ? 'foods' : fact.id.includes('goal') ? 'goal' : 'consistency',
    headline: 'From your logged days',
    message: fact.text,
    evidenceIds: [fact.id],
    actionType: fact.id.startsWith('top_food') ? 'view_foods' : 'view_trends',
  };
}
