import { addDays, toLocalDate } from '@jota/domain';
import { Linking, Platform, Settings } from 'react-native';
import { quickAdd } from '../features/logging/actions';
import { completeOnboarding, setOnboardingGoal, setOnboardingWeight } from '../features/profile/actions';
import { initialAppData, setState, useAppStore } from '../state/appStore';

declare const window: { location: { href: string }; history: { replaceState(data: null, unused: string, url: string): void } };

const DEMO_MEALS = [
  { name: 'Chicken burrito bowl', grams: 44 },
  { name: 'Protein shake', grams: 30 },
  { name: 'Greek yogurt', grams: 18 },
  { name: 'Salmon dinner', grams: 42 },
] as const;

/** Debug-only: `jota://dev/seed` creates a demo profile and history; `jota://dev/reset` wipes local data. */
function seed(): void {
  useAppStore.setState(initialAppData(), true);
  setOnboardingGoal('build_muscle');
  setOnboardingWeight(180, 'lb');
  completeOnboarding({ min: 125, max: 180 }, false);
  const today = toLocalDate(new Date());
  for (let daysAgo = 28; daysAgo >= 1; daysAgo--) {
    if (daysAgo === 4 || daysAgo === 11 || daysAgo === 19) continue;
    const date = addDays(today, -daysAgo);
    const weekend = [0, 6].includes(new Date(`${date}T12:00:00`).getDay());
    const staple = DEMO_MEALS[daysAgo % DEMO_MEALS.length]!;
    quickAdd({ grams: weekend ? 38 : staple.grams + 90, name: staple.name, date });
    if (!weekend || daysAgo % 2 === 0) {
      const extra = DEMO_MEALS[(daysAgo + 1) % DEMO_MEALS.length]!;
      quickAdd({ grams: extra.grams, name: extra.name, date });
    }
  }
  quickAdd({ grams: 32, name: 'Eggs and toast', date: today });
  quickAdd({ grams: 54, name: 'Chicken burrito bowl', date: today });
  setState(s => ({ flags: { ...s.flags, devBypassPaywall: true, notificationPromptShown: true } }));
}

/**
 * Simulator launch arguments land in NSUserDefaults, e.g.
 * `xcrun simctl launch booted app.jota.ios -jotaDevSeed YES -jotaDevLink jota://progress`.
 */
function applyLaunchArguments(): void {
  if (Platform.OS === 'web') {
    // Web equivalent: open http://localhost:8080/?devSeed
    const url = new URL(window.location.href);
    if (url.searchParams.has('devSeed')) {
      seed();
      url.searchParams.delete('devSeed');
      window.history.replaceState(null, '', url.toString());
    }
    return;
  }
  if (Platform.OS !== 'ios') return;
  if (Settings.get('jotaDevSeed')) seed();
  const link = Settings.get('jotaDevLink');
  if (typeof link === 'string' && link.startsWith('jota://')) {
    setTimeout(() => void Linking.openURL(link), 800);
  }
}

export function startDevTools(): () => void {
  if (!__DEV__) return () => undefined;
  applyLaunchArguments();
  const sub = Linking.addEventListener('url', ({ url }) => {
    if (url.startsWith('jota://dev/seed')) seed();
    if (url.startsWith('jota://dev/reset')) useAppStore.setState(initialAppData(), true);
  });
  return () => sub.remove();
}
