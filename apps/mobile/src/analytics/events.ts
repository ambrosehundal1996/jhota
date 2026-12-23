/**
 * Every analytics event the app may emit. Properties must never include photo contents,
 * food-photo URLs, or free-text the user typed about their meal. Profile `name` is allowed.
 */
export type AnalyticsEvent =
  | 'app_opened'
  | 'onboarding_started'
  | 'goal_selected'
  | 'weight_entered'
  | 'protein_range_suggested'
  | 'protein_range_accepted'
  | 'protein_range_customized'
  | 'onboarding_completed'
  | 'calorie_goal_set'
  | 'calorie_goal_cleared'
  | 'log_started'
  | 'food_searched'
  | 'search_no_results'
  | 'food_logged'
  | 'food_log_edited'
  | 'food_log_deleted'
  | 'recent_food_logged'
  | 'favorite_food_logged'
  | 'favorite_added'
  | 'custom_food_created'
  | 'quick_add_used'
  | 'daily_total_set'
  | 'daily_total_removed'
  | 'ai_photo_started'
  | 'ai_photo_completed'
  | 'ai_photo_failed'
  | 'ai_analysis_confidence_assigned'
  | 'ai_low_confidence_result'
  | 'ai_confidence_details_opened'
  | 'ai_clarification_requested'
  | 'ai_clarification_completed'
  | 'ai_estimate_edited'
  | 'ai_estimate_confirmed'
  | 'barcode_scanned'
  | 'barcode_not_found'
  | 'meal_copied'
  | 'saved_meal_created'
  | 'saved_meal_logged'
  | 'goal_reached'
  | 'notification_prompt_shown'
  | 'notification_permission_granted'
  | 'notification_permission_denied'
  | 'zero_log_reminder_sent'
  | 'zero_log_reminder_opened'
  | 'progress_reminder_opened'
  | 'widget_opened'
  | 'widget_quick_action_used'
  | 'progress_viewed'
  | 'day_history_viewed'
  | 'protein_range_recalculated'
  | 'body_weight_changed'
  | 'paywall_viewed'
  | 'trial_started'
  | 'subscription_started'
  | 'subscription_cancelled'
  | 'purchases_restored'
  | 'apple_account_linked'
  | 'feedback_opened'
  | 'feedback_sent'
  | 'day_closed'
  | 'quick_add_opened'
  | 'quick_add_completed'
  | 'food_pinned'
  | 'food_unpinned'
  | 'portion_adjusted'
  | 'food_entry_undone'
  | 'ai_insight_displayed'
  | 'ai_insight_action_selected'
  | 'progress_metric_switched'
  | 'fits_both_selected';

export type AnalyticsProps = Record<string, string | number | boolean | null | undefined>;

/** Coarse bucket for dashboards. Raw `source` stays on the event for detail. */
export type LogEntryMethod = 'ai' | 'quick_add' | 'search' | 'manual';

/** Where a log or quick action originated (Lock Screen vs Home widget vs in-app surfaces). */
export type LogSurface =
  | 'lock_screen'
  | 'dynamic_island'
  | 'lock_screen_control'
  | 'home_widget'
  | 'app_today_recents'
  | 'app_log_sheet_recents'
  | 'app';

export function logEntryMethod(source: string): LogEntryMethod {
  if (source === 'ai_photo') return 'ai';
  if (source === 'quick_add') return 'quick_add';
  if (source === 'search') return 'search';
  return 'manual';
}

export function surfaceFromLaunchSource(src?: string | null): LogSurface {
  if (src === 'lock_screen') return 'lock_screen';
  if (src === 'dynamic_island') return 'dynamic_island';
  if (src === 'lock_screen_control') return 'lock_screen_control';
  if (src === 'home_widget' || src === 'widget') return 'home_widget';
  return 'app';
}

/** IANA zone at event time, e.g. America/Los_Angeles. */
export function deviceTimezone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

export interface AnalyticsTrackOptions {
  /** Override event timestamp (ISO-8601), e.g. when flushing deferred Lock Screen logs. */
  timestamp?: string;
}

export interface AnalyticsAdapter {
  track(event: AnalyticsEvent, props: AnalyticsProps, distinctId: string, opts?: AnalyticsTrackOptions): void;
  identify(distinctId: string, traits: AnalyticsProps): void;
}
