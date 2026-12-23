import type { LocalDate } from '@jota/domain';
import { useMemo } from 'react';
import { useAppStore } from '../state/appStore';
import {
  selectCalorieTargetForDate,
  selectCustomFoods,
  selectDay,
  selectFavorites,
  selectRange,
  selectRangeForDate,
  selectRecents,
  selectTotalsByDate,
} from '../state/selectors';

export function useDay(date: LocalDate) {
  const logs = useAppStore(s => s.logs);
  const overrides = useAppStore(s => s.overrides);
  const profile = useAppStore(s => s.profile);
  const flags = useAppStore(s => s.flags);
  return useMemo(() => selectDay({ logs, overrides, profile, flags }, date), [logs, overrides, profile, flags, date]);
}

export function useRange() {
  const profile = useAppStore(s => s.profile);
  return useMemo(() => selectRange({ profile }), [profile]);
}

export function useRangeForDate() {
  const logs = useAppStore(s => s.logs);
  const overrides = useAppStore(s => s.overrides);
  const profile = useAppStore(s => s.profile);
  const flags = useAppStore(s => s.flags);
  return useMemo(() => selectRangeForDate({ logs, overrides, profile, flags }), [logs, overrides, profile, flags]);
}

export function useCalorieTargetForDate() {
  const profile = useAppStore(s => s.profile);
  const flags = useAppStore(s => s.flags);
  return useMemo(() => selectCalorieTargetForDate({ profile, flags }), [profile, flags]);
}

export function useTotalsByDate() {
  const logs = useAppStore(s => s.logs);
  const overrides = useAppStore(s => s.overrides);
  return useMemo(() => selectTotalsByDate({ logs, overrides }), [logs, overrides]);
}

export function useLogs() {
  return useAppStore(s => s.logs);
}

export function useRecents(limit = 12) {
  const logs = useAppStore(s => s.logs);
  return useMemo(() => selectRecents({ logs }, limit), [logs, limit]);
}

export function useFavorites() {
  const favorites = useAppStore(s => s.favorites);
  return useMemo(() => selectFavorites({ favorites }), [favorites]);
}

export function useCustomFoods() {
  const customFoods = useAppStore(s => s.customFoods);
  return useMemo(() => selectCustomFoods({ customFoods }), [customFoods]);
}
