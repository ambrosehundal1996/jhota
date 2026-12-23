import type { LocalDate, LogSource, RecentFood } from '@jota/domain';
import { showToast } from '../../components/Toast';
import { analytics } from '../../analytics';
import { deviceTimezone, logEntryMethod, type LogSurface } from '../../analytics/events';
import { haptic } from '../../services/haptics';
import { getState, setState } from '../../state/appStore';
import { enqueueUpsert } from '../../state/outbox';
import { findFavorite, logsForDate, overrideForDate, selectDay } from '../../state/selectors';
import { refreshClosedDay } from './dayClose';
import { playLogFeedback } from './feedback';
import type {
  CustomFood,
  DailyOverride,
  Favorite,
  FoodLog,
  LoggableFood,
  SavedMeal,
  SavedMealItem,
} from '../../types/models';
import { nowIso, uuid } from '../../utils/id';

const round1 = (value: number) => Math.round(value * 10) / 10;

function nowMs(): number {
  const perf = (globalThis as { performance?: { now: () => number } }).performance;
  return typeof perf?.now === 'function' ? perf.now() : Date.now();
}

function trackFoodLogged(log: FoodLog, surface: LogSurface = 'app', timestamp?: string): void {
  const name = getState().profile?.display_name?.trim() || getState().onboarding.displayName?.trim() || null;
  analytics.track(
    'food_logged',
    {
      source: log.source,
      method: logEntryMethod(log.source),
      surface,
      protein_g: log.protein_g,
      name,
      timezone: deviceTimezone(),
    },
    timestamp ? { timestamp } : undefined,
  );
  refreshClosedDay(log.log_date);
}

function persistLog(log: FoodLog): void {
  const previous = getState().logs[log.id];
  try {
    setState(state => ({ logs: { ...state.logs, [log.id]: log } }));
    const { photo_uri: _localPhoto, photo_storage_path: _storagePath, ...row } = log;
    enqueueUpsert('food_logs', log.id, { ...row, photo_storage_path: log.photo_storage_path ?? null });
  } catch (error) {
    setState(state => {
      const logs = { ...state.logs };
      if (previous) logs[log.id] = previous;
      else delete logs[log.id];
      return { logs };
    });
    throw error;
  }
}

export interface NewLogInput {
  food: LoggableFood;
  /** Multiplier of the food's serving. */
  servings?: number;
  date: LocalDate;
  source: LogSource;
  /** Explicit kcal for this log. When omitted, scale from the food. Empty/unknown is null. */
  calories?: number | null;
  ai?: { analysisId: string | null; originalProteinG: number | null; wasEdited: boolean };
  photoUri?: string | null;
  photoStoragePath?: string | null;
  notes?: string | null;
  /** Where the log originated (lock_screen, home_widget, app_today_recents, etc.). */
  surface?: LogSurface;
}

export function buildLog(input: NewLogInput, userId: string, now = nowIso()): FoodLog {
  const servings = input.servings ?? 1;
  const scale = (v: number | null) => (v === null ? null : round1(v * servings));
  return {
    id: uuid(),
    user_id: userId,
    log_date: input.date,
    logged_at: now,
    meal_type: null,
    food_name: input.food.food_name.trim() || 'Quick add',
    brand: input.food.brand,
    serving_quantity: input.food.serving_quantity === null ? null : round1(input.food.serving_quantity * servings),
    serving_unit: input.food.serving_unit,
    protein_g: round1(input.food.protein_g * servings),
    calories: input.calories !== undefined ? (input.calories == null ? null : round1(input.calories)) : scale(input.food.calories),
    carbs_g: scale(input.food.carbs_g),
    fat_g: scale(input.food.fat_g),
    source: input.source,
    external_provider: input.food.external_provider,
    external_food_id: input.food.external_food_id,
    custom_food_id: input.food.custom_food_id,
    ai_analysis_id: input.ai?.analysisId ?? null,
    ai_original_protein_g: input.ai?.originalProteinG ?? null,
    ai_was_edited: input.ai ? input.ai.wasEdited : null,
    photo_storage_path: input.photoStoragePath ?? null,
    photo_uri: input.photoUri ?? null,
    notes: input.notes?.trim() || null,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  };
}

