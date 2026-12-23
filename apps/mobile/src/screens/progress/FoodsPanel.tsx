import {
  displayFoodName,
  foodContributions,
  mealDistribution,
  periodWindow,
  weekdayHabit,
  type FoodLog,
  type JourneyPeriod,
  type LocalDate,
  type RecentFood,
} from '@jota/domain';
import { useNavigation } from '@react-navigation/native';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppText, Button, ConfirmSheet, SegmentedControl } from '../../components';
import { recentToLoggable } from '../../features/logging/actions';
import { openLog } from '../../navigation/openLog';
import { colors, radii, spacing } from '../../theme';

const PERIODS = [
  { value: '7', label: '7D' },
  { value: '30', label: '30D' },
  { value: 'all', label: 'All' },
] as const;

const SORTS = [
  { value: 'protein', label: 'Protein' },
  { value: 'frequent', label: 'Frequent' },
  { value: 'serving', label: 'Per serving' },
  { value: 'density', label: 'Per 100 kcal' },
] as const;

type FoodSort = 'frequent' | 'protein' | 'serving' | 'density';

const MEAL_COLOR: Record<string, string> = {
  breakfast: colors.hero,
  lunch: colors.accent,
  dinner: colors.accentTintStrong,
  snack: colors.neutralBar,
};

interface Props {
  today: LocalDate;
  totals: Readonly<Record<LocalDate, number>>;
  logs: readonly FoodLog[];
  recents: RecentFood[];
  showCalories: boolean;
}

function periodOf(value: string): JourneyPeriod {
  if (value === '7') return 7;
  if (value === 'all') return 'all';
  return 30;
}

function periodLabel(period: JourneyPeriod): string {
  if (period === 7) return 'the last 7 days';
  if (period === 'all') return 'all the days you’ve logged';
  return 'the last 30 days';
}

function foodPeriod(period: JourneyPeriod) {
  if (period === 7) return 'last_7' as const;
  if (period === 'all') return 'all_time' as const;
  return 'last_30' as const;
}

export function FoodsPanel({ today, totals, logs, recents, showCalories }: Props) {
  const navigation = useNavigation();
  const [period, setPeriod] = useState<JourneyPeriod>(30);
  const [sort, setSort] = useState<FoodSort>('protein');
  const [all, setAll] = useState(false);
  const [selected, setSelected] = useState<ReturnType<typeof foodContributions>[number] | null>(null);
  const firstLogged = Object.keys(totals).sort()[0] ?? null;
  const window = periodWindow(foodPeriod(period), today, firstLogged);
  const rows = useMemo(
    () => foodContributions(logs, { ...window, end: today }, showCalories ? sort : sort === 'density' ? 'protein' : sort),
    [logs, window, today, sort, showCalories],
  );
  const hero = useMemo(() => foodContributions(logs, { ...window, end: today }, 'protein')[0] ?? null, [logs, window, today]);
  const distribution = useMemo(() => mealDistribution(logs, window.start, today), [logs, window.start, today]);
  const habit = useMemo(
    () => (period === 7 && !distribution?.sentence ? weekdayHabit(totals, today) : null),
    [distribution?.sentence, period, totals, today],
  );
  const preview = rows.filter(row => row.key !== hero?.key).slice(0, 4);
  const recent = selected
    ? recents.find(item => item.key === selected.key || displayFoodName(item.food_name).toLowerCase() === selected.name.toLowerCase()) ?? null
    : null;
  const visibleMeals = distribution?.slices.filter(slice => slice.grams > 0) ?? [];

  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      <SegmentedControl
        options={PERIODS}
        value={period === 'all' ? 'all' : String(period)}
        onChange={next => setPeriod(periodOf(next))}
        accessibilityLabel="Foods period"
      />

      {!hero ? (
        <AppText variant="body" tone="secondary" style={styles.empty}>
          Foods that contribute the most protein will show up here as you log.
        </AppText>
      ) : (
        <View style={styles.hero} accessibilityRole="summary">
          <AppText variant="eyebrow" tone="lime">
            Your #1 protein source
          </AppText>
          <AppText variant="headline" tone="onHero">
            {hero.name}
          </AppText>
          <AppText variant="h2" tone="lime">
            {hero.totalG}g
          </AppText>
          <AppText variant="body" tone="onHeroMuted">
            Protein contributed in {periodLabel(period)}.
          </AppText>
        </View>
      )}

      {rows.length > 1 ? (
        <View style={styles.section}>
          <SegmentedControl
            options={showCalories ? SORTS : SORTS.filter(item => item.value !== 'density')}
            value={sort}
            onChange={setSort}
            accessibilityLabel="Food ranking"
          />
          {preview.map(row => (
            <FoodLine
              key={row.key}
              row={row}
              rank={rows.findIndex(item => item.key === row.key) + 1}
              sort={sort}
              showCalories={showCalories}
              onPress={() => setSelected(row)}
            />
          ))}
          {rows.length > preview.length + (hero ? 1 : 0) ? (
            <Button label="View all" size="small" variant="secondary" onPress={() => setAll(true)} style={styles.viewAll} />
          ) : null}
        </View>
      ) : null}

      {distribution && visibleMeals.length ? (
        <View style={styles.section}>
          <AppText variant="eyebrow" tone="secondary">
            Your protein habits
          </AppText>
          {distribution.leader && distribution.sentence ? (
            <AppText variant="h3">
              {distribution.leader.label} · {Math.round(distribution.leader.share * 100)}%
            </AppText>
          ) : null}
          {distribution.sentence ? (
            <AppText variant="body" tone="secondary">
              {distribution.sentence}
            </AppText>
          ) : null}
          <View style={styles.bar} accessibilityLabel={visibleMeals.map(slice => `${slice.label} ${Math.round(slice.share * 100)} percent`).join(', ')}>
            {visibleMeals.map(slice => (
              <View key={slice.meal} style={{ flex: Math.max(slice.grams, 1), backgroundColor: MEAL_COLOR[slice.meal] }} />
            ))}
          </View>
          <View style={styles.legend}>
            {visibleMeals.map(slice => (
              <AppText key={slice.meal} variant="caption" tone="secondary">
                {slice.label} {Math.round(slice.share * 100)}%
              </AppText>
            ))}
          </View>
        </View>
      ) : null}

      {habit ? (
        <AppText variant="body" tone="secondary" style={styles.habit}>
          {habit}
        </AppText>
      ) : null}

      <ConfirmSheet
        visible={all}
        title="Foods"
        onDismiss={() => setAll(false)}
        actions={[{ label: 'Close', onPress: () => setAll(false), variant: 'secondary' }]}
      >
        <ScrollView style={styles.sheet} showsVerticalScrollIndicator={false}>
          {rows.map((row, index) => (
            <FoodLine
              key={row.key}
              row={row}
              rank={index + 1}
              sort={sort}
              showCalories={showCalories}
              onPress={() => {
                setAll(false);
                setSelected(row);
              }}
            />
          ))}
        </ScrollView>
      </ConfirmSheet>

      <ConfirmSheet
        visible={!!selected}
        title={selected?.name ?? 'Food'}
        onDismiss={() => setSelected(null)}
        actions={
          recent
            ? [
                {
                  label: 'Log again',
                  onPress: () => {
                    const food = recent;
                    setSelected(null);
                    openLog(navigation, 'FoodDetail', { mode: 'add', food: recentToLoggable(food), source: 'recent' });
                  },
                },
                { label: 'Close', onPress: () => setSelected(null), variant: 'secondary' },
              ]
            : [{ label: 'Close', onPress: () => setSelected(null), variant: 'secondary' }]
        }
      >
        {selected ? (
          <View style={styles.detail}>
            <AppText variant="body" tone="secondary">
              {selected.totalG}g contributed · {selected.times} time{selected.times === 1 ? '' : 's'} logged · {selected.averageG}g per serving
              {showCalories && selected.averageKcal != null ? ` · ${selected.averageKcal} kcal` : ''}
              {showCalories && selected.proteinPer100Kcal != null ? ` · ${selected.proteinPer100Kcal}g per 100 kcal` : ''}
            </AppText>
          </View>
        ) : null}
      </ConfirmSheet>
    </ScrollView>
  );
}

