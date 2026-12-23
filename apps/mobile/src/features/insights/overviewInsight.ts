import {
  completedLoggingDays,
  fallbackInsight,
  insightFactsFromReport,
  nutritionPeriodReport,
  type InsightPayload,
  type LocalDate,
} from '@jota/domain';
import { apiFetch } from '../../services/api/client';
import { getState, setState } from '../../state/appStore';
import { selectCalorieTargetForDate, selectRange, selectRangeForDate, selectTotalsByDate } from '../../state/selectors';

export interface OverviewInsightView {
  insight: InsightPayload | null;
  onboarding: boolean;
  loading: boolean;
}

function dataVersion(today: LocalDate): string {
  const state = getState();
  const logs = Object.values(state.logs);
  const latest = logs.reduce((max, log) => (log.updated_at > max ? log.updated_at : max), '');
  return [
    today,
    state.profile?.show_calories === true ? 'cal' : 'pro',
    state.profile?.protein_goal_min ?? '',
    state.profile?.protein_goal_max ?? '',
    state.profile?.calorie_goal ?? '',
    latest,
    (state.flags.goalChanges ?? []).length,
    (state.flags.calorieTargetChanges ?? []).length,
  ].join('|');
}

export function localOverviewFacts(today: LocalDate) {
  const state = getState();
  const showCalories = state.profile?.show_calories === true;
  const totals = selectTotalsByDate(state);
  const report = nutritionPeriodReport({
    totals,
    logs: Object.values(state.logs),
    today,
    range: selectRange(state),
    rangeForDate: selectRangeForDate(state),
    showCalories,
    calorieTargetForDate: selectCalorieTargetForDate(state),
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
  return { facts, showCalories, report };
}

let inflight: Promise<InsightPayload | null> | null = null;

export function cachedOverviewInsight(today: LocalDate): InsightPayload | null {
  const cached = getState().flags.overviewInsight;
  const showCalories = getState().profile?.show_calories === true;
  if (!cached || cached.date !== today) return null;
  if (!showCalories && (cached.insight.category === 'calories' || cached.insight.category === 'combined')) return null;
  if (!showCalories && cached.trackingMode === 'protein_calories') return null;
  return cached.insight;
}

export async function refreshOverviewInsight(today: LocalDate): Promise<InsightPayload | null> {
  const cached = getState().flags.overviewInsight;
  const version = dataVersion(today);
  const showCalories = getState().profile?.show_calories === true;
  if (cached && cached.date === today && cached.dataVersion === version) {
    if (showCalories || (cached.insight.category !== 'calories' && cached.insight.category !== 'combined')) {
      return cached.insight;
    }
  }
  if (inflight) return inflight;

  inflight = (async () => {
    const { facts } = localOverviewFacts(today);
    const fallback = facts.length ? fallbackInsight(facts) : null;
    try {
      const response = await apiFetch<{ insight: InsightPayload }>('/api/ai/insight', {
        method: 'POST',
        timeoutMs: 20_000,
        body: {
          today,
          surface: 'overview',
          goalChanges: getState().flags.goalChanges ?? [],
          calorieTargetChanges: getState().flags.calorieTargetChanges ?? [],
        },
      });
      const insight = response.insight;
      if (!showCalories && (insight.category === 'calories' || insight.category === 'combined')) {
        return fallback;
      }
      setState(s => ({
        flags: {
          ...s.flags,
          overviewInsight: {
            date: today,
            dataVersion: version,
            trackingMode: showCalories ? 'protein_calories' : 'protein',
            insight,
          },
          recentInsightMessages: [insight.message, ...(s.flags.recentInsightMessages ?? [])].filter(Boolean).slice(0, 8),
        },
      }));
      return insight;
    } catch {
      if (fallback) {
        setState(s => ({
          flags: {
            ...s.flags,
            overviewInsight: {
              date: today,
              dataVersion: version,
              trackingMode: showCalories ? 'protein_calories' : 'protein',
              insight: fallback,
            },
          },
        }));
      }
      return fallback;
    } finally {
      inflight = null;
    }
  })();

  return inflight;
}