export function addFoodLogs(inputs: NewLogInput[]): FoodLog[] {
  if (!inputs.length) return [];
  const started = __DEV__ ? nowMs() : 0;
  const prevTotal = selectDay(getState(), inputs[0]!.date).total.total;
  const snapshot = { logs: getState().logs, outbox: getState().outbox };
  const { userId } = getState();
  const logs = inputs.map(input => buildLog(input, userId));
  try {
    for (const log of logs) persistLog(log);
  } catch {
    setState({ logs: snapshot.logs, outbox: snapshot.outbox });
    haptic('error');
    showToast('Couldn’t save that log.', { label: 'Retry', onPress: () => addFoodLogs(inputs), error: true });
    return [];
  }
  logs.forEach((log, i) => trackFoodLogged(log, inputs[i]?.surface ?? 'app'));
  if (__DEV__) {
    const elapsed = nowMs() - started;
    console.log('[log] tap-to-ui', Math.round(elapsed), 'ms');
  }
  playLogFeedback({
    grams: logs.reduce((sum, log) => sum + log.protein_g, 0),
    date: logs[0]!.log_date,
    prevTotal,
  });
  return logs;
}

export function addFoodLog(input: NewLogInput): FoodLog | undefined {
  return addFoodLogs([input])[0];
}

export type EditableLogFields = Partial<
  Pick<FoodLog, 'protein_g' | 'serving_quantity' | 'food_name' | 'calories' | 'carbs_g' | 'fat_g' | 'log_date'>
>;

export function updateFoodLog(id: string, patch: EditableLogFields): void {
  const existing = getState().logs[id];
  if (!existing) return;
  persistLog({ ...existing, ...patch, updated_at: nowIso() });
  analytics.track('food_log_edited', { source: existing.source });
  refreshClosedDay(patch.log_date ?? existing.log_date);
  if (patch.log_date && patch.log_date !== existing.log_date) refreshClosedDay(existing.log_date);
}

/** Soft-deletes and returns an undo function. */
export function deleteFoodLog(id: string): () => void {
  const existing = getState().logs[id];
  if (!existing) return () => undefined;
  persistLog({ ...existing, deleted_at: nowIso(), updated_at: nowIso() });
  analytics.track('food_log_deleted', { source: existing.source });
  refreshClosedDay(existing.log_date);
  return () => {
    const current = getState().logs[id];
    if (current) persistLog({ ...current, deleted_at: null, updated_at: nowIso() });
    refreshClosedDay(existing.log_date);
  };
}

/** Undo for a just-added batch. Removes the exact entries that were created. */
export function undoLogs(ids: string[]): void {
  for (const id of ids) {
    const current = getState().logs[id];
    if (current) persistLog({ ...current, deleted_at: nowIso(), updated_at: nowIso() });
  }
  if (ids.length) analytics.track('food_entry_undone', { count: ids.length });
}

export function quickAdd(args: {
  grams: number;
  name?: string;
  date: LocalDate;
  calories?: number | null;
  surface?: LogSurface;
}): FoodLog | undefined {
  const surface = args.surface ?? 'app';
  const log = addFoodLog({
    food: {
      food_name: args.name?.trim() || 'Quick add',
      brand: null,
      serving_quantity: null,
      serving_unit: null,
      serving_description: '',
      serving_grams: null,
      protein_g: args.grams,
      calories: args.calories ?? null,
      carbs_g: null,
      fat_g: null,
      external_provider: null,
      external_food_id: null,
      custom_food_id: null,
      barcode: null,
    },
    date: args.date,
    source: 'quick_add',
    surface,
  });
  if (log) analytics.track('quick_add_used', { protein_g: args.grams, named: !!args.name?.trim(), surface });
  return log;
}

