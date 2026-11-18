import type { Achievement } from '@jota/domain';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';
import { AppText, Icon } from '../../components';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { colors, radii, spacing } from '../../theme';

function Sparkline({ points }: { points: Array<number | null> }) {
  const values = points.filter((point): point is number => point !== null);
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(1, max - min);
  const width = 76;
  const height = 28;
  const last = Math.max(points.length - 1, 1);
  let d = '';
  let drawing = false;
  points.forEach((point, index) => {
    if (point === null) {
      drawing = false;
      return;
    }
    const x = (index / last) * width;
    const y = height - 3 - ((point - min) / span) * (height - 8);
    d += `${drawing ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)} `;
    drawing = true;
  });
  return (
    <Svg width={width} height={height} accessibilityElementsHidden>
      <Path d={d.trim()} stroke={colors.lime} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function Particles() {
  const spots = [
    { left: 18, top: 16 },
    { left: 46, top: 28 },
    { right: 36, top: 18 },
    { right: 18, top: 36 },
    { left: 72, top: 14 },
  ];
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {spots.map((spot, index) => (
        <Animated.View key={index} entering={FadeIn.delay(70 * index).duration(360)} style={[styles.particle, spot]} />
      ))}
    </View>
  );
}

export function AchievementHero({
  achievement,
  celebrate,
  particles,
}: {
  achievement: Achievement;
  celebrate?: boolean;
  particles?: boolean;
}) {
  const reduceMotion = useReduceMotion();
  const long = achievement.value.length > 16;
  const entering = reduceMotion ? undefined : celebrate ? ZoomIn.duration(320) : FadeIn.duration(280);

  return (
    <Animated.View
      entering={entering}
      style={styles.card}
      accessibilityRole="summary"
      accessibilityLabel={`${achievement.eyebrow}. ${achievement.value}${achievement.unit ?? ''}. ${achievement.supporting}`}
    >
      {particles && !reduceMotion ? <Particles /> : null}
      <View style={styles.top}>
        <AppText variant="eyebrow" tone="lime">
          {achievement.eyebrow}
        </AppText>
        {achievement.sparkline ? <Sparkline points={achievement.sparkline} /> : null}
      </View>
      <View style={styles.valueRow}>
        {celebrate ? (
          <View style={styles.mark}>
            <Icon name="check" size={18} color={colors.hero} strokeWidth={2.4} />
          </View>
        ) : null}
        <AppText variant={long ? 'h2' : 'headline'} tone="onHero" style={styles.value}>
          {achievement.value}
        </AppText>
        {achievement.unit ? (
          <AppText variant="h3" tone="lime" style={styles.unit}>
            {achievement.unit}
          </AppText>
        ) : null}
      </View>
      <AppText variant="body" tone="onHeroMuted">
        {achievement.supporting}
      </AppText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.hero,
    borderRadius: radii.xl,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
    gap: spacing.sm,
    overflow: 'hidden',
  },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  valueRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm, marginTop: spacing.xs },
  value: { flexShrink: 1 },
  unit: { marginBottom: 4 },
  mark: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.lime,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  particle: {
    position: 'absolute',
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.lime,
    opacity: 0.85,
  },
});
