import { goalStatus } from '@jota/domain';
import React from 'react';
import { StyleSheet } from 'react-native';
import { fireEvent, render } from '@testing-library/react-native';
import {
  DailyProteinProgress,
  buildCalorieRingModel,
  computeTwinRingMetrics,
} from '../src/screens/today/DailyProteinProgress';
import { colors } from '../src/theme';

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
    default: {
      View,
      createAnimatedComponent: (Comp: unknown) => Comp,
    },
    Easing: {
      out: (fn: unknown) => fn,
      inOut: (fn: unknown) => fn,
      cubic: (v: number) => v,
    },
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

const RANGE = { min: 140, max: 170 };

describe('DailyProteinProgress', () => {
  test('protein-only mode keeps single hero progress view and omits twin rings', async () => {
    const { getByTestId, queryByTestId, getByText } = await render(
      <DailyProteinProgress total={125} range={RANGE} status={goalStatus(125, RANGE)} showCalories={false} />,
    );

    expect(queryByTestId('today-twin-rings')).toBeNull();
    expect(queryByTestId('calorie-progress-ring')).toBeNull();
    expect(getByTestId('today-total').props.children).toBe(125);
    expect(getByText('Protein consumed today')).toBeTruthy();
    expect(getByText('Your daily range: 140–170g')).toBeTruthy();
    expect(getByTestId('today-status').props.children).toBe('15g until you reach your goal.');
  });

  test('protein + calories mode renders twin rings with remaining calories under goal', async () => {
    const onPressCalorieGoal = jest.fn();
    const { getByTestId, getByText, queryByText } = await render(
      <DailyProteinProgress
        total={125}
        range={RANGE}
        status={goalStatus(125, RANGE)}
        showCalories
        calories={1520}
        calorieGoal={2200}
        onPressCalorieGoal={onPressCalorieGoal}
      />,
    );

    expect(getByTestId('today-twin-rings')).toBeTruthy();
    expect(getByTestId('protein-progress-ring')).toBeTruthy();
    expect(getByTestId('calorie-progress-ring')).toBeTruthy();

    expect(getByTestId('today-total').props.children).toBe(125);
    expect(getByText('PROTEIN')).toBeTruthy();
    expect(getByText('140–170g range')).toBeTruthy();
    expect(getByText('89% protein')).toBeTruthy();

    expect(getByTestId('today-calories').props.children).toBe('680');
    expect(getByTestId('today-calories-unit').props.children).toBe('cal left');
    expect(getByText('CALORIES')).toBeTruthy();
    expect(getByTestId('today-calories-sub').props.children).toBe('1,520 of 2,200 cal');
    expect(getByTestId('today-calories-footer').props.children).toBe('69% of cal goal');
    expect(queryByText(/kcal/i)).toBeNull();

    await fireEvent.press(getByTestId('calorie-twin-card'));
    expect(onPressCalorieGoal).toHaveBeenCalledTimes(1);
  });

  test('over calorie goal shifts to calm coral and shows +X over without harsh red or kcal', async () => {
    const { getByTestId, queryByText } = await render(
      <DailyProteinProgress
        total={155}
        range={RANGE}
        status={goalStatus(155, RANGE)}
        showCalories
        calories={2480}
        calorieGoal={2200}
      />,
    );

    const calNum = getByTestId('today-calories');
    expect(calNum.props.children).toBe('+280');
    expect(StyleSheet.flatten(calNum.props.style)).toMatchObject({
      color: colors.calorieOverHero,
      fontVariant: ['tabular-nums'],
    });
    expect(getByTestId('today-calories-unit').props.children).toBe('cal over');
    expect(getByTestId('today-calories-sub').props.children).toBe('2,480 of 2,200 cal');
    expect(getByTestId('today-calories-footer').props.children).toBe('+280 cal over');
    expect(queryByText(/kcal/i)).toBeNull();

    const model = buildCalorieRingModel(2480, 2200);
    expect(model.over).toBe(true);
    expect(model.ringColor).toBe(colors.calorieOverHero);
    expect(model.progress).toBe(1);
  });

  test('no calorie goal set displays calories eaten today with neutral amber track', async () => {
    const { getByTestId, queryByText } = await render(
      <DailyProteinProgress
        total={90}
        range={RANGE}
        status={goalStatus(90, RANGE)}
        showCalories
        calories={1180}
        calorieGoal={null}
        onPressCalorieGoal={jest.fn()}
      />,
    );

    expect(getByTestId('today-calories').props.children).toBe('1,180');
    expect(getByTestId('today-calories-unit').props.children).toBe('eaten today');
    expect(getByTestId('today-calories-sub').props.children).toBe('Set daily goal');
    expect(getByTestId('today-calories-footer').props.children).toBe('No calorie goal');
    expect(queryByText(/kcal/i)).toBeNull();

    expect(buildCalorieRingModel(0, null).progress).toBe(0);
    expect(buildCalorieRingModel(1180, null).ringColor).toBe(colors.calorieHero);
  });

  test('supports protein goal hit, adaptive range caption, override source, and past date label', async () => {
    const { getByTestId, getByText } = await render(
      <DailyProteinProgress
        total={160}
        range={RANGE}
        status={goalStatus(160, RANGE)}
        source="override"
        showCalories
        calories={2200}
        calorieGoal={2200}
        adaptiveCaption="Target adjusted +10g for training day"
        caloriesCaption="From meals with calorie info"
        dateLabel="Sun 13"
      />,
    );

    expect(getByText('Targets · Sun 13')).toBeTruthy();
    expect(getByText('Protein goal hit')).toBeTruthy();
    expect(getByText('total set')).toBeTruthy();
    expect(getByTestId('today-adaptive').props.children).toBe('Target adjusted +10g for training day');
    expect(getByTestId('today-status').props.children).toBe('You’re in your protein range!');
    expect(getByTestId('today-calories').props.children).toBe('0');
    expect(getByTestId('today-calories-footer').props.children).toBe('On calorie goal');
    expect(getByTestId('today-calories-caption').props.children).toBe('From meals with calorie info');
  });

  test('twin ring sizing scales cleanly across iPhone SE, standard, and Pro Max widths', () => {
    const se = computeTwinRingMetrics(375);
    const std = computeTwinRingMetrics(393);
    const max = computeTwinRingMetrics(430);

    expect(se.compact).toBe(true);
    expect(std.compact).toBe(false);
    expect(max.compact).toBe(false);

    for (const m of [se, std, max]) {
      expect(m.proteinRingSize).toBeGreaterThan(m.calorieRingSize);
    }

    expect(se.proteinRingSize).toBeLessThan(std.proteinRingSize);
    expect(std.proteinRingSize).toBeGreaterThanOrEqual(148);
    expect(std.proteinRingSize).toBeLessThanOrEqual(160);
    expect(std.calorieRingSize).toBeGreaterThanOrEqual(126);
    expect(std.calorieRingSize).toBeLessThanOrEqual(138);
    expect(max.proteinRingSize).toBe(160);
    expect(max.calorieRingSize).toBe(138);
  });
});
