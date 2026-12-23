import { scalePortion, type RecentFood } from '@jota/domain';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText, Button, ConfirmSheet } from '../../components';
import { colors, radii, spacing } from '../../theme';
import { formatServing } from '../../utils/format';

const MULTIPLIERS = [
  { value: 0.5, label: '½×' },
  { value: 1, label: '1×' },
  { value: 1.5, label: '1½×' },
  { value: 2, label: '2×' },
] as const;

export function PortionSheet({
  food,
  visible,
  showCalories,
  currentProtein,
  currentCalories,
  calorieGoal,
  proteinRangeMin,
  pinned,
  onClose,
  onAdd,
  onTogglePin,
  onCustom,
}: {
  food: RecentFood | null;
  visible: boolean;
  showCalories: boolean;
  currentProtein: number;
  currentCalories: number | null;
  calorieGoal: number | null;
  proteinRangeMin: number;
  pinned: boolean;
  onClose: () => void;
  onAdd: (multiplier: number) => void;
  onTogglePin: () => void;
  onCustom: () => void;
}) {
  const [multiplier, setMultiplier] = useState(1);
  const scaled = useMemo(
    () => (food ? scalePortion(food.protein_g, food.calories, multiplier) : null),
    [food, multiplier],
  );
  if (!food || !scaled) {
    return <ConfirmSheet visible={false} title="" onDismiss={onClose} actions={[]} />;
  }

  const nextProtein = Math.round(currentProtein + scaled.proteinG);
  const caloriePreview =
    showCalories && scaled.calories != null && currentCalories != null
      ? calorieGoal != null
        ? `${Math.max(0, Math.round(calorieGoal - (currentCalories + scaled.calories)))} kcal remaining`
        : `${Math.round(currentCalories + scaled.calories)} kcal`
      : null;
  const serving = formatServing(food.serving_quantity, food.serving_unit) || 'saved serving';

  return (
    <ConfirmSheet
      visible={visible}
      title={food.food_name}
      onDismiss={() => {
        setMultiplier(1);
        onClose();
      }}
      actions={[
        { label: `Add ${Math.round(scaled.proteinG)}g`, onPress: () => onAdd(multiplier) },
        { label: 'Custom portion', onPress: onCustom, variant: 'secondary' },
        { label: pinned ? 'Unpin' : 'Pin to Log again', onPress: onTogglePin, variant: 'ghost' },
      ]}
    >
      <AppText variant="caption" tone="secondary">
        {serving} · {Math.round(food.protein_g)}g
        {showCalories && food.calories != null ? ` · ${Math.round(food.calories)} kcal` : ''}
      </AppText>
      <View style={styles.row}>
        {MULTIPLIERS.map(item => (
          <Pressable
            key={item.label}
            accessibilityRole="button"
            accessibilityState={{ selected: multiplier === item.value }}
            onPress={() => setMultiplier(item.value)}
            style={[styles.chip, multiplier === item.value && styles.chipOn]}
          >
            <AppText variant="captionStrong" tone={multiplier === item.value ? 'onAccent' : 'primary'}>
              {item.label}
            </AppText>
          </Pressable>
        ))}
      </View>
      <AppText variant="bodyStrong">
        {Math.round(scaled.proteinG)}g protein
        {showCalories && scaled.calories != null ? ` · ${Math.round(scaled.calories)} kcal` : ''}
      </AppText>
      <AppText variant="caption" tone="secondary">
        After adding · {nextProtein}g protein
        {nextProtein >= proteinRangeMin ? ' · in your range' : ''}
        {caloriePreview ? ` · ${caloriePreview}` : ''}
      </AppText>
      <Button label="Close" variant="ghost" size="small" onPress={onClose} />
    </ConfirmSheet>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.sm, marginVertical: spacing.md },
  chip: {
    flex: 1,
    minHeight: 44,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
  },
  chipOn: { backgroundColor: colors.accent },
});
