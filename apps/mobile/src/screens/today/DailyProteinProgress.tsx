import { goalStatusHeadline, rangeBarLayout, type GoalStatus, type ProteinRange } from '@jota/domain';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { AppText, CountUpText, Icon, LogDeltaChip, ProgressRing } from '../../components';
import { useReduceMotion } from '../../hooks/useReduceMotion';
import { colors, spacing } from '../../theme';

const TRACK_H = 12;
const MARKER = 18;
const TICK_W = 2;

export interface DailyProteinProgressProps {
  total: number;
  range: ProteinRange;
  status: GoalStatus;
  source?: 'logged' | 'override';
  showCalories?: boolean;
  calories?: number | null;
  calorieGoal?: number | null;
  onPressCalorieGoal?: () => void;
  caloriesLine?: string | null;
  caloriesCaption?: string | null;
  adaptiveCaption?: string | null;
  dateLabel?: string | null;
}

export interface TwinRingMetrics {
  compact: boolean;
  heroPadH: number;
  colGap: number;
  colPadH: number;
  proteinRingSize: number;
  calorieRingSize: number;
  proteinStroke: number;
  calorieStroke: number;
}

export interface CalorieRingModel {
  eaten: number;
  goal: number | null;
  over: boolean;
  progress: number;
  ringColor: string;
  valueText: string;
  valueColor: string;
  unitText: string;
  subText: string;
  footerText: string;
  accessibilityLabel: string;
}

function formatWhole(value: number): string {
  return Math.round(value).toLocaleString('en-US');
}

/**
 * Responsive ring geometry for Option B (Side-by-Side Twin Rings).
 * Keeps Protein visually primary (~148–160pt on standard widths) and Calories
 * slightly smaller (~126–138pt), scaling smoothly down to compact widths (375pt SE).
 */
export function computeTwinRingMetrics(screenWidth: number): TwinRingMetrics {
  const compact = screenWidth < 385;
  const heroPadH = compact ? 12 : 14;
  const colGap = compact ? 8 : 10;
  const colPadH = compact ? 6 : 7;
  const cardInnerW = Math.max(240, screenWidth - spacing.xl * 2 - heroPadH * 2);
  const colSpan = cardInnerW - colGap;
  const leftInner = colSpan * (1.14 / 2.12) - colPadH * 2;
  const rightInner = colSpan * (0.98 / 2.12) - colPadH * 2;
  const proteinRingSize = Math.round(Math.max(112, Math.min(160, leftInner - (compact ? 8 : 6))));
  const calorieRingSize = Math.round(Math.max(96, Math.min(138, rightInner - (compact ? 8 : 4))));
  return {
    compact,
    heroPadH,
    colGap,
    colPadH,
    proteinRingSize,
    calorieRingSize,
    proteinStroke: compact ? 10 : 11,
    calorieStroke: compact ? 8.5 : 9.5,
  };
}

/** Derives all display text, progress, and calm color tokens for the secondary calorie ring. */
export function buildCalorieRingModel(
  calories: number | null | undefined,
  calorieGoal: number | null | undefined,
  options?: { dateLabel?: string | null; hasTapAction?: boolean },
): CalorieRingModel {
  const eaten = calories != null && Number.isFinite(calories) ? Math.max(0, Math.round(calories)) : 0;
  const goal = calorieGoal != null && Number.isFinite(calorieGoal) && calorieGoal > 0 ? Math.round(calorieGoal) : null;

  if (goal != null) {
    const over = eaten > goal;
    const overAmount = over ? eaten - goal : 0;
    const remaining = over ? 0 : goal - eaten;
    const pct = Math.round((eaten / goal) * 100);
    const progress = Math.min(1, Math.max(0, eaten / goal));
    const ringColor = over ? colors.calorieOverHero : colors.calorieHero;
    return {
      eaten,
      goal,
      over,
      progress,
      ringColor,
      valueText: over ? `+${formatWhole(overAmount)}` : formatWhole(remaining),
      valueColor: over ? colors.calorieOverHero : colors.textOnHero,
      unitText: over ? 'cal over' : 'cal left',
      subText: `${formatWhole(eaten)} of ${formatWhole(goal)} cal`,
      footerText: over ? `+${formatWhole(overAmount)} cal over` : remaining === 0 ? 'On calorie goal' : `${pct}% of cal goal`,
      accessibilityLabel: over
        ? `Calories: ${formatWhole(eaten)} of ${formatWhole(goal)} calories, ${formatWhole(overAmount)} calories over goal.`
        : `Calories: ${formatWhole(eaten)} of ${formatWhole(goal)} calories, ${formatWhole(remaining)} calories left.`,
    };
  }

  return {
    eaten,
    goal: null,
    over: false,
    progress: eaten > 0 ? Math.min(0.75, Math.max(0.15, eaten / 2500)) : 0,
    ringColor: colors.calorieHero,
    valueText: formatWhole(eaten),
    valueColor: colors.textOnHero,
    unitText: options?.dateLabel ? 'cal logged' : 'eaten today',
    subText: options?.hasTapAction ? 'Set daily goal' : 'No goal set',
    footerText: 'No calorie goal',
    accessibilityLabel: `Calories: ${formatWhole(eaten)} calories ${
      options?.dateLabel ? `logged on ${options.dateLabel}` : 'eaten today'
    }. No calorie goal set.`,
  };
}

