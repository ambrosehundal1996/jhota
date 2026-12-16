import React, { useEffect, useRef } from 'react';
import { Alert, Linking, StyleSheet, TextInput, View } from 'react-native';
import { launchCamera, launchImageLibrary, type ImagePickerResponse } from 'react-native-image-picker';
import { surfaceFromLaunchSource } from '../../analytics';
import { AppText, Button, Card, EmptyState, Icon, Screen, SheetHeader, showToast } from '../../components';
import {
  abandonClarification,
  acceptRoughEstimate,
  ANALYSIS_TIMEOUT,
  discardDraft,
  draftTotal,
  hasNewContext,
  NOT_FOOD,
  runAnalysis,
  setDraftContext,
  startDraft,
  stopAnalysisKeepPhoto,
} from '../../features/ai/draft';
import type { LogScreenProps } from '../../navigation/types';
import { useAppStore } from '../../state/appStore';
import { colors, radii, spacing, typography } from '../../theme';
import { MealAnalysisLoading } from './MealAnalysisLoading';
import { closeLog, useLogContext } from './useLogContext';

const PICKER_OPTIONS = { mediaType: 'photo', maxWidth: 1280, maxHeight: 1280, quality: 0.7, includeBase64: false } as const;

export function PhotoScreen({ navigation, route }: LogScreenProps<'Photo'>) {
  const { date, src } = useLogContext(route.params);
  const draft = useAppStore(s => s.aiDraft);
  const busy = draft?.status === 'uploading' || draft?.status === 'analyzing';
  const inFlight = useRef(false);
  const estimateGen = useRef(0);

  useEffect(() => {
    if (draft?.status === 'ready') navigation.navigate('PhotoReview');
  }, [draft?.status, navigation]);

  const startEstimate = () => {
    if (inFlight.current || busy) return;
    inFlight.current = true;
    const gen = ++estimateGen.current;
    void runAnalysis().finally(() => {
      if (estimateGen.current === gen) inFlight.current = false;
    });
  };

  const abandonKeepPhoto = () => {
    estimateGen.current += 1;
    inFlight.current = false;
    stopAnalysisKeepPhoto();
  };

  const close = () => {
    estimateGen.current += 1;
    inFlight.current = false;
    discardDraft();
    closeLog(navigation);
  };

  const handlePick = (response: ImagePickerResponse) => {
    if (response.didCancel) return;
    if (response.errorCode === 'permission') {
      Alert.alert('Allow access to take meal photos', 'You can turn this on for Jota in Settings.', [
        { text: 'Not now', style: 'cancel' },
        { text: 'Open Settings', onPress: () => Linking.openSettings() },
      ]);
      return;
    }
    if (response.errorCode === 'camera_unavailable') {
      showToast('The camera isn’t available. Choose a photo instead.');
      return;
    }
    const uri = response.assets?.[0]?.uri;
    if (!uri) {
      showToast('We couldn’t open that photo. Try another one.');
      return;
    }
    startDraft(uri, date, surfaceFromLaunchSource(src));
  };

  const takePhoto = () => launchCamera({ ...PICKER_OPTIONS, saveToPhotos: false, cameraType: 'back' }, handlePick);
  const choosePhoto = () => launchImageLibrary({ ...PICKER_OPTIONS, selectionLimit: 1 }, handlePick);

  if (!draft) {
    return (
      <Screen edges={['bottom']}>
        <SheetHeader title="Log a Meal" onClose={() => closeLog(navigation)} />
        <EmptyState icon="camera" title="Snap your meal" message="We’ll estimate the protein. You review and edit everything before it’s logged.">
          <Button label="Take photo" icon="camera" variant="filled" onPress={takePhoto} testID="take-photo" />
          <Button label="Choose from library" icon="image" variant="secondary" onPress={choosePhoto} />
        </EmptyState>
        <AppText variant="caption" tone="tertiary" align="center" style={styles.privacy}>
          Photos are stored privately and used only to estimate this meal.
        </AppText>
      </Screen>
    );
  }

  const notFood = draft.status === 'failed' && draft.error === NOT_FOOD;
  const failed = draft.status === 'failed' && !notFood;
  const clarify = draft.status === 'clarify';
  const roughTotal = Math.round(draftTotal(draft.items));
  const enterManually = () => {
    abandonClarification();
    navigation.replace('QuickAdd', { date, src });
  };

  return (
    <Screen
      edges={['bottom']}
      keyboard={!busy}
      footer={
        busy ? undefined : notFood ? (
          <>
            <Button label="Try again" variant="filled" onPress={() => { discardDraft(); choosePhoto(); }} />
            <Button label="Enter protein manually" variant="ghost" onPress={() => { discardDraft(); navigation.replace('QuickAdd', { date, src }); }} />
          </>
        ) : clarify ? (
          <>
            <Button
              label="Re-estimate with details"
              variant="filled"
              disabled={!hasNewContext(draft)}
              onPress={startEstimate}
              testID="clarify-retry"
            />
            {draft.items.length ? (
              <Button label={`Use rough estimate · ${roughTotal}g`} variant="secondary" onPress={acceptRoughEstimate} />
            ) : null}
            <Button label="Enter protein manually" variant="ghost" onPress={enterManually} />
          </>
        ) : failed ? (
          <>
            <Button label="Try again" variant="filled" onPress={startEstimate} testID="retry-analysis" />
            <Button label="Enter protein manually" variant="ghost" onPress={() => { discardDraft(); navigation.replace('QuickAdd', { date, src }); }} />
          </>
        ) : (
          <Button label="Estimate protein" variant="filled" onPress={startEstimate} testID="estimate" />
        )
      }
    >
      <SheetHeader title="Log a Meal" onClose={close} />
      {draft.photoUri ? (
        <MealAnalysisLoading uri={draft.photoUri} analyzing={busy} onCancel={abandonKeepPhoto} />
      ) : null}

      {notFood ? (
        <Card style={styles.message}>
          <AppText variant="bodyStrong">We couldn’t spot food in this photo</AppText>
          <AppText variant="caption" tone="secondary">
            Try a clearer shot of the plate, or add the protein yourself. Your photo is still here.
          </AppText>
        </Card>
      ) : failed ? (
        <Card style={styles.message}>
          <View style={styles.row}>
            <Icon name="cloudOff" size={18} color={colors.textSecondary} />
            <AppText variant="bodyStrong">Couldn’t analyze this meal.</AppText>
          </View>
          <AppText variant="caption" tone="secondary">
            {draft.error === ANALYSIS_TIMEOUT
              ? 'This took too long. Please try again or enter your protein manually.'
              : 'Please try again or enter your protein manually.'}
          </AppText>
        </Card>
      ) : busy ? null : (
        <View style={styles.context}>
          {clarify ? (
            <Card style={styles.clarify} testID="clarification">
              <AppText variant="bodyStrong">{draft.clarificationQuestion}</AppText>
              <AppText variant="caption" tone="secondary">
                {draft.error ?? 'Add a quick detail below and we’ll re-estimate.'}
              </AppText>
            </Card>
          ) : (
            <AppText variant="bodyStrong">Anything the photo can’t show? (optional)</AppText>
          )}
          <TextInput
            value={draft.context}
            onChangeText={setDraftContext}
            editable={!busy}
            placeholder={clarify ? 'e.g. it’s paneer, about 150g' : 'e.g. 8 oz chicken, protein pasta, double meat'}
            placeholderTextColor={colors.textTertiary}
            style={styles.input}
            multiline
            maxLength={200}
            accessibilityLabel="Extra details about your meal"
          />
          <Button label="Use a different photo" variant="ghost" size="small" onPress={choosePhoto} disabled={busy} />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  privacy: { marginTop: spacing.md, paddingHorizontal: spacing.xl },
  message: { marginTop: spacing.lg, gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  context: { marginTop: spacing.lg, gap: spacing.sm },
  clarify: { gap: spacing.xs },
  input: {
    ...typography.body,
    color: colors.text,
    backgroundColor: colors.surface,
    borderRadius: radii.md,
    padding: spacing.md,
    minHeight: 80,
    textAlignVertical: 'top',
  },
});