const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Applies a Lock Screen / widget quick-add that was stored in the App Group. */
export function ingestWidgetQuickAdd(pending: {
  id: string;
  grams: number;
  date: string;
  loggedAt: string;
  name?: string | null;
  calories?: number | null;
  surface?: string | null;
  kind?: string | null;
}): FoodLog | undefined {
  const grams = Math.round(Number(pending.grams));
  if (!pending.id || getState().logs[pending.id]) return undefined;
  if (!(grams > 0 && grams <= 500) || !LOCAL_DATE.test(pending.date)) return undefined;
  const now = pending.loggedAt || nowIso();
  const trimmedName = pending.name?.trim().slice(0, 40) ?? '';
  const foodName = trimmedName || 'Quick add';
  const rawCalories = pending.calories == null ? null : Math.round(Number(pending.calories));
  const calories = rawCalories != null && Number.isFinite(rawCalories) && rawCalories >= 0 && rawCalories <= 20_000 ? rawCalories : null;
  const isRecent = pending.kind === 'recent_food' || (!pending.kind && trimmedName.length > 0);
  const surface: LogSurface =
    pending.surface === 'lock_screen'
      ? 'lock_screen'
      : pending.surface === 'home_widget'
        ? 'home_widget'
        : isRecent
          ? 'lock_screen'
          : 'home_widget';
  const source: LogSource = isRecent ? 'recent' : 'quick_add';
  const trackOpts = pending.loggedAt ? { timestamp: pending.loggedAt } : undefined;

  persistLog({
    id: pending.id,
    user_id: getState().userId,
    log_date: pending.date,
    logged_at: now,
    meal_type: null,
    food_name: foodName,
    brand: null,
    serving_quantity: null,
    serving_unit: null,
    protein_g: grams,
    calories,
    carbs_g: null,
    fat_g: null,
    source,
    external_provider: null,
    external_food_id: null,
    custom_food_id: null,
    ai_analysis_id: null,
    ai_original_protein_g: null,
    ai_was_edited: null,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  });
  const log = getState().logs[pending.id];
  if (log) trackFoodLogged(log, surface, pending.loggedAt);
  if (isRecent) {
    analytics.track('recent_food_logged', { protein_g: grams, surface }, trackOpts);
    analytics.track('widget_quick_action_used', { action: 'recent_food', surface, protein_g: grams }, trackOpts);
  } else {
    analytics.track('quick_add_used', { protein_g: grams, named: foodName !== 'Quick add', surface }, trackOpts);
    analytics.track('widget_quick_action_used', { action: 'preset_grams', surface, protein_g: grams }, trackOpts);
  }
  return log;
}

export function recentToLoggable(recent: RecentFood): LoggableFood {
  return {
    food_name: recent.food_name,
    brand: recent.brand,
    serving_quantity: recent.serving_quantity,
    serving_unit: recent.serving_unit,
    serving_description: '',
    serving_grams: null,
    protein_g: recent.protein_g,
    calories: recent.calories,
    carbs_g: recent.carbs_g,
    fat_g: recent.fat_g,
    external_provider: recent.external_provider,
    external_food_id: recent.external_food_id,
    custom_food_id: recent.custom_food_id,
    barcode: null,
  };
}

const RELOG_DEBOUNCE_MS = 700;
let lastRelog: { key: string; at: number } | null = null;

/** Resets the duplicate-tap guard. Tests only. */
export function resetRelogGuard(): void {
  lastRelog = null;
}

/** One-tap re-log with the most recently used serving. Rapid repeats of the same food are ignored. */
export function relogRecent(
  recent: RecentFood,
  date: LocalDate,
  surface: LogSurface = 'app',
  servings = 1,
): FoodLog | undefined {
  const now = Date.now();
  const guardKey = `${recent.key}:${surface}`;
  if (lastRelog && lastRelog.key === guardKey && now - lastRelog.at < RELOG_DEBOUNCE_MS) return undefined;
  lastRelog = { key: guardKey, at: now };
  const log = addFoodLog({
    food: recentToLoggable(recent),
    date,
    source: 'recent',
    notes: recent.notes,
    surface,
    servings,
  });
  if (log) {
    analytics.track('recent_food_logged', { surface, portion: servings !== 1 });
    if (servings !== 1) analytics.track('portion_adjusted', { surface, multiplier: servings });
  }
  return log;
}

export function togglePinnedFood(key: string): boolean {
  const current = getState().flags.pinnedFoodKeys ?? [];
  const pinned = current.includes(key);
  const next = pinned ? current.filter(item => item !== key) : current.length >= 2 ? current : [...current, key];
  if (!pinned && next === current) return false;
  setState(s => ({ flags: { ...s.flags, pinnedFoodKeys: next } }));
  analytics.track(pinned ? 'food_unpinned' : 'food_pinned', { pinned_count: next.length });
  return !pinned;
}