export function DailyProteinProgress(props: DailyProteinProgressProps) {
  if (props.showCalories) {
    return <TwinRingsProgress {...props} />;
  }
  return <ProteinOnlyProgress {...props} />;
}

function TwinRingsProgress({
  total,
  range,
  status,
  source,
  calories,
  calorieGoal,
  onPressCalorieGoal,
  caloriesCaption,
  adaptiveCaption,
  dateLabel,
}: DailyProteinProgressProps) {
  const { width } = useWindowDimensions();
  const metrics = useMemo(() => computeTwinRingMetrics(width), [width]);
  const headline = goalStatusHeadline(status);
  const cal = useMemo(
    () => buildCalorieRingModel(calories, calorieGoal, { dateLabel, hasTapAction: !!onPressCalorieGoal }),
    [calories, calorieGoal, dateLabel, onPressCalorieGoal],
  );

  const minG = Math.round(range.min);
  const maxG = Math.round(range.max);
  const proteinA11y = `${Math.round(total)} grams of protein ${
    dateLabel ? `on ${dateLabel}` : 'consumed today'
  }. Daily range ${minG} to ${maxG} grams. ${headline}${adaptiveCaption ? ` ${adaptiveCaption}.` : ''}`;

  const calorieCardStyle = [
    styles.twinCard,
    { paddingHorizontal: metrics.colPadH },
    styles.calorieCard,
    cal.over && styles.calorieCardOver,
  ];

  const calorieCardContent = (
    <>
      <View style={[styles.ringSlot, { minHeight: metrics.proteinRingSize }]}>
        <ProgressRing
          progress={cal.progress}
          size={metrics.calorieRingSize}
          strokeWidth={metrics.calorieStroke}
          color={cal.ringColor}
          trackColor={colors.heroTrack}
          testID="calorie-progress-ring"
        >
          <View style={[styles.ringCenter, { paddingHorizontal: metrics.calorieStroke + 5 }]}>
            <AppText
              testID="today-calories"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.65}
              style={[styles.ringNumSm, metrics.compact && styles.ringNumSmCompact, { color: cal.valueColor }]}
            >
              {cal.valueText}
            </AppText>
            <AppText
              testID="today-calories-unit"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={[styles.ringCaption, cal.over && styles.ringCaptionOver]}
            >
              {cal.unitText}
            </AppText>
          </View>
        </ProgressRing>
      </View>
      <View style={styles.twinMeta}>
        <View style={styles.twinTitleRow}>
          <View style={[styles.dot, { backgroundColor: cal.ringColor }]} />
          <AppText tone="onHero" numberOfLines={1} style={styles.colTitle}>
            CALORIES
          </AppText>
        </View>
        <AppText
          testID="today-calories-sub"
          tone="onHeroMuted"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.75}
          style={styles.colSub}
        >
          {cal.subText}
        </AppText>
      </View>
    </>
  );

  return (
    <View style={[styles.twinWrap, { paddingHorizontal: metrics.heroPadH }]} testID="today-twin-rings">
      <LogDeltaChip />

      <View style={styles.eyebrowRow}>
        <AppText variant="eyebrow" tone="onHeroMuted" numberOfLines={1} style={styles.eyebrowLeft}>
          {dateLabel ? `Targets · ${dateLabel}` : 'Daily targets'}
        </AppText>
        <View style={styles.eyebrowBadge}>
          {status.reached ? <Icon name="check" size={12} color={colors.lime} strokeWidth={2.6} /> : null}
          <AppText variant="eyebrow" tone="lime" numberOfLines={1} style={styles.eyebrowRight}>
            {status.reached ? 'Protein goal hit' : `${status.percentOfGoal}% protein`}
          </AppText>
        </View>
      </View>

      <View style={[styles.twinsRow, { gap: metrics.colGap }]}>
        <View
          style={[styles.twinCard, styles.proteinCard, { paddingHorizontal: metrics.colPadH }]}
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={proteinA11y}
          accessibilityValue={{ min: 0, max: minG, now: Math.round(total) }}
          testID="protein-twin-card"
        >
          <View style={[styles.ringSlot, { minHeight: metrics.proteinRingSize }]}>
            <ProgressRing
              progress={status.progress}
              size={metrics.proteinRingSize}
              strokeWidth={metrics.proteinStroke}
              color={colors.lime}
              trackColor={colors.heroTrack}
              pulseKey={status.reached ? 'protein-hit' : null}
              testID="protein-progress-ring"
            >
              <View style={[styles.ringCenter, { paddingHorizontal: metrics.proteinStroke + 6 }]}>
                <View style={styles.ringTotalRow}>
                  <CountUpText
                    value={total}
                    testID="today-total"
                    tone="onHero"
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                    style={[styles.ringNumLg, metrics.compact && styles.ringNumLgCompact]}
                  />
                  <AppText tone="onHeroMuted" style={[styles.ringUnitLg, metrics.compact && styles.ringUnitLgCompact]}>
                    g
                  </AppText>
                </View>
                <AppText tone="onHeroMuted" numberOfLines={1} style={styles.ringCaption}>
                  {source === 'override' ? 'total set' : 'consumed'}
                </AppText>
              </View>
            </ProgressRing>
          </View>
          <View style={styles.twinMeta}>
            <View style={styles.twinTitleRow}>
              <View style={[styles.dot, { backgroundColor: colors.lime }]} />
              <AppText tone="onHero" numberOfLines={1} style={styles.colTitle}>
                PROTEIN
              </AppText>
            </View>
            <AppText
              tone="onHeroMuted"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.78}
              style={styles.colSub}
            >
              {minG}–{maxG}g range
            </AppText>
          </View>
        </View>

        {onPressCalorieGoal ? (
          <Pressable
            onPress={onPressCalorieGoal}
            accessible
            accessibilityRole="button"
            accessibilityLabel={cal.accessibilityLabel}
            accessibilityHint="Opens daily calorie goal settings"
            testID="calorie-twin-card"
            style={({ pressed }) => [...calorieCardStyle, pressed && styles.twinCardPressed]}
          >
            {calorieCardContent}
          </Pressable>
        ) : (
          <View
            accessible
            accessibilityRole="progressbar"
            accessibilityLabel={cal.accessibilityLabel}
            accessibilityValue={cal.goal != null ? { min: 0, max: cal.goal, now: cal.eaten } : undefined}
            testID="calorie-twin-card"
            style={calorieCardStyle}
          >
            {calorieCardContent}
          </View>
        )}
      </View>

      {adaptiveCaption ? (
        <AppText variant="caption" tone="lime" testID="today-adaptive" style={styles.adaptiveLine}>
          {adaptiveCaption}
        </AppText>
      ) : null}

      <View style={styles.twinFooter}>
        <View style={styles.footerStatusWrap} accessibilityLiveRegion="polite">
          {status.reached ? <Icon name="check" size={14} color={colors.lime} strokeWidth={2.5} /> : null}
          <AppText
            variant="captionStrong"
            tone={status.reached ? 'lime' : 'onHero'}
            style={styles.footerStatusText}
            testID="today-status"
          >
            {headline}
          </AppText>
        </View>
        <AppText
          variant="caption"
          testID="today-calories-footer"
          style={[styles.footerCalText, cal.over && styles.footerCalOver]}
        >
          {cal.footerText}
        </AppText>
      </View>

      {caloriesCaption ? (
        <AppText variant="caption" tone="onHeroMuted" testID="today-calories-caption" style={styles.partialCaption}>
          {caloriesCaption}
        </AppText>
      ) : null}
    </View>
  );
}

