import { analytics } from '../src/analytics';
import { deviceTimezone, logEntryMethod, surfaceFromLaunchSource } from '../src/analytics/events';
import { ingestWidgetQuickAdd, quickAdd, relogRecent } from '../src/features/logging/actions';
import { completeOnboarding, setDisplayName, setOnboardingGoal, setOnboardingName, setOnboardingWeight } from '../src/features/profile/actions';
import { getState, initialAppData, useAppStore } from '../src/state/appStore';

const actualAnalytics = jest.requireActual('../src/analytics/index') as typeof import('../src/analytics/index');

beforeEach(() => {
  useAppStore.setState(initialAppData(), true);
  (analytics.track as jest.Mock).mockClear();
  (analytics.identify as jest.Mock).mockClear();
});

test('log methods collapse sources into dashboard buckets', () => {
  expect(logEntryMethod('ai_photo')).toBe('ai');
  expect(logEntryMethod('quick_add')).toBe('quick_add');
  expect(logEntryMethod('search')).toBe('search');
  expect(logEntryMethod('barcode')).toBe('manual');
  expect(logEntryMethod('custom')).toBe('manual');
  expect(logEntryMethod('recent')).toBe('manual');
  expect(logEntryMethod('favorite')).toBe('manual');
  expect(logEntryMethod('saved_meal')).toBe('manual');
  expect(logEntryMethod('copy')).toBe('manual');
});

test('surfaceFromLaunchSource maps lock screen, widgets, and app sources cleanly', () => {
  expect(surfaceFromLaunchSource('lock_screen')).toBe('lock_screen');
  expect(surfaceFromLaunchSource('dynamic_island')).toBe('dynamic_island');
  expect(surfaceFromLaunchSource('lock_screen_control')).toBe('lock_screen_control');
  expect(surfaceFromLaunchSource('home_widget')).toBe('home_widget');
  expect(surfaceFromLaunchSource('widget')).toBe('home_widget');
  expect(surfaceFromLaunchSource('today')).toBe('app');
  expect(surfaceFromLaunchSource(undefined)).toBe('app');
});

test('food_logged includes the profile name, surface, and entry method', () => {
  setOnboardingName('Ambrose');
  setOnboardingGoal('build_muscle');
  setOnboardingWeight(185, 'lb');
  completeOnboarding({ min: 130, max: 185 }, false);
  (analytics.track as jest.Mock).mockClear();

  quickAdd({ grams: 40, date: '2026-10-09' });

  expect(analytics.track).toHaveBeenCalledWith(
    'food_logged',
    expect.objectContaining({
      source: 'quick_add',
      method: 'quick_add',
      surface: 'app',
      protein_g: 40,
      name: 'Ambrose',
      timezone: deviceTimezone(),
    }),
    undefined,
  );
});

test('Home Screen widget +20g tap logs surface=home_widget and preserves loggedAt timestamp', () => {
  ingestWidgetQuickAdd({
    id: 'widget-log-1',
    grams: 25,
    date: '2026-10-09',
    loggedAt: '2026-10-09T15:00:00.000Z',
    surface: 'home_widget',
    kind: 'preset_grams',
  });
  expect(analytics.track).toHaveBeenCalledWith(
    'food_logged',
    expect.objectContaining({
      source: 'quick_add',
      method: 'quick_add',
      surface: 'home_widget',
      protein_g: 25,
      timezone: deviceTimezone(),
    }),
    { timestamp: '2026-10-09T15:00:00.000Z' },
  );
  expect(analytics.track).toHaveBeenCalledWith(
    'widget_quick_action_used',
    { action: 'preset_grams', surface: 'home_widget', protein_g: 25 },
    { timestamp: '2026-10-09T15:00:00.000Z' },
  );
});

test('Lock Screen recent food pill logs as source=recent and surface=lock_screen (not quick_add)', () => {
  const log = ingestWidgetQuickAdd({
    id: 'lock-recent-1',
    grams: 42,
    name: 'Chicken Bowl',
    calories: 560,
    date: '2026-10-09',
    loggedAt: '2026-10-09T18:30:00.000Z',
    surface: 'lock_screen',
    kind: 'recent_food',
  });

  expect(log?.source).toBe('recent');
  expect(analytics.track).toHaveBeenCalledWith(
    'food_logged',
    expect.objectContaining({
      source: 'recent',
      method: 'manual',
      surface: 'lock_screen',
      protein_g: 42,
    }),
    { timestamp: '2026-10-09T18:30:00.000Z' },
  );
  expect(analytics.track).toHaveBeenCalledWith(
    'recent_food_logged',
    { protein_g: 42, surface: 'lock_screen' },
    { timestamp: '2026-10-09T18:30:00.000Z' },
  );
  expect(analytics.track).toHaveBeenCalledWith(
    'widget_quick_action_used',
    { action: 'recent_food', surface: 'lock_screen', protein_g: 42 },
    { timestamp: '2026-10-09T18:30:00.000Z' },
  );
});

