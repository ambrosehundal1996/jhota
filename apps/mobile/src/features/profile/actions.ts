import {
  appendCalorieTargetChange,
  appendGoalChange,
  applyManualRange,
  applyRecalculatedRange,
  changeBodyWeight,
  convertWeight,
  keepCurrentRange,
  toLocalDate,
  type GoalSettings,
  type GoalType,
  type ProteinRange,
  type WeightChangeResult,
  type WeightUnit,
} from '@jota/domain';
import { analytics } from '../../analytics';
import { deviceTimezone } from '../../analytics/events';
import { getState, setState } from '../../state/appStore';
import { enqueueUpsert } from '../../state/outbox';
import type { NotificationPreferences, Profile } from '../../types/models';
import { nowIso } from '../../utils/id';

export function toGoalSettings(profile: Profile): GoalSettings {
  return {
    weightValue: profile.weight_value ?? 0,
    weightUnit: profile.weight_unit,
    proteinGoalMin: profile.protein_goal_min ?? 0,
    proteinGoalMax: profile.protein_goal_max ?? 0,
    proteinGoalIsCustom: profile.protein_goal_is_custom,
  };
}

function writeProfile(next: Profile): void {
  const profile = { ...next, updated_at: nowIso() };
  setState({ profile });
  enqueueUpsert('protein_tracker_profiles', profile.id, { ...profile });
  const name = profile.display_name?.trim() || null;
  analytics.identify(profile.id, {
    ...(name ? { name, $name: name, display_name: name } : {}),
    timezone: profile.timezone || deviceTimezone(),
  });
}

function rememberRange(prior: ProteinRange, next: ProteinRange): void {
  if (!(prior.min > 0) || !(prior.max > 0)) return;
  const today = toLocalDate(new Date());
  setState(s => ({
    flags: {
      ...s.flags,
      goalChanges: appendGoalChange(s.flags.goalChanges ?? [], today, prior, next),
      overviewInsight: null,
    },
  }));
}

function applySettings(settings: GoalSettings): void {
  const profile = getState().profile;
  if (!profile) return;
  writeProfile({
    ...profile,
    weight_value: settings.weightValue,
    weight_unit: settings.weightUnit,
    protein_goal_min: settings.proteinGoalMin,
    protein_goal_max: settings.proteinGoalMax,
    protein_goal_is_custom: settings.proteinGoalIsCustom,
  });
}

// ---------------------------------------------------------------------------
// Onboarding
// ---------------------------------------------------------------------------

export const DISPLAY_NAME_MAX = 30;

export function normalizeDisplayName(raw: string): string {
  return raw.replace(/\s+/g, ' ').trim().slice(0, DISPLAY_NAME_MAX);
}

export function setOnboardingName(displayName: string): void {
  setState(s => ({ onboarding: { ...s.onboarding, displayName: normalizeDisplayName(displayName) || null } }));
}

export function setOnboardingGoal(goalType: GoalType): void {
  setState(s => ({ onboarding: { ...s.onboarding, goalType } }));
  analytics.track('goal_selected', { goal_type: goalType });
}

export function setOnboardingWeight(weightValue: number, weightUnit: WeightUnit): void {
  setState(s => ({ onboarding: { ...s.onboarding, weightValue, weightUnit } }));
  analytics.track('weight_entered', { unit: weightUnit });
}

export function setOnboardingCalorieGoal(calorieGoal: number | null): void {
  setState(s => ({ onboarding: { ...s.onboarding, calorieGoal } }));
}

export function completeOnboarding(range: ProteinRange, isCustom: boolean, opts?: { openLog?: boolean }): Profile {
  const { userId, onboarding, notificationPrefs, profile: existing } = getState();
  const now = nowIso();
  const profile: Profile = {
    id: userId,
    goal_type: onboarding.goalType,
    weight_value: onboarding.weightValue,
    weight_unit: onboarding.weightUnit,
    protein_goal_min: range.min,
    protein_goal_max: range.max,
    protein_goal_is_custom: isCustom,
    timezone: deviceTimezone(),
    display_name: onboarding.displayName?.trim() || existing?.display_name || null,
    onboarding_complete: true,
    show_calories: existing?.show_calories === true || onboarding.calorieGoal != null,
    calorie_goal: onboarding.calorieGoal,
    adaptive_range: existing?.adaptive_range === true,
    created_at: existing?.created_at ?? now,
    updated_at: now,
  };
  writeProfile(profile);
  const prefs = { ...notificationPrefs, user_id: userId, updated_at: now };
  setState({ notificationPrefs: prefs });
  enqueueUpsert('notification_preferences', userId, { ...prefs });
  analytics.track(isCustom ? 'protein_range_customized' : 'protein_range_accepted', { min: range.min, max: range.max });
  analytics.track('onboarding_completed', {
    goal_type: onboarding.goalType,
    custom_range: isCustom,
    open_log: !!opts?.openLog,
    has_calorie_goal: onboarding.calorieGoal != null,
  });
  if (onboarding.calorieGoal != null) {
    analytics.track('calorie_goal_set', { calories: onboarding.calorieGoal, from: 'onboarding' });
  }
  if (opts?.openLog) {
    setState(s => ({ flags: { ...s.flags, openLogAfterOnboarding: true } }));
  }
  return profile;
}