function ProteinOnlyProgress({
  total,
  range,
  status,
  source,
  caloriesLine,
  caloriesCaption,
  adaptiveCaption,
  dateLabel,
}: DailyProteinProgressProps) {
  const reduceMotion = useReduceMotion();
  const layout = useMemo(() => rangeBarLayout(total, range), [total, range]);
  const headline = goalStatusHeadline(status);
  const [trackW, setTrackW] = useState(0);
  const progress = useSharedValue(layout.current);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = layout.current;
      return;
    }
    progress.value = withTiming(layout.current, { duration: 520, easing: Easing.out(Easing.cubic) });
  }, [layout, reduceMotion, progress]);

  const fillStyle = useAnimatedStyle(() => ({ width: trackW * progress.value }));
  const markerStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: trackW * progress.value - MARKER / 2 }],
  }));

  const minLeft = layout.minStart * trackW;
  const maxLeft = layout.maxEnd * trackW;
  const zoneW = Math.max(4, maxLeft - minLeft);
  const fillColor = colors.lime;
  const calorieHint = caloriesLine ? ` ${caloriesLine}${caloriesCaption ? `. ${caloriesCaption}` : ''}.` : '';
  const label = `${Math.round(total)} grams consumed today. Daily range ${Math.round(range.min)} to ${Math.round(range.max)} grams. ${headline}.${calorieHint}`;

  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: Math.round(layout.scaleMax), now: Math.round(total) }}
    >
      <View style={styles.numberBlock}>
        <LogDeltaChip />
        <View style={styles.totalRow}>
          <CountUpText variant="display" value={total} testID="today-total" tone="onHero" />
          <AppText variant="h2" tone="onHeroMuted">
            g
          </AppText>
        </View>
        <AppText variant="caption" tone="onHeroMuted">
          {dateLabel
            ? source === 'override'
              ? `Total set · ${dateLabel}`
              : `Protein logged · ${dateLabel}`
            : source === 'override'
              ? 'Total set today'
              : 'Protein consumed today'}
        </AppText>
        {caloriesLine ? (
          <AppText variant="body" tone="onHeroMuted" testID="today-calories">
            {caloriesLine}
          </AppText>
        ) : null}
        {caloriesCaption ? (
          <AppText variant="caption" tone="onHeroMuted">
            {caloriesCaption}
          </AppText>
        ) : null}
        <AppText variant="body" tone="onHeroMuted" style={styles.goal}>
          Your daily range: {Math.round(range.min)}–{Math.round(range.max)}g
        </AppText>
        {adaptiveCaption ? (
          <AppText variant="caption" tone="lime" testID="today-adaptive">
            {adaptiveCaption}
          </AppText>
        ) : null}
      </View>

      <View style={styles.barBlock}>
        <View style={styles.trackHit} onLayout={e => setTrackW(e.nativeEvent.layout.width)} collapsable={false}>
          <View style={styles.track} />
          {trackW > 0 ? (
            <View
              pointerEvents="none"
              style={[
                styles.zone,
                {
                  left: minLeft,
                  width: zoneW,
                },
              ]}
            />
          ) : null}
          {trackW > 0 ? <Animated.View pointerEvents="none" style={[styles.fill, { backgroundColor: fillColor }, fillStyle]} /> : null}
          {trackW > 0 ? (
            <>
              <View pointerEvents="none" style={[styles.tick, { left: minLeft - TICK_W / 2 }]} />
              <View pointerEvents="none" style={[styles.tick, { left: maxLeft - TICK_W / 2 }]} />
              <Animated.View pointerEvents="none" style={[styles.marker, status.reached && styles.markerReached, markerStyle]} />
            </>
          ) : null}
        </View>
        {trackW > 0 ? (
          <View style={styles.labels}>
            <AppText variant="caption" tone="onHeroMuted" style={[styles.bound, { left: clampLabel(minLeft, trackW) }]}>
              {Math.round(range.min)}g
            </AppText>
            <AppText variant="caption" tone="onHeroMuted" style={[styles.bound, { left: clampLabel(maxLeft, trackW) }]}>
              {Math.round(range.max)}g
            </AppText>
          </View>
        ) : null}
      </View>

      {status.reached ? (
        <View style={styles.statusRow} accessibilityLiveRegion="polite">
          <Icon name="check" size={18} color={colors.lime} strokeWidth={2.4} />
          <AppText variant="h3" tone="lime" style={styles.statusText} testID="today-status">
            {headline}
          </AppText>
        </View>
      ) : (
        <AppText variant="h3" tone="onHero" style={styles.status} testID="today-status">
          {headline}
        </AppText>
      )}
    </View>
  );
}

