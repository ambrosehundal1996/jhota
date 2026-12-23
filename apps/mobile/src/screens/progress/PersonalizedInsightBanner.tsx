import type { InsightAction, InsightPayload } from '@jota/domain';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '../../components';
import { colors, radii, spacing } from '../../theme';

const CATEGORY_LABEL: Record<string, string> = {
  improvement: 'Progress',
  consistency: 'Consistency',
  logging: 'Logging',
  goal: 'Protein goal',
  calories: 'Calories',
  combined: 'Protein and calories',
  foods: 'Foods',
  timing: 'Timing',
  weekend: 'Weekends',
  recovery: 'Comeback',
  milestone: 'Milestone',
};

const ACTION_LABEL: Record<InsightAction, string> = {
  view_trends: 'See trends',
  view_foods: 'See foods',
  view_day: 'View today',
  log_recent_food: 'Log a recent food',
};

export function PersonalizedInsightBanner({
  insight,
  onboarding,
  onAction,
}: {
  insight: InsightPayload | null;
  onboarding: boolean;
  onAction?: (action: InsightAction) => void;
}) {
  const insufficient = !insight || insight.status === 'insufficient_data' || onboarding;
  const category = insight?.category ? CATEGORY_LABEL[insight.category] ?? 'Insight' : 'Getting started';
  const headline = insufficient ? 'Your habits will show up here' : insight.headline;
  const message = insufficient
    ? 'Log a few days and Jota will point out patterns in how you eat and hit your protein range.'
    : insight.message;
  const action = !insufficient && insight.actionType ? insight.actionType : null;

  return (
    <View
      style={styles.card}
      accessibilityRole="summary"
      accessibilityLabel={`${category}. ${headline}. ${message}`}
      testID="overview-insight"
    >
      <AppText variant="eyebrow" tone="lime">
        {category}
      </AppText>
      <AppText variant="h2" tone="onHero">
        {headline}
      </AppText>
      <AppText variant="body" tone="onHeroMuted">
        {message}
      </AppText>
      {action && onAction ? (
        <Pressable
          accessibilityRole="button"
          onPress={() => onAction(action)}
          style={styles.action}
          testID="overview-insight-action"
        >
          <AppText variant="captionStrong" tone="lime">
            {ACTION_LABEL[action]}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.hero,
    borderRadius: radii.xl,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    gap: spacing.sm,
  },
  action: { alignSelf: 'flex-start', paddingVertical: spacing.xs },
});
