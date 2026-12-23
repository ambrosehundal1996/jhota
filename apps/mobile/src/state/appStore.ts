import {
  DEFAULT_REMINDER_PREFERENCES,
  type CalorieTargetChange,
  type GoalChange,
  type GoalType,
  type InsightPayload,
  type LocalDate,
  type WeightUnit,
} from '@jota/domain';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import type {
  AccessGroupSnapshot,
  AiDraft,
  CustomFood,
  DailyOverride,
  Favorite,
  FoodLog,
  NotificationPreferences,
  OutboxItem,
  Profile,
  SavedMeal,
  SavedMealItem,
  SubscriptionSnapshot,
  SyncedTable,
} from '../types/models';
import { zustandStorage } from './storage';

/** Placeholder owner for rows created before the first (anonymous) session exists. */
export const LOCAL_USER_ID = 'local';

export interface OnboardingDraft {
  displayName: string | null;
  goalType: GoalType | null;
  weightValue: number | null;
  weightUnit: WeightUnit;
  calorieGoal: number | null;
}

export interface AppFlags {
  notificationPromptShown: boolean;
  /** Local calendar date of the last goal celebration. Once-per-day; never re-fires after a delete. */
  celebratedDate: LocalDate | null;
  pendingCelebrationDate: LocalDate | null;
  /** Date for which the halfway chip already played. */
  halfwayDate: LocalDate | null;
  reportedReminderIds: string[];
  devBypassPaywall: boolean;
  /** Open the log modal once after “Log your first protein” in onboarding. */
  openLogAfterOnboarding: boolean;
  /** Last local date we sent `day_closed` for. */
  lastClosedDate: LocalDate | null;
  /** Last local date the app was opened. Empty days still close so misses count. */
  lastOpenedDate: LocalDate | null;
  /** Stable Progress insight id, rotated weekly. */
  progressInsightId: string | null;
  progressInsightWeek: LocalDate | null;
  /** Goal updates saved from the day they change. Empty until the first change after install. */
  goalChanges: GoalChange[];
  /** Null until Progress has seeded milestones already earned, so they are not celebrated retroactively. */
  celebratedMilestoneIds: string[] | null;
  /** Up to two pinned Log again shortcuts, stable order. */
  pinnedFoodKeys: string[];
  /** Calorie target changes saved from the day they change. */
  calorieTargetChanges: CalorieTargetChange[];
  /** Lock Screen shortcut: camera meal logging or numeric Quick Add. */
  lockScreenShortcut: 'camera' | 'quick_add';
  /** Last Overview insight shown, reused until the local day or data version changes. */
  overviewInsight: {
    date: LocalDate;
    dataVersion: string;
    trackingMode: 'protein' | 'protein_calories';
    insight: InsightPayload;
  } | null;
  recentInsightMessages: string[];
}

export interface AppData {
  userId: string;
  isAnonymous: boolean;
  appleLinked: boolean;
  profile: Profile | null;
  onboarding: OnboardingDraft;
  logs: Record<string, FoodLog>;
  overrides: Record<string, DailyOverride>;
  favorites: Record<string, Favorite>;
  customFoods: Record<string, CustomFood>;
  savedMeals: Record<string, SavedMeal>;
  savedMealItems: Record<string, SavedMealItem>;
  notificationPrefs: NotificationPreferences;
  outbox: OutboxItem[];
  lastPulledAt: Partial<Record<SyncedTable, string>>;
  subscription: SubscriptionSnapshot | null;
  /** Cached so free-group users keep access offline. Null until the first successful sync. */
  accessGroup: AccessGroupSnapshot | null;
  aiDraft: AiDraft | null;
  flags: AppFlags;
}

export const defaultNotificationPrefs = (userId: string): NotificationPreferences => ({
  user_id: userId,
  enabled: DEFAULT_REMINDER_PREFERENCES.enabled,
  morning_9am: DEFAULT_REMINDER_PREFERENCES.morning9am,
  zero_log_2pm: DEFAULT_REMINDER_PREFERENCES.zeroLog2pm,
  remaining_4pm: DEFAULT_REMINDER_PREFERENCES.remaining4pm,
  remaining_7pm: DEFAULT_REMINDER_PREFERENCES.remaining7pm,
  zero_log_8pm: DEFAULT_REMINDER_PREFERENCES.zeroLog8pm,
  progress_reminder: DEFAULT_REMINDER_PREFERENCES.progressReminder,
  permission_status: null,
  updated_at: new Date(0).toISOString(),
});

