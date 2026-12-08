import { parseCalorieGoal } from '@jota/domain';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText, BackLink, Button, Screen, TextField, showToast } from '../../components';
import { setCalorieGoal } from '../../features/profile/actions';
import type { RootScreenProps } from '../../navigation/types';
import { useAppStore } from '../../state/appStore';
import { spacing } from '../../theme';

export function CalorieGoalScreen({ navigation }: RootScreenProps<'CalorieGoal'>) {
  const current = useAppStore(s => s.profile?.calorie_goal ?? null);
  const [text, setText] = useState(current ? String(current) : '');
  const [touched, setTouched] = useState(false);
  const parsed = parseCalorieGoal(text);
  const unchanged = parsed.value === current;
  const removing = current != null && parsed.value == null;

  const save = () => {
    setTouched(true);
    if (!parsed.valid || unchanged) return;
    setCalorieGoal(parsed.value);
    showToast(parsed.value ? 'Calorie goal updated' : 'Calorie goal removed');
    navigation.goBack();
  };

  return (
    <Screen
      keyboard
      footer={<Button label={removing ? 'Remove goal' : 'Save'} onPress={save} disabled={!parsed.valid || unchanged} testID="calorie-goal-save" />}
    >
      <BackLink label="Profile" onPress={navigation.goBack} />
      <AppText variant="title" accessibilityRole="header" style={styles.title}>
        Daily calorie goal
      </AppText>
      <AppText variant="body" tone="secondary" style={styles.sub}>
        One number for the day. Saving a goal turns calories on. Protein stays the main target.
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
          error={touched && !parsed.valid ? 'Enter a goal between 1 and 20,000 calories, or leave it blank to remove it.' : null}
          testID="profile-calorie-goal-input"
        />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  title: { marginTop: spacing.sm },
  sub: { marginTop: spacing.sm },
  form: { marginTop: spacing.xxl },
});