// ---------------------------------------------------------------------------
// Protein goal (never silently overwritten)
// ---------------------------------------------------------------------------

export function saveManualRange(range: ProteinRange): void {
  const profile = getState().profile;
  if (!profile) return;
  if (profile.protein_goal_min && profile.protein_goal_max) {
    rememberRange({ min: profile.protein_goal_min, max: profile.protein_goal_max }, range);
  }
  applySettings(applyManualRange(toGoalSettings(profile), range));
  analytics.track('protein_range_customized', { min: range.min, max: range.max, from: 'profile' });
}

/** Call only after the user confirmed the previewed range. */
export function confirmRecalculatedRange(): void {
  const profile = getState().profile;
  if (!profile) return;
  const next = applyRecalculatedRange(toGoalSettings(profile));
  if (profile.protein_goal_min && profile.protein_goal_max) {
    rememberRange(
      { min: profile.protein_goal_min, max: profile.protein_goal_max },
      { min: next.proteinGoalMin, max: next.proteinGoalMax },
    );
  }
  applySettings(next);
  analytics.track('protein_range_recalculated', { min: next.proteinGoalMin, max: next.proteinGoalMax });
}

/** Saves only the weight. Returns the suggestion so the UI can ask before changing the range. */
export function saveBodyWeight(weightValue: number, weightUnit: WeightUnit): WeightChangeResult | null {
  const profile = getState().profile;
  if (!profile) return null;
  const result = changeBodyWeight(toGoalSettings(profile), weightValue, weightUnit);
  applySettings(result.settings);
  analytics.track('body_weight_changed', { unit: weightUnit, prompt: result.shouldPromptRangeUpdate });
  return result;
}

export function keepRangeAfterWeightChange(): void {
  const profile = getState().profile;
  if (!profile) return;
  applySettings(keepCurrentRange(toGoalSettings(profile)));
}

export function setGoalType(goalType: GoalType): void {
  const profile = getState().profile;
  if (!profile) return;
  writeProfile({ ...profile, goal_type: goalType });
  analytics.track('goal_selected', { goal_type: goalType, from: 'profile' });
}

/** Changes display units; converts the stored weight but never touches the protein range. */
export function setWeightUnit(unit: WeightUnit): void {
  const profile = getState().profile;
  if (!profile || profile.weight_unit === unit) return;
  const weight = profile.weight_value === null ? null : convertWeight(profile.weight_value, profile.weight_unit, unit);
  writeProfile({ ...profile, weight_unit: unit, weight_value: weight });
}

export function setCalorieGoal(calorieGoal: number | null): void {
  const profile = getState().profile;
  if (!profile || profile.calorie_goal === calorieGoal) return;
  const today = toLocalDate(new Date());
  setState(s => ({
    flags: {
      ...s.flags,
      calorieTargetChanges: appendCalorieTargetChange(
        s.flags.calorieTargetChanges ?? [],
        today,
        profile.calorie_goal,
        calorieGoal,
      ),
      overviewInsight: null,
    },
  }));
  writeProfile({
    ...profile,
    calorie_goal: calorieGoal,
    show_calories: calorieGoal != null ? true : profile.show_calories,
  });
  analytics.track(calorieGoal == null ? 'calorie_goal_cleared' : 'calorie_goal_set', {
    calories: calorieGoal,
    from: 'profile',
  });
}

export function setShowCalories(enabled: boolean): void {
  const profile = getState().profile;
  if (!profile || profile.show_calories === enabled) return;
  writeProfile({ ...profile, show_calories: enabled });
  setState(s => ({ flags: { ...s.flags, overviewInsight: null } }));
}

export function setLockScreenShortcut(shortcut: 'camera' | 'quick_add'): void {
  setState(s => ({ flags: { ...s.flags, lockScreenShortcut: shortcut } }));
}

export function setAdaptiveRange(enabled: boolean): void {
  const profile = getState().profile;
  if (!profile || profile.adaptive_range === enabled) return;
  writeProfile({ ...profile, adaptive_range: enabled });
}

export function setDisplayName(name: string | null): void {
  const profile = getState().profile;
  if (!profile) return;
  const display_name = name ? normalizeDisplayName(name) || null : null;
  if (profile.display_name === display_name) return;
  writeProfile({ ...profile, display_name });
}

export function updateNotificationPrefs(patch: Partial<Omit<NotificationPreferences, 'user_id'>>): void {
  const state = getState();
  const prefs = { ...state.notificationPrefs, ...patch, user_id: state.userId, updated_at: nowIso() };
  setState({ notificationPrefs: prefs });
  enqueueUpsert('notification_preferences', state.userId, { ...prefs });
}
