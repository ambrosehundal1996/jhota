import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { analytics } from '../../analytics';
import { AppText, Button, Screen } from '../../components';
import { HeroRing, Wordmark } from '../../components/Brand';
import type { OnboardingScreenProps } from '../../navigation/types';
import { spacing } from '../../theme';

export function WelcomeScreen({ navigation }: OnboardingScreenProps<'Welcome'>) {
  useEffect(() => {
    analytics.track('onboarding_started', {});
  }, []);

  return (
    <Screen
      scroll={false}
      tone="hero"
      footer={
        <Button label="Get started" variant="onDark" onPress={() => navigation.navigate('Name')} testID="get-started" />
      }
    >
      <View style={styles.header}>
        <Wordmark inverted />
      </View>
      <View style={styles.ring} pointerEvents="none">
        <HeroRing size={420} />
      </View>
      <View style={styles.copy}>
        <AppText variant="headline" tone="onHero" accessibilityRole="header">
          Hit your protein goal. Every day.
        </AppText>
        <AppText variant="body" tone="onHeroMuted" style={styles.sub}>
          Track what you eat, see what’s left, and build consistency without tracking your entire diet.
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: { paddingTop: spacing.lg, zIndex: 1 },
  ring: { position: 'absolute', top: 10, right: -170 },
  copy: { flex: 1, justifyContent: 'flex-end', paddingBottom: spacing.xxl, gap: spacing.md },
  sub: { maxWidth: 320 },
});
