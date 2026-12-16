import { addDays, parseLocalDate, type LocalDate, type RangeForDate } from '@jota/domain';
import React, { useEffect, useMemo, useRef } from 'react';
import { FlatList, Pressable, StyleSheet, View } from 'react-native';
import { AppText, Icon } from '../../components';
import { colors, radii, spacing } from '../../theme';

const PILL_W = 84;
const PILL_GAP = spacing.sm;
const ITEM_SPAN = PILL_W + PILL_GAP;
const FUTURE_DAYS = 2;
const MIN_PAST_DAYS = 14;
const MAX_PAST_DAYS = 365;

interface DayItem {
  date: LocalDate;
  future: boolean;
}

function pillDateLabel(date: LocalDate, today: LocalDate): string {
  if (date === today) return 'Today';
  const parsed = parseLocalDate(date);
  const diffDays = Math.round((parseLocalDate(today).getTime() - parsed.getTime()) / 86_400_000);
  if (diffDays > 0 && diffDays <= 6) {
    return parsed.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' });
  }
  return parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function buildDateList(today: LocalDate, totals: Readonly<Record<LocalDate, number>>): { items: DayItem[]; todayIndex: number } {
  const minStart = addDays(today, -MIN_PAST_DAYS);
  const maxStart = addDays(today, -MAX_PAST_DAYS);
  let earliest = minStart;
  for (const date of Object.keys(totals)) {
    if (date < earliest && date >= maxStart) earliest = date;
  }

  const items: DayItem[] = [];
  let cursor = earliest;
  let todayIndex = 0;
  while (cursor <= today) {
    if (cursor === today) todayIndex = items.length;
    items.push({ date: cursor, future: false });
    cursor = addDays(cursor, 1);
  }
  for (let i = 1; i <= FUTURE_DAYS; i++) {
    items.push({ date: addDays(today, i), future: true });
  }
  return { items, todayIndex };
}

export function DayPillStrip({
  today,
  selectedDate,
  totals,
  rangeForDate,
  onSelect,
}: {
  today: LocalDate;
  selectedDate: LocalDate;
  totals: Readonly<Record<LocalDate, number>>;
  rangeForDate: RangeForDate;
  onSelect: (date: LocalDate) => void;
}) {
  const listRef = useRef<FlatList<DayItem>>(null);
  const { items, todayIndex } = useMemo(() => buildDateList(today, totals), [today, totals]);
  const selectedIndex = useMemo(() => {
    const idx = items.findIndex(item => item.date === selectedDate);
    return idx >= 0 ? idx : todayIndex;
  }, [items, selectedDate, todayIndex]);

  useEffect(() => {
    const timer = setTimeout(() => {
      listRef.current?.scrollToIndex({ index: selectedIndex, animated: true, viewPosition: 0.5 });
    }, 0);
    return () => clearTimeout(timer);
  }, [selectedIndex]);

  return (
    <FlatList
      ref={listRef}
      horizontal
      data={items}
      keyExtractor={item => item.date}
      showsHorizontalScrollIndicator={false}
      style={styles.list}
      contentContainerStyle={styles.content}
      initialScrollIndex={Math.max(0, todayIndex - 1)}
      getItemLayout={(_, index) => ({
        length: ITEM_SPAN,
        offset: spacing.xl + ITEM_SPAN * index,
        index,
      })}
      onScrollToIndexFailed={() => undefined}
      renderItem={({ item }) => {
        const active = item.date === selectedDate;
        const total = Math.round(totals[item.date] ?? 0);
        const reached = !item.future && total > 0 && total >= rangeForDate(item.date).min;
        return (
          <Pressable
            disabled={item.future}
            onPress={() => onSelect(item.date)}
            accessibilityRole="button"
            accessibilityState={{ selected: active, disabled: item.future }}
            accessibilityLabel={
              item.future
                ? `${pillDateLabel(item.date, today)}, upcoming`
                : `${pillDateLabel(item.date, today)}, ${total} grams${reached ? ', goal reached' : ''}`
            }
            style={({ pressed }) => [
              styles.pill,
              active && styles.pillActive,
              item.future && styles.pillFuture,
              pressed && !active && !item.future && styles.pillPressed,
            ]}
          >
            <AppText variant="caption" style={[styles.dayText, active && styles.dayTextActive]} numberOfLines={1}>
              {pillDateLabel(item.date, today)}
            </AppText>
            <View style={styles.gramsRow}>
              <AppText variant="bodyStrong" style={[styles.gramsText, active && styles.gramsTextActive]} numberOfLines={1}>
                {item.future ? '—' : `${total}g`}
              </AppText>
              {reached ? <Icon name="check" size={13} color={active ? colors.lime : colors.accent} strokeWidth={2.6} /> : null}
            </View>
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: { marginHorizontal: -spacing.xl, marginBottom: spacing.xs },
  content: { paddingHorizontal: spacing.xl, gap: PILL_GAP },
  pill: {
    width: PILL_W,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceRaised,
    borderWidth: 1,
    borderColor: colors.border,
    gap: 2,
  },
  pillActive: {
    backgroundColor: colors.hero,
    borderColor: colors.hero,
  },
  pillFuture: {
    opacity: 0.42,
  },
  pillPressed: {
    backgroundColor: colors.surface,
  },
  dayText: {
    color: colors.textTertiary,
    fontWeight: '700',
  },
  dayTextActive: {
    color: colors.textOnHeroMuted,
  },
  gramsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  gramsText: {
    color: colors.text,
  },
  gramsTextActive: {
    color: colors.textOnHero,
  },
});
