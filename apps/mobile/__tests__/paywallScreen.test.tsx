import React from 'react';
import { act, fireEvent, render } from '@testing-library/react-native';
import {
  PaywallScreen,
  computeAnnualSavingsPercent,
  formatTrialCta,
} from '../src/screens/paywall/PaywallScreen';
import { describeIntroOffer } from '../src/services/subscriptions/revenueCat';
import type { PaywallPackage } from '../src/services/subscriptions';
import { initialAppData, useAppStore } from '../src/state/appStore';

const mockGetPackages = jest.fn<Promise<PaywallPackage[]>, []>();
const mockPurchase = jest.fn();
const mockRestore = jest.fn();
const mockConfigure = jest.fn().mockResolvedValue(undefined);
const mockSyncTrialEndReminder = jest.fn().mockResolvedValue(true);

jest.mock('@react-native-community/netinfo', () => ({
  useNetInfo: () => ({ isConnected: true, isInternetReachable: true }),
}));

jest.mock('react-native-safe-area-context', () => {
  const { View } = require('react-native');
  return { SafeAreaView: View };
});

jest.mock('react-native-reanimated', () => {
  const { View } = require('react-native');
  return {
    __esModule: true,
    default: { View, createAnimatedComponent: (Comp: unknown) => Comp },
    Easing: { out: (fn: unknown) => fn, inOut: (fn: unknown) => fn, cubic: (v: number) => v },
    FadeInDown: { duration: () => ({}) },
    FadeOutUp: { duration: () => ({}) },
    runOnJS: (fn: (...args: unknown[]) => void) => fn,
    useAnimatedProps: (fn: () => Record<string, unknown>) => fn(),
    useAnimatedReaction: () => undefined,
    useAnimatedStyle: (fn: () => Record<string, unknown>) => fn(),
    useSharedValue: (initial: number) => ({ value: initial }),
    withSequence: (...vals: number[]) => vals[vals.length - 1],
    withTiming: (toValue: number) => toValue,
  };
});

jest.mock('react-native-svg', () => {
  const ReactLib = require('react');
  const { View } = require('react-native');
  const mockSvg = (name: string) => (props: Record<string, unknown>) =>
    ReactLib.createElement(View, { ...props, 'data-svg': name });
  return {
    __esModule: true,
    default: mockSvg('Svg'),
    Svg: mockSvg('Svg'),
    Circle: mockSvg('Circle'),
    Path: mockSvg('Path'),
    Polyline: mockSvg('Polyline'),
    Line: mockSvg('Line'),
    Rect: mockSvg('Rect'),
  };
});

jest.mock('../src/hooks/useReduceMotion', () => ({
  useReduceMotion: () => true,
}));

jest.mock('react-native-purchases', () => ({
  __esModule: true,
  default: { configure: jest.fn(), setLogLevel: jest.fn(), getCustomerInfo: jest.fn(), addCustomerInfoUpdateListener: jest.fn() },
  LOG_LEVEL: { WARN: 'WARN' },
  PACKAGE_TYPE: { ANNUAL: 'ANNUAL', MONTHLY: 'MONTHLY' },
  PURCHASES_ERROR_CODE: { PURCHASE_CANCELLED_ERROR: 'PURCHASE_CANCELLED_ERROR' },
}));

jest.mock('../src/services/notifications/reminders', () => ({
  syncTrialEndReminder: (...args: unknown[]) => mockSyncTrialEndReminder(...args),
}));

jest.mock('../src/services/subscriptions', () => ({
  subscriptions: {
    isConfigured: () => true,
    configure: (...args: unknown[]) => mockConfigure(...args),
    getPackages: () => mockGetPackages(),
    purchase: (...args: unknown[]) => mockPurchase(...args),
    restore: () => mockRestore(),
  },
  applySubscriptionStatus: jest.fn(),
}));

