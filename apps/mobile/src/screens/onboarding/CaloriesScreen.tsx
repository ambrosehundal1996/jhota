import { parseCalorieGoal } from '@jota/domain';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, Button, Screen, StepHeader, TextField } from '../../components';
import { setOnboardingCalorieGoal } from '../../features/profile/actions';
import type { OnboardingScreenProps } from '../../navigation/types';
import { useAppStore } from '../../state/appStore';
import { spacing } from '../../theme';

export function CaloriesScreen({ navigation }: OnboardingScreenProps<'Calories'>) {
  const saved = useAppStore(s => s.onboarding.calorieGoal);
  const [text, setText] = useState(saved ? String(saved) : '');
  const [touched, setTouched] = useState(false);
  const parsed = parseCalorieGoal(text);
  const skipped = text.trim().length === 0;

  const submit = () => {
    setTouched(true);
    if (!parsed.valid) return;
    setOnboardingCalorieGoal(parsed.value);
    navigation.navigate('Ready');
  };

  return (
    <Screen
      keyboard
      footer={<Button label={skipped ? 'Skip for now' : 'Use this goal'} disabled={!parsed.valid} onPress={submit} testID="calorie-goal-continue" />}
    >
      <StepHeader step={5} total={5} onBack={navigation.goBack} />
      <AppText variant="title" accessibilityRole="header">
        Set a daily calorie goal?
      </AppText>
      <AppText variant="body" tone="secondary" style={styles.sub}>
        Optional. Protein stays your main goal. A number here turns on calories for Today and your widget.
      </AppText>
      <View style={styles.form}>
        <TextField
          label="Daily calories"
          value={text}
          onChangeText={value => setText(value.replace(/[^0-9,]/g, ''))}
          keyboardType="number-pad"
          placeholder="2200"
          suffix="calories"
          size="large"
          autoFocus
          error={touched && !parsed.valid ? 'Enter a goal between 1 and 20,000 calories.' : null}
          testID="calorie-goal-input"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  sub: { marginTop: spacing.sm },
  form: { marginTop: spacing.xxl },
});