export function favoriteToLoggable(fav: Favorite): LoggableFood {
  return {
    food_name: fav.food_name,
    brand: fav.brand,
    serving_quantity: fav.serving_quantity,
    serving_unit: fav.serving_unit,
    serving_description: '',
    serving_grams: null,
    protein_g: fav.protein_g,
    calories: fav.calories,
    carbs_g: fav.carbs_g,
    fat_g: fav.fat_g,
    external_provider: fav.external_provider,
    external_food_id: fav.external_food_id,
    custom_food_id: fav.custom_food_id,
    barcode: null,
  };
}

export function relogFavorite(fav: Favorite, date: LocalDate): FoodLog | undefined {
  const log = addFoodLog({ food: favoriteToLoggable(fav), date, source: 'favorite' });
  if (log) analytics.track('favorite_food_logged', { protein_g: log.protein_g });
  return log;
}

/** Adds or removes a favorite. The preferred serving is the one currently selected. */
export function toggleFavorite(food: LoggableFood, servings = 1): boolean {
  const state = getState();
  const existing = findFavorite(state, food);
  const now = nowIso();
  if (existing) {
    const removed: Favorite = { ...existing, deleted_at: now, updated_at: now };
    setState(s => ({ favorites: { ...s.favorites, [removed.id]: removed } }));
    enqueueUpsert('favorites', removed.id, { ...removed });
    return false;
  }
  const fav: Favorite = {
    id: uuid(),
    user_id: state.userId,
    food_name: food.food_name,
    brand: food.brand,
    serving_quantity: food.serving_quantity === null ? null : round1(food.serving_quantity * servings),
    serving_unit: food.serving_unit,
    protein_g: round1(food.protein_g * servings),
    calories: food.calories === null ? null : round1(food.calories * servings),
    carbs_g: food.carbs_g === null ? null : round1(food.carbs_g * servings),
    fat_g: food.fat_g === null ? null : round1(food.fat_g * servings),
    external_provider: food.external_provider,
    external_food_id: food.external_food_id,
    custom_food_id: food.custom_food_id,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  };
  setState(s => ({ favorites: { ...s.favorites, [fav.id]: fav } }));
  enqueueUpsert('favorites', fav.id, { ...fav });
  analytics.track('favorite_added', {});
  return true;
}

export function removeFavorite(id: string): void {
  const existing = getState().favorites[id];
  if (!existing) return;
  const removed = { ...existing, deleted_at: nowIso(), updated_at: nowIso() };
  setState(s => ({ favorites: { ...s.favorites, [id]: removed } }));
  enqueueUpsert('favorites', id, { ...removed });
}

// ---------------------------------------------------------------------------
// Set Today's Total (manual daily override)
// ---------------------------------------------------------------------------

/** Sets (not adds) the day's total. Individual logs are kept and still visible in history. */
export function setDailyOverride(date: LocalDate, proteinTotalG: number): DailyOverride {
  const state = getState();
  const prevTotal = selectDay(state, date).total.total;
  const existing =
    overrideForDate(state.overrides, date) ?? Object.values(state.overrides).find(o => o.log_date === date) ?? null;
  const now = nowIso();
  const override: DailyOverride = existing
    ? { ...existing, protein_total_g: round1(proteinTotalG), deleted_at: null, updated_at: now }
    : {
        id: uuid(),
        user_id: state.userId,
        log_date: date,
        protein_total_g: round1(proteinTotalG),
        created_at: now,
        updated_at: now,
        deleted_at: null,
      };
  setState(s => ({ overrides: { ...s.overrides, [override.id]: override } }));
  enqueueUpsert('daily_overrides', override.id, { ...override });
  analytics.track('daily_total_set', {
    protein_g: override.protein_total_g,
    had_entries: logsForDate(state.logs, date).length > 0,
  });
  if (override.protein_total_g > prevTotal) {
    playLogFeedback({ grams: override.protein_total_g - prevTotal, date, prevTotal });
  }
  refreshClosedDay(date);
  return override;
}

/** Returns to the calculated food-log total. */
export function removeDailyOverride(date: LocalDate): void {
  const existing = overrideForDate(getState().overrides, date);
  if (!existing) return;
  const removed = { ...existing, deleted_at: nowIso(), updated_at: nowIso() };
  setState(s => ({ overrides: { ...s.overrides, [removed.id]: removed } }));
  enqueueUpsert('daily_overrides', removed.id, { ...removed });
  analytics.track('daily_total_removed', {});
  refreshClosedDay(date);
}

// ---------------------------------------------------------------------------
// Custom foods
// ---------------------------------------------------------------------------