function FoodLine({
  row,
  rank,
  sort,
  showCalories,
  onPress,
}: {
  row: ReturnType<typeof foodContributions>[number];
  rank: number;
  sort: FoodSort;
  showCalories: boolean;
  onPress: () => void;
}) {
  const primary =
    sort === 'frequent'
      ? `${row.times} time${row.times === 1 ? '' : 's'}`
      : sort === 'serving'
        ? `${row.averageG}g`
        : sort === 'density'
          ? row.proteinPer100Kcal != null
            ? `${row.proteinPer100Kcal}g`
            : '—'
          : `${row.totalG}g`;
  const secondary = [
    `${row.averageG}g`,
    showCalories && row.averageKcal != null ? `${row.averageKcal} kcal` : null,
    `${row.times} time${row.times === 1 ? '' : 's'}`,
    `${Math.round(row.share * 100)}% of protein`,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${rank}. ${row.name}, ${primary}, ${secondary}`}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
    >
      <AppText variant="caption" tone="tertiary" style={styles.rank}>
        {rank}
      </AppText>
      <View style={styles.rowCopy}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {row.name}
        </AppText>
        <AppText variant="caption" tone="tertiary">
          {secondary}
        </AppText>
      </View>
      <AppText variant="bodyStrong">{primary}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.xl, paddingTop: spacing.lg, paddingBottom: spacing.huge, gap: spacing.lg },
  empty: { marginTop: spacing.md },
  hero: {
    backgroundColor: colors.hero,
    borderRadius: radii.xl,
    padding: spacing.xl,
    gap: spacing.xs,
  },
  section: { gap: spacing.sm },
  viewAll: { alignSelf: 'flex-start', marginTop: spacing.xs },
  bar: { flexDirection: 'row', height: 14, borderRadius: 7, overflow: 'hidden', marginTop: spacing.sm },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md },
  habit: { marginTop: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  rank: { width: 16 },
  rowCopy: { flex: 1, gap: 1 },
  sheet: { maxHeight: 360 },
  detail: { gap: spacing.xs, marginTop: spacing.sm },
});
