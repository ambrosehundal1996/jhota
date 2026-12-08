import { completeOnboarding, keepRangeAfterWeightChange, saveBodyWeight, saveManualRange, setCalorieGoal, setOnboardingCalorieGoal, setOnboardingGoal, setOnboardingName, setOnboardingWeight, setShowCalories, setWeightUnit, confirmRecalculatedRange } from '../src/features/profile/actions';
import { getState, initialAppData, useAppStore } from '../src/state/appStore';
import { storage } from '../src/state/storage';

async function relaunch() {
  const persisted = storage.getString('jota-app');
  useAppStore.setState(initialAppData(), true);
  if (persisted) storage.set('jota-app', persisted);
  await useAppStore.persist.rehydrate();
}

function onboard(weight: number, range: { min: number; max: number }, isCustom: boolean) {
  setOnboardingName('Ambrose');
  setOnboardingGoal('build_muscle');
  setOnboardingWeight(weight, 'lb');
  completeOnboarding(range, isCustom);
}

beforeEach(() => {
  storage.clearAll();
  useAppStore.setState(initialAppData(), true);
});

test('a custom range survives an app relaunch', async () => {
  onboard(180, { min: 125, max: 180 }, false);
  saveManualRange({ min: 150, max: 190 });
  await relaunch();
  const profile = getState().profile!;
  expect(profile.protein_goal_min).toBe(150);
  expect(profile.protein_goal_max).toBe(190);
  expect(profile.protein_goal_is_custom).toBe(true);
  expect(profile.onboarding_complete).toBe(true);
  expect(getState().flags.goalChanges).toHaveLength(1);
  expect(getState().flags.goalChanges[0]).toMatchObject({ min: 150, max: 190, priorMin: 125, priorMax: 180 });
});

test('changing body weight never silently overwrites a custom range', () => {
  onboard(180, { min: 150, max: 190 }, true);
  const result = saveBodyWeight(200, 'lb')!;
  expect(result.shouldPromptRangeUpdate).toBe(true);
  expect(result.suggestedRange).toMatchObject({ min: 140, max: 200 });
  expect(getState().profile).toMatchObject({ weight_value: 200, protein_goal_min: 150, protein_goal_max: 190 });

  keepRangeAfterWeightChange();
  expect(getState().profile).toMatchObject({ protein_goal_min: 150, protein_goal_max: 190, protein_goal_is_custom: true });
});

test('recalculating only applies after explicit confirmation', () => {
  onboard(180, { min: 125, max: 180 }, false);
  saveBodyWeight(150, 'lb');
  expect(getState().profile).toMatchObject({ protein_goal_min: 125, protein_goal_max: 180 });
  confirmRecalculatedRange();
  expect(getState().profile).toMatchObject({ protein_goal_min: 105, protein_goal_max: 150, protein_goal_is_custom: false });
});

test('switching units converts weight but keeps the range', () => {
  onboard(180, { min: 125, max: 180 }, false);
  setWeightUnit('kg');
  expect(getState().profile).toMatchObject({ weight_unit: 'kg', weight_value: 81.6, protein_goal_min: 125, protein_goal_max: 180 });
});

test('profile writes are queued for sync', () => {
  onboard(180, { min: 125, max: 180 }, false);
  const tables = getState().outbox.map(item => item.table);
  expect(tables).toEqual(expect.arrayContaining(['protein_tracker_profiles', 'notification_preferences']));
});

test('onboarding stores the name on the profile', () => {
  onboard(180, { min: 125, max: 180 }, false);
  expect(getState().profile?.display_name).toBe('Ambrose');
});

test('logging first protein after onboarding sets a pending log launch', () => {
  setOnboardingName('Ambrose');
  setOnboardingGoal('build_muscle');
  setOnboardingWeight(180, 'lb');
  completeOnboarding({ min: 125, max: 180 }, false, { openLog: true });
  expect(getState().flags.openLogAfterOnboarding).toBe(true);
});

test('show calories stays off by default and survives a relaunch when enabled', async () => {
  onboard(180, { min: 125, max: 180 }, false);
  expect(getState().profile!.show_calories).toBe(false);
  setShowCalories(true);
  await relaunch();
  expect(getState().profile!.show_calories).toBe(true);
});

test('onboarding can store a calorie goal and turn calories on', () => {
  setOnboardingName('Ambrose');
  setOnboardingGoal('build_muscle');
  setOnboardingWeight(180, 'lb');
  setOnboardingCalorieGoal(2200);
  completeOnboarding({ min: 125, max: 180 }, false);
  expect(getState().profile).toMatchObject({ calorie_goal: 2200, show_calories: true });
});

test('skipping the calorie goal leaves it unset', () => {
  onboard(180, { min: 125, max: 180 }, false);
  expect(getState().profile).toMatchObject({ calorie_goal: null, show_calories: false });
});

test('profile can set and clear a calorie goal', () => {
  onboard(180, { min: 125, max: 180 }, false);
  setCalorieGoal(1800);
  expect(getState().profile).toMatchObject({ calorie_goal: 1800, show_calories: true });
  setCalorieGoal(null);
  expect(getState().profile).toMatchObject({ calorie_goal: null, show_calories: true });
});

test('older persisted profiles without a calorie goal stay unset', async () => {
  onboard(180, { min: 125, max: 180 }, false);
  const raw = JSON.parse(storage.getString('jota-app')!);
  delete raw.state.profile.calorie_goal;
  delete raw.state.onboarding.calorieGoal;
  raw.version = 9;
  storage.set('jota-app', JSON.stringify(raw));
  await relaunch();
  expect(getState().profile!.calorie_goal).toBeNull();
  expect(getState().onboarding.calorieGoal).toBeNull();
});

test('older persisted profiles without show_calories stay off', async () => {
  onboard(180, { min: 125, max: 180 }, false);
  const raw = JSON.parse(storage.getString('jota-app')!);
  delete raw.state.profile.show_calories;
  raw.version = 7;
  storage.set('jota-app', JSON.stringify(raw));
  await relaunch();
  expect(getState().profile!.show_calories).toBe(false);
});