test('in-app recent foods distinguish Today screen recents from Log sheet recents', () => {
  const recent = {
    key: 'r1',
    food_name: 'Greek yogurt',
    brand: null,
    serving_quantity: 1,
    serving_unit: 'cup',
    protein_g: 20,
    calories: 140,
    carbs_g: null,
    fat_g: null,
    external_provider: null,
    external_food_id: null,
    custom_food_id: null,
    notes: null,
    lastMeal: null,
    lastLoggedAt: '2026-10-09T10:00:00.000Z',
    timesLogged: 2,
  };

  relogRecent(recent, '2026-10-09', 'app_today_recents');
  expect(analytics.track).toHaveBeenCalledWith(
    'food_logged',
    expect.objectContaining({ source: 'recent', surface: 'app_today_recents' }),
    undefined,
  );
  expect(analytics.track).toHaveBeenCalledWith('recent_food_logged', { surface: 'app_today_recents', portion: false });

  (analytics.track as jest.Mock).mockClear();
  relogRecent(recent, '2026-10-09', 'app_log_sheet_recents');
  expect(analytics.track).toHaveBeenCalledWith(
    'food_logged',
    expect.objectContaining({ source: 'recent', surface: 'app_log_sheet_recents' }),
    undefined,
  );
  expect(analytics.track).toHaveBeenCalledWith('recent_food_logged', { surface: 'app_log_sheet_recents', portion: false });
});

test('saving a profile name identifies the PostHog person with name, $name, and display_name', () => {
  useAppStore.setState({ userId: 'user-1' });
  setOnboardingName('Ambrose');
  setOnboardingGoal('build_muscle');
  setOnboardingWeight(185, 'lb');
  completeOnboarding({ min: 130, max: 185 }, false);

  expect(analytics.identify).toHaveBeenCalledWith(
    'user-1',
    expect.objectContaining({ name: 'Ambrose', $name: 'Ambrose', display_name: 'Ambrose', timezone: expect.any(String) }),
  );

  setDisplayName('Bo');
  expect(getState().profile?.display_name).toBe('Bo');
  expect(analytics.identify).toHaveBeenCalledWith(
    'user-1',
    expect.objectContaining({ name: 'Bo', $name: 'Bo', display_name: 'Bo' }),
  );
});

test('buildPostHogPersonSet populates PostHog display property `name` and omits null values', () => {
  expect(actualAnalytics.buildPostHogPersonSet({ display_name: 'Ambrose', timezone: 'America/Los_Angeles' })).toEqual({
    name: 'Ambrose',
    $name: 'Ambrose',
    display_name: 'Ambrose',
    timezone: 'America/Los_Angeles',
  });
  expect(actualAnalytics.buildPostHogPersonSet({ name: null, $name: null, timezone: 'UTC' })).toEqual({
    timezone: 'UTC',
  });
});

test('posthogAdapter sends `name` inside $set and honors custom event timestamp', () => {
  const fetchMock = jest.fn().mockResolvedValue({ ok: true, status: 200, text: async () => '' });
  const prevFetch = globalThis.fetch;
  globalThis.fetch = fetchMock as unknown as typeof fetch;

  try {
    const adapter = actualAnalytics.posthogAdapter('phc_test_key_12345', 'https://us.i.posthog.com');
    adapter.track(
      'food_logged',
      { name: 'Ambrose', surface: 'lock_screen', timezone: 'America/Los_Angeles' },
      'user-1',
      { timestamp: '2026-10-09T18:30:00.000Z' },
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(fetchMock.mock.calls[0][1].body);
    expect(body.timestamp).toBe('2026-10-09T18:30:00.000Z');
    expect(body.properties.$set).toEqual({
      name: 'Ambrose',
      $name: 'Ambrose',
      display_name: 'Ambrose',
      timezone: 'America/Los_Angeles',
    });

    adapter.identify('user-1', { display_name: 'Ambrose', has_lock_screen_activity: true });
    const idBody = JSON.parse(fetchMock.mock.calls[1][1].body);
    expect(idBody.event).toBe('$identify');
    expect(idBody.properties.$set).toEqual({
      name: 'Ambrose',
      $name: 'Ambrose',
      display_name: 'Ambrose',
      has_lock_screen_activity: true,
    });
  } finally {
    globalThis.fetch = prevFetch;
  }
});
