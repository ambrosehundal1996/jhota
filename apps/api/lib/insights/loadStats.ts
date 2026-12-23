import {
  completedLoggingDays,
  computeTotalsByDate,
  insightFactsFromReport,
  nutritionPeriodReport,
  resolveCalorieTarget,
  resolveGoal,
  type CalorieTargetChange,
  type GoalChange,
  type InsightFact,
  type LocalDate,
  type NutritionLog,
  type ProteinRange,
} from '@jota/domain';
import { supabaseAdmin } from '../supabaseAdmin.js';

interface ProfileRow {
  protein_goal_min: number | null;
  protein_goal_max: number | null;
  show_calories: boolean | null;
  calorie_goal: number | null;
  timezone: string | null;
}

export interface InsightStatsInput {
  userId: string;
  today: LocalDate;
  goalChanges: GoalChange[];
  calorieTargetChanges: CalorieTargetChange[];
}

function localToday(timeZone: string | null | undefined): LocalDate {
  try {
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: timeZone || 'UTC',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date()) as LocalDate;
  } catch {
    return new Date().toISOString().slice(0, 10) as LocalDate;
  }
}

export async function loadInsightFacts(input: InsightStatsInput): Promise<{
  facts: InsightFact[];
  showCalories: boolean;
  dataVersion: string;
  today: LocalDate;
}> {
  const db = supabaseAdmin();
  const [{ data: profile }, { data: logs }, { data: overrides }] = await Promise.all([
    db
      .from('protein_tracker_profiles')
      .select('protein_goal_min, protein_goal_max, show_calories, calorie_goal, timezone')
      .eq('id', input.userId)
      .maybeSingle(),
    db
      .from('food_logs')
      .select(
        'log_date, logged_at, food_name, brand, serving_quantity, serving_unit, protein_g, calories, source, deleted_at, external_provider, external_food_id, custom_food_id, notes, updated_at',
      )
      .eq('user_id', input.userId)
      .order('updated_at', { ascending: false })
      .limit(2000),
    db
      .from('daily_overrides')
      .select('log_date, protein_total_g, deleted_at, updated_at')
      .eq('user_id', input.userId),
  ]);

  const row = (profile ?? null) as ProfileRow | null;
  const today = /^\d{4}-\d{2}-\d{2}$/.test(input.today) ? input.today : localToday(row?.timezone);
  const range: ProteinRange = {
    min: row?.protein_goal_min && row.protein_goal_min > 0 ? row.protein_goal_min : 120,
    max: row?.protein_goal_max && row.protein_goal_max > 0 ? row.protein_goal_max : 160,
  };
  const showCalories = row?.show_calories === true;
  const nutritionLogs = ((logs ?? []) as (NutritionLog & { updated_at?: string })[]).map(log => ({
    ...log,
    protein_g: Number(log.protein_g),
    calories: log.calories == null ? null : Number(log.calories),
  }));
  const totals = computeTotalsByDate(
    nutritionLogs.map(log => ({
      log_date: log.log_date,
      protein_g: Number(log.protein_g),
      deleted_at: log.deleted_at,
    })),
    (overrides ?? []).map(item => ({
      log_date: item.log_date as LocalDate,
      protein_total_g: Number(item.protein_total_g),
      deleted_at: (item.deleted_at as string | null) ?? null,
    })),
  );

  const rangeForDate = (date: LocalDate) => resolveGoal(date, input.goalChanges, range).range;
  const calorieTargetForDate = (date: LocalDate) =>
    resolveCalorieTarget(date, input.calorieTargetChanges, row?.calorie_goal ?? null);

  const report = nutritionPeriodReport({
    totals,
    logs: nutritionLogs,
    today,
    range,
    rangeForDate,
    showCalories,
    calorieTargetForDate,
    period: 'last_7',
  });

  const facts = insightFactsFromReport({
    showCalories,
    protein: report.protein,
    previousGoalDays: report.previousProtein?.goalDays ?? null,
    previousLoggedDays: report.previousProtein?.loggedDays ?? null,
    goalDaysDelta: report.goalDaysDelta,
    proteinDeltaG: report.proteinDeltaG,
    foods: report.foods.map(food => ({ name: food.name, times: food.times, totalG: food.totalG, share: food.share })),
    weekdayAverageG: report.weekdayAverageG,
    weekendAverageG: report.weekendAverageG,
    weekdayDays: report.weekdayDays,
    weekendDays: report.weekendDays,
    earlyProtein: report.earlyProtein,
    currentStreak: report.currentStreak,
    loggingDays14: completedLoggingDays(totals, today, 14),
    calories: report.calories,
    combined: report.combined,
  });

  const latestLog = nutritionLogs[0]?.updated_at ?? '';
  const latestOverride = (overrides ?? [])
    .map(item => String(item.updated_at ?? ''))
    .sort()
    .at(-1) ?? '';
  const dataVersion = [
    today,
    showCalories ? 'cal' : 'pro',
    range.min,
    range.max,
    row?.calorie_goal ?? '',
    latestLog,
    latestOverride,
    input.goalChanges.length,
    input.calorieTargetChanges.length,
  ].join('|');

  return { facts, showCalories, dataVersion, today };
}
