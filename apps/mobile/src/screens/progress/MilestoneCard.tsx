import type { Milestone } from '@jota/domain';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, ProgressBar } from '../../components';
import { spacing } from '../../theme';

export function MilestoneCard({ milestone }: { milestone: Milestone }) {
  const progress = milestone.target > 0 ? milestone.current / milestone.target : 0;
  return (
    <View
      style={styles.wrap}
      accessibilityRole="summary"
      accessibilityLabel={`${milestone.scopeLabel}. ${milestone.title}. ${milestone.current} of ${milestone.target}. ${milestone.detail}`}
    >
      <AppText variant="eyebrow" tone="secondary">
        Your next milestone · {milestone.scopeLabel}
      </AppText>
      <AppText variant="h3">{milestone.title}</AppText>
      <ProgressBar progress={progress} />
      <View style={styles.row}>
        <AppText variant="captionStrong">
          {milestone.current} of {milestone.target}
        </AppText>
        <AppText variant="caption" tone="secondary" style={styles.detail}>
          {milestone.detail}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: spacing.xxxl, gap: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm },
  detail: { flex: 1 },
});