const JOTA_PACKAGES: PaywallPackage[] = [
  {
    id: '$rc_annual',
    period: 'annual',
    title: 'Annual',
    priceString: '$29.99',
    price: 29.99,
    pricePerMonthString: '$2.50',
    introOffer: '2 weeks free',
  },
  {
    id: '$rc_monthly',
    period: 'monthly',
    title: 'Monthly',
    priceString: '$4.99',
    price: 4.99,
    pricePerMonthString: null,
    introOffer: '2 weeks free',
  },
];

const flush = () =>
  act(async () => {
    await new Promise<void>(resolve => setTimeout(resolve, 0));
  });

beforeEach(() => {
  useAppStore.setState(initialAppData(), true);
  mockGetPackages.mockReset();
  mockPurchase.mockReset();
  mockRestore.mockReset();
  mockConfigure.mockClear();
  mockSyncTrialEndReminder.mockClear();
});

describe('Paywall pricing & trial helpers', () => {
  test('describeIntroOffer formats 2-week StoreKit offers naturally', () => {
    expect(
      describeIntroOffer({ price: 0, priceString: '$0.00', periodUnit: 'WEEK', periodNumberOfUnits: 2, cycles: 1 }),
    ).toBe('2 weeks free');
    expect(
      describeIntroOffer({ price: 0, priceString: '$0.00', periodUnit: 'DAY', periodNumberOfUnits: 14, cycles: 1 }),
    ).toBe('2 weeks free');
    expect(
      describeIntroOffer({ price: 0, priceString: '$0.00', periodUnit: 'WEEK', periodNumberOfUnits: 1, cycles: 1 }),
    ).toBe('7 days free');
  });

  test('computeAnnualSavingsPercent computes 50% for $29.99/yr vs $4.99/mo', () => {
    expect(computeAnnualSavingsPercent(JOTA_PACKAGES)).toBe(50);
  });

  test('formatTrialCta formats 2 weeks free into Start 2-Week Free Trial', () => {
    expect(formatTrialCta('2 weeks free')).toBe('Start 2-Week Free Trial');
    expect(formatTrialCta('7 days free')).toBe('Start 7-Day Free Trial');
    expect(formatTrialCta(null)).toBe('Continue');
  });
});

describe('PaywallScreen (Option 5 Dark Forest Editorial)', () => {
  test('renders 2-week trial, Save 50% badge, pre-trial reminder callout, and schedules reminder on trial start', async () => {
    mockGetPackages.mockResolvedValue(JOTA_PACKAGES);
    const expiresAt = new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString();
    mockPurchase.mockResolvedValue({
      cancelled: false,
      status: {
        isActive: true,
        isTrial: true,
        hasExpired: false,
        expiresAt,
        willRenew: true,
        productIdentifier: 'jota_annual_2999',
        checkedAt: new Date().toISOString(),
      },
    });

    const { getByTestId, getByText } = await render(<PaywallScreen />);

    await flush();
    expect(getByTestId('paywall-plan-annual')).toBeTruthy();

    expect(getByText('Save 50%')).toBeTruthy();
    expect(getByTestId('paywall-trial-reminder')).toBeTruthy();
    expect(getByText('We’ll remind you 2 days before your free trial ends.')).toBeTruthy();
    expect(getByText('Start 2-Week Free Trial')).toBeTruthy();
    expect(getByTestId('paywall-terms').props.children).toContain('2 weeks free, then $29.99/year ($2.50/mo)');

    // Switch to monthly plan
    await fireEvent.press(getByTestId('paywall-plan-monthly'));
    expect(getByTestId('paywall-terms').props.children).toContain('2 weeks free, then $4.99/month');

    // Start trial and verify pre-trial-end reminder notification gets scheduled
    await fireEvent.press(getByTestId('paywall-purchase'));
    await flush();
    expect(mockPurchase).toHaveBeenCalledWith('$rc_monthly');
    expect(mockSyncTrialEndReminder).toHaveBeenCalledWith(
      expect.objectContaining({ isTrial: true, isActive: true, expiresAt }),
      { requestIfUndetermined: true },
    );
  });
});