const LABEL_W = 52;

function clampLabel(center: number, trackW: number): number {
  return Math.max(0, Math.min(trackW - LABEL_W, center - LABEL_W / 2));
}

const styles = StyleSheet.create({
  /* Protein-only hero */
  wrap: {
    gap: spacing.md,
    marginTop: spacing.lg,
    backgroundColor: colors.hero,
    borderRadius: 24,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xl,
  },
  numberBlock: { gap: spacing.xs, paddingTop: spacing.xl },
  totalRow: { flexDirection: 'row', alignItems: 'baseline' },
  goal: { marginTop: spacing.xs },
  barBlock: { marginTop: spacing.sm, gap: spacing.sm, paddingHorizontal: MARKER / 2 },
  trackHit: { height: MARKER, justifyContent: 'center' },
  track: {
    height: TRACK_H,
    borderRadius: TRACK_H,
    backgroundColor: colors.white,
  },
  zone: {
    position: 'absolute',
    height: TRACK_H,
    borderRadius: 4,
    backgroundColor: colors.lime,
    opacity: 0.28,
  },
  fill: {
    position: 'absolute',
    height: TRACK_H,
    borderRadius: TRACK_H,
    left: 0,
  },
  tick: {
    position: 'absolute',
    width: TICK_W,
    height: 18,
    borderRadius: 1,
    backgroundColor: colors.lime,
    top: (MARKER - 18) / 2,
  },
  marker: {
    position: 'absolute',
    top: 0,
    width: MARKER,
    height: MARKER,
    borderRadius: MARKER / 2,
    backgroundColor: colors.lime,
    borderWidth: 2,
    borderColor: colors.white,
  },
  markerReached: { borderColor: colors.white },
  labels: { height: 18 },
  bound: { position: 'absolute', width: LABEL_W, textAlign: 'center' },
  status: { marginTop: spacing.xs },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  statusText: { flexShrink: 1 },

  /* Twin-rings hero (Option B) */
  twinWrap: {
    gap: spacing.md,
    marginTop: spacing.lg,
    backgroundColor: colors.hero,
    borderRadius: 24,
    paddingTop: spacing.lg,
    paddingBottom: spacing.lg,
  },
  eyebrowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingHorizontal: 2,
  },
  eyebrowLeft: { flexShrink: 1 },
  eyebrowBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  eyebrowRight: {
    fontVariant: ['tabular-nums'],
  },
  twinsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  twinCard: {
    borderRadius: 18,
    paddingTop: spacing.md,
    paddingBottom: spacing.md,
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.heroSurface,
    borderWidth: 1,
  },
  proteinCard: {
    flex: 1.14,
    borderColor: 'rgba(183, 236, 146, 0.22)',
  },
  calorieCard: {
    flex: 0.98,
    borderColor: 'rgba(255, 255, 255, 0.08)',
  },
  calorieCardOver: {
    borderColor: 'rgba(236, 160, 121, 0.3)',
  },
  twinCardPressed: {
    opacity: 0.86,
  },
  ringSlot: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  ringCenter: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
  },
  ringTotalRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'center',
  },
  ringNumLg: {
    fontSize: 30,
    lineHeight: 34,
    fontWeight: '700',
    letterSpacing: -0.9,
    fontVariant: ['tabular-nums'],
  },
  ringNumLgCompact: {
    fontSize: 26,
    lineHeight: 30,
    letterSpacing: -0.7,
  },
  ringUnitLg: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
    marginLeft: 1,
  },
  ringUnitLgCompact: {
    fontSize: 13,
    lineHeight: 18,
  },
  ringNumSm: {
    fontSize: 23,
    lineHeight: 27,
    fontWeight: '700',
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  ringNumSmCompact: {
    fontSize: 20,
    lineHeight: 24,
    letterSpacing: -0.5,
  },
  ringCaption: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '600',
    color: colors.textOnHeroMuted,
    marginTop: 2,
  },
  ringCaptionOver: {
    color: colors.calorieOverHero,
  },
  twinMeta: {
    marginTop: spacing.sm,
    alignItems: 'center',
    gap: 2,
    width: '100%',
  },
  twinTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  colTitle: {
    fontSize: 11,
    lineHeight: 14,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  colSub: {
    fontSize: 11.5,
    lineHeight: 15,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
    opacity: 0.9,
  },
  adaptiveLine: {
    paddingHorizontal: 2,
  },
  twinFooter: {
    paddingTop: spacing.sm + 2,
    paddingHorizontal: 2,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.09)',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: spacing.xs,
  },
  footerStatusWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 1,
  },
  footerStatusText: {
    flexShrink: 1,
  },
  footerCalText: {
    color: colors.textOnHeroMuted,
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  footerCalOver: {
    color: colors.calorieOverHero,
  },
  partialCaption: {
    paddingHorizontal: 2,
    marginTop: -spacing.xs,
    opacity: 0.85,
  },
});