export interface CustomFoodInput {
  food_name: string;
  serving_description: string;
  protein_g: number;
  calories: number | null;
  notes: string | null;
}

export function saveCustomFood(input: CustomFoodInput, existingId?: string): CustomFood {
  const state = getState();
  const now = nowIso();
  const existing = existingId ? state.customFoods[existingId] : undefined;
  const food: CustomFood = {
    id: existing?.id ?? uuid(),
    user_id: state.userId,
    food_name: input.food_name.trim(),
    serving_description: input.serving_description.trim() || '1 serving',
    protein_g: round1(input.protein_g),
    calories: input.calories === null ? null : round1(input.calories),
    carbs_g: existing?.carbs_g ?? null,
    fat_g: existing?.fat_g ?? null,
    notes: input.notes?.trim() || null,
    created_at: existing?.created_at ?? now,
    updated_at: now,
    deleted_at: null,
  };
  setState(s => ({ customFoods: { ...s.customFoods, [food.id]: food } }));
  enqueueUpsert('custom_foods', food.id, { ...food });
  if (!existing) analytics.track('custom_food_created', {});
  return food;
}

export function deleteCustomFood(id: string): void {
  const existing = getState().customFoods[id];
  if (!existing) return;
  const removed = { ...existing, deleted_at: nowIso(), updated_at: nowIso() };
  setState(s => ({ customFoods: { ...s.customFoods, [id]: removed } }));
  enqueueUpsert('custom_foods', id, { ...removed });
}

// ---------------------------------------------------------------------------
// Copy meals / saved meals
// ---------------------------------------------------------------------------

function logToLoggable(log: FoodLog): LoggableFood {
  return {
    food_name: log.food_name,
    brand: log.brand,
    serving_quantity: log.serving_quantity,
    serving_unit: log.serving_unit,
    serving_description: '',
    serving_grams: null,
    protein_g: log.protein_g,
    calories: log.calories,
    carbs_g: log.carbs_g,
    fat_g: log.fat_g,
    external_provider: log.external_provider,
    external_food_id: log.external_food_id,
    custom_food_id: log.custom_food_id,
    barcode: null,
  };
}

export function copyLogsToDate(logs: FoodLog[], toDate: LocalDate): FoodLog[] {
  const created = addFoodLogs(
    logs.map(log => ({ food: logToLoggable(log), date: toDate, source: 'copy' as const })),
  );
  analytics.track('meal_copied', { items: logs.length });
  return created;
}

export function saveMealFromLogs(name: string, logs: FoodLog[]): SavedMeal {
  const { userId } = getState();
  const now = nowIso();
  const meal: SavedMeal = {
    id: uuid(),
    user_id: userId,
    name: name.trim(),
    default_meal_type: null,
    created_at: now,
    updated_at: now,
    deleted_at: null,
  };
  const items: SavedMealItem[] = logs.map((log, position) => ({
    id: uuid(),
    saved_meal_id: meal.id,
    user_id: userId,
    position,
    ...logToLoggableSnapshot(log),
    created_at: now,
    updated_at: now,
  }));
  setState(s => ({
    savedMeals: { ...s.savedMeals, [meal.id]: meal },
    savedMealItems: { ...s.savedMealItems, ...Object.fromEntries(items.map(i => [i.id, i])) },
  }));
  enqueueUpsert('saved_meals', meal.id, { ...meal });
  for (const item of items) enqueueUpsert('saved_meal_items', item.id, { ...item });
  analytics.track('saved_meal_created', { items: items.length });
  return meal;
}

function logToLoggableSnapshot(log: FoodLog) {
  const { serving_description: _d, serving_grams: _g, barcode: _b, ...snapshot } = logToLoggable(log);
  return snapshot;
}

export function logSavedMeal(savedMealId: string, date: LocalDate): FoodLog[] {
  const state = getState();
  const saved = state.savedMeals[savedMealId];
  if (!saved) return [];
  const items = Object.values(state.savedMealItems)
    .filter(i => i.saved_meal_id === savedMealId)
    .sort((a, b) => a.position - b.position);
  const created = addFoodLogs(
    items.map(item => ({
      food: { ...item, serving_description: '', serving_grams: null, barcode: null },
      date,
      source: 'saved_meal' as const,
    })),
  );
  analytics.track('saved_meal_logged', { items: created.length });
  return created;
}
