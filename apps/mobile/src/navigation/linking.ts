import notifee from '@notifee/react-native';
import type { LinkingOptions } from '@react-navigation/native';
import { Linking } from 'react-native';
import { analytics, surfaceFromLaunchSource } from '../analytics';
import { getInitialNotificationLink, linkFromNotificationEvent } from '../services/notifications/reminders';
import type { RootStackParamList } from './types';

export const URL_PREFIXES = ['jota://'];

const ACTIONS: Record<string, string> = {
  'log/quick-add': 'quick_add',
  'log/photo': 'ai_photo',
  'log/search': 'search',
  'log/set-total': 'set_total',
  log: 'log',
};

const WIDGET_SOURCES = new Set(['widget', 'home_widget', 'lock_screen', 'dynamic_island', 'lock_screen_control']);

/** Widget & Lock Screen links carry ?src=<surface> so taps are attributable without extra native code. */
export function trackIncomingUrl(url: string): void {
  const match = url.match(/^jota:\/\/([^?]*)(?:\?(.*))?$/);
  if (!match) return;
  const path = (match[1] ?? '').replace(/\/$/, '');
  const params = new URLSearchParams(match[2] ?? '');
  const src = params.get('src');
  const family = params.get('family');
  const surface = surfaceFromLaunchSource(src);
  if (src && WIDGET_SOURCES.has(src)) {
    const widgetProps = { surface, ...(family ? { widget_family: family } : {}) };
    analytics.track('widget_opened', { path, ...widgetProps });
    const action = ACTIONS[path];
    if (action && action !== 'log') analytics.track('widget_quick_action_used', { action, ...widgetProps });
  }
  if (path.startsWith('log')) analytics.track('log_started', { from: src ?? 'link', surface, path });
}

export const linking: LinkingOptions<RootStackParamList> = {
  prefixes: URL_PREFIXES,
  config: {
    initialRouteName: 'Main',
    screens: {
      Main: {
        screens: {
          Today: 'today',
          Progress: 'progress',
          Feedback: 'feedback',
          Profile: 'profile',
        },
      },
      Log: {
        screens: {
          LogHome: 'log',
          QuickAdd: 'log/quick-add',
          Photo: 'log/photo',
          Search: 'log/search',
          SetTotal: 'log/set-total',
          Barcode: 'log/barcode',
        },
      },
      Day: 'day/:date',
      DevPlayground: '_lab',
    },
  },
  async getInitialURL() {
    const fromNotification = await getInitialNotificationLink();
    const url = fromNotification ?? (await Linking.getInitialURL());
    if (url) trackIncomingUrl(url);
    return url;
  },
  subscribe(listener) {
    const linkSub = Linking.addEventListener('url', ({ url }) => {
      trackIncomingUrl(url);
      listener(url);
    });
    const notifeeUnsub = notifee.onForegroundEvent(event => {
      const link = linkFromNotificationEvent(event);
      if (link) {
        trackIncomingUrl(link);
        listener(link);
      }
    });
    return () => {
      linkSub.remove();
      notifeeUnsub();
    };
  },
};
