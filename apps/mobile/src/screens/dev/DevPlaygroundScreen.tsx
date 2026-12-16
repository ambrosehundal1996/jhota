import { addDays, toLocalDate } from '@jota/domain';
import React from 'react';
import { StyleSheet } from 'react-native';
import { AppText, BackLink, ListGroup, ListRow, Screen, SectionLabel } from '../../components';
import type { LogStackParamList, OnboardingStackParamList, RootScreenProps, TabParamList } from '../../navigation/types';
import { spacing } from '../../theme';

const ONBOARDING_SCREENS: { screen: keyof OnboardingStackParamList; title: string; subtitle: string }[] = [
  { screen: 'Welcome', title: 'Welcome', subtitle: 'Hero launch screen' },
  { screen: 'Name', title: 'Name', subtitle: 'Step 1 · Display name' },
  { screen: 'Goal', title: 'Goal', subtitle: 'Step 2 · Primary goal type' },
  { screen: 'Weight', title: 'Weight', subtitle: 'Step 3 · Body weight & units' },
  { screen: 'Range', title: 'Range', subtitle: 'Step 4 · Protein range suggestion' },
  { screen: 'Calories', title: 'Calories', subtitle: 'Step 5 · Optional calorie target' },
  { screen: 'Ready', title: 'Ready', subtitle: 'Completion screen' },
];

const TAB_SCREENS: { screen: keyof TabParamList; title: string }[] = [
  { screen: 'Today', title: 'Today (Home)' },
  { screen: 'Progress', title: 'Progress' },
  { screen: 'Feedback', title: 'Feedback' },
  { screen: 'Profile', title: 'Profile' },
];

const LOG_SCREENS: { screen: Exclude<keyof LogStackParamList, 'FoodDetail' | 'PhotoReview'>; title: string }[] = [
  { screen: 'LogHome', title: 'Log Home' },
  { screen: 'Search', title: 'Food Search' },
  { screen: 'QuickAdd', title: 'Quick Add' },
  { screen: 'Photo', title: 'AI Photo Log' },
  { screen: 'Barcode', title: 'Barcode Scanner' },
  { screen: 'SetTotal', title: 'Set Daily Total' },
  { screen: 'CustomFood', title: 'Custom Food' },
];

export function DevPlaygroundScreen({ navigation }: RootScreenProps<'DevPlayground'>) {
  const today = toLocalDate(new Date());
  const yesterday = addDays(today, -1);

  return (
    <Screen edges={['top']}>
      {navigation.canGoBack() ? <BackLink label="Back" onPress={navigation.goBack} /> : null}
      <AppText variant="title" accessibilityRole="header" style={styles.title}>
        Dev playground
      </AppText>
      <AppText variant="caption" tone="secondary" style={styles.sub}>
        Hidden route (jota://_lab). Preview any onboarding or app screen directly.
      </AppText>

      <SectionLabel>Onboarding screens</SectionLabel>
      <ListGroup>
        {ONBOARDING_SCREENS.map((item, idx) => (
          <ListRow
            key={item.screen}
            title={item.title}
            subtitle={item.subtitle}
            onPress={() => navigation.navigate('DevOnboarding', { screen: item.screen })}
            last={idx === ONBOARDING_SCREENS.length - 1}
          />
        ))}
      </ListGroup>

      <SectionLabel>Main tabs</SectionLabel>
      <ListGroup>
        {TAB_SCREENS.map((item, idx) => (
          <ListRow
            key={item.screen}
            title={item.title}
            onPress={() => navigation.navigate('Main', { screen: item.screen })}
            last={idx === TAB_SCREENS.length - 1}
          />
        ))}
      </ListGroup>

      <SectionLabel>Logging flows</SectionLabel>
      <ListGroup>
        {LOG_SCREENS.map((item, idx) => (
          <ListRow
            key={item.screen}
            title={item.title}
            onPress={() => navigation.navigate('Log', { screen: item.screen, params: { date: today } })}
            last={idx === LOG_SCREENS.length - 1}
          />
        ))}
      </ListGroup>

      <SectionLabel>Settings & detail screens</SectionLabel>
      <ListGroup>
        <ListRow title="Daily protein goal" onPress={() => navigation.navigate('ProteinGoal')} />
        <ListRow title="Daily calorie goal" onPress={() => navigation.navigate('CalorieGoal')} />
        <ListRow title="Primary goal type" onPress={() => navigation.navigate('GoalTypeSettings')} />
        <ListRow title="Body weight" onPress={() => navigation.navigate('BodyWeight')} />
        <ListRow title="Display name" onPress={() => navigation.navigate('DisplayName')} />
        <ListRow title="Notification settings" onPress={() => navigation.navigate('NotificationSettings')} />
        <ListRow title="Day history (yesterday)" subtitle={yesterday} onPress={() => navigation.navigate('Day', { date: yesterday })} />
        <ListRow title="Widget preview" onPress={() => navigation.navigate('WidgetPreview')} last />
      </ListGroup>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: spacing.sm },
  sub: { marginTop: spacing.xs },
});