export const initialAppData = (): AppData => ({
  userId: LOCAL_USER_ID,
  isAnonymous: true,
  appleLinked: false,
  profile: null,
  onboarding: { displayName: null, goalType: null, weightValue: null, weightUnit: 'lb', calorieGoal: null },
  logs: {},
  overrides: {},
  favorites: {},
  customFoods: {},
  savedMeals: {},
  savedMealItems: {},
  notificationPrefs: defaultNotificationPrefs(LOCAL_USER_ID),
  outbox: [],
  lastPulledAt: {},
  subscription: null,
  accessGroup: null,
  aiDraft: null,
  flags: {
    notificationPromptShown: false,
    celebratedDate: null,
    pendingCelebrationDate: null,
    halfwayDate: null,
    reportedReminderIds: [],
    devBypassPaywall: false,
    openLogAfterOnboarding: false,
    lastClosedDate: null,
    lastOpenedDate: null,
    progressInsightId: null,
    progressInsightWeek: null,
    goalChanges: [],
    celebratedMilestoneIds: null,
    pinnedFoodKeys: [],
    calorieTargetChanges: [],
    lockScreenShortcut: 'camera',
    overviewInsight: null,
    recentInsightMessages: [],
  },
});

export const useAppStore = create<AppData>()(
  persist(initialAppData, {
    name: 'jota-app',
    version: 13,
    storage: createJSONStorage(() => zustandStorage),
    migrate: (persisted, version) => {
      const state = persisted as AppData;
      if (version < 2) {
        state.notificationPrefs = { ...defaultNotificationPrefs(state.userId), ...state.notificationPrefs };
      }
      if (version < 3) {
        state.flags = { ...state.flags, halfwayDate: state.flags.halfwayDate ?? null };
      }
      if (version < 4) {
        const prev = state.onboarding;
        state.onboarding = {
          displayName: prev?.displayName ?? null,
          goalType: prev?.goalType ?? null,
          weightValue: prev?.weightValue ?? null,
          weightUnit: prev?.weightUnit ?? 'lb',
          calorieGoal: prev?.calorieGoal ?? null,
        };
      }
      if (version < 5) {
        state.flags = { ...state.flags, openLogAfterOnboarding: state.flags?.openLogAfterOnboarding ?? false };
      }
      if (version < 6) {
        state.flags = {
          ...state.flags,
          lastClosedDate: state.flags?.lastClosedDate ?? null,
          lastOpenedDate: state.flags?.lastOpenedDate ?? null,
        };
      }
      if (version < 7) {
        state.flags = {
          ...state.flags,
          progressInsightId: state.flags?.progressInsightId ?? null,
          progressInsightWeek: state.flags?.progressInsightWeek ?? null,
        };
      }
      if (version < 8 && state.profile) {
        state.profile = { ...state.profile, show_calories: state.profile.show_calories === true };
      }
      if (version < 9) {
        state.flags = {
          ...state.flags,
          goalChanges: state.flags?.goalChanges ?? [],
          celebratedMilestoneIds: state.flags?.celebratedMilestoneIds ?? null,
        };
      }
      if (version < 10) {
        state.onboarding = { ...state.onboarding, calorieGoal: state.onboarding?.calorieGoal ?? null };
        if (state.profile) state.profile = { ...state.profile, calorie_goal: state.profile.calorie_goal ?? null };
      }
      if (version < 11 && state.profile) {
        state.profile = { ...state.profile, adaptive_range: state.profile.adaptive_range === true };
      }
      if (version < 12) {
        state.accessGroup = state.accessGroup ?? null;
      }
      if (version < 13) {
        state.flags = {
          ...state.flags,
          pinnedFoodKeys: state.flags?.pinnedFoodKeys ?? [],
          calorieTargetChanges: state.flags?.calorieTargetChanges ?? [],
          lockScreenShortcut: state.flags?.lockScreenShortcut === 'quick_add' ? 'quick_add' : 'camera',
          overviewInsight: state.flags?.overviewInsight ?? null,
          recentInsightMessages: state.flags?.recentInsightMessages ?? [],
        };
      }
      return state;
    },
  }),
);

export const getState = () => useAppStore.getState();
export const setState = useAppStore.setState;
