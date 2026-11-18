import type { ProteinInsight } from '@jota/domain';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '../../components';
import { spacing } from '../../theme';

export function InsightCard({ insight }: { insight: ProteinInsight }) {
  return (
    <View style={styles.wrap} accessibilityRole="summary">
      <AppText variant="eyebrow" tone="secondary">
        Your weekly insight
      </AppText>
      <AppText variant="h3">{insight.title ?? insight.headline}</AppText>
      <AppText variant="body" tone="secondary">
        {insight.title ? insight.headline : insight.supporting}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: spacing.xxxl, gap: spacing.xs, marginBottom: spacing.lg },
});
