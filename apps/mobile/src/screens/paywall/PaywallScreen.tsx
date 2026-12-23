import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Pressable, StyleSheet, View } from 'react-native';
import { analytics } from '../../analytics';
import { AppText, Button, Icon, Screen, showToast, type IconName } from '../../components';
import { Wordmark } from '../../components/Brand';
import { appConfig } from '../../config';
import { syncTrialEndReminder } from '../../services/notifications/reminders';
import { applySubscriptionStatus, subscriptions, type PaywallPackage } from '../../services/subscriptions';
import { getState, LOCAL_USER_ID, setState, useAppStore } from '../../state/appStore';
import { colors, radii, spacing } from '../../theme';

const FEATURES: { icon: IconName; lead: string; rest: string }[] = [
  { icon: 'today', lead: 'Twin Lock Screen rings', rest: 'for protein & calories' },
  { icon: 'camera', lead: 'AI meal camera', rest: 'with instant editable estimates' },
  { icon: 'bolt', lead: '1-tap recents & streaks', rest: 'built for consistency' },
];

type LoadState = 'loading' | 'ready' | 'error';

/** Computes whole-number annual savings vs. paying monthly for 12 months (e.g. 50 for $29.99 vs $4.99/mo). */
export function computeAnnualSavingsPercent(packages: readonly PaywallPackage[]): number | null {
  const annual = packages.find(p => p.period === 'annual');
  const monthly = packages.find(p => p.period === 'monthly');
  if (!annual?.price || !monthly?.price || annual.price <= 0 || monthly.price <= 0) return null;
  const yearlyAtMonthly = monthly.price * 12;
  if (yearlyAtMonthly <= annual.price) return null;
  const pct = Math.round((1 - annual.price / yearlyAtMonthly) * 100);
  return pct >= 5 ? pct : null;
}

/** Formats a StoreKit intro offer like "2 weeks free" into "Start 2-Week Free Trial". */
export function formatTrialCta(introOffer: string | null): string {
  if (!introOffer) return 'Continue';
  const match = introOffer.match(/^(\d+)\s+(day|week|month|year)s?\s+free$/i);
  if (match) {
    const count = match[1];
    const unit = match[2]!.charAt(0).toUpperCase() + match[2]!.slice(1).toLowerCase();
    return `Start ${count}-${unit} Free Trial`;
  }
  return 'Start Free Trial';
}

export function PaywallScreen() {
  const expired = useAppStore(s => !!s.subscription?.hasExpired);
  const [packages, setPackages] = useState<PaywallPackage[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [load, setLoad] = useState<LoadState>('loading');
  const [busy, setBusy] = useState<'purchase' | 'restore' | null>(null);

  const loadPackages = useCallback(async () => {
    setLoad('loading');
    try {
      const { userId } = getState();
      await subscriptions.configure(userId === LOCAL_USER_ID ? '' : userId);
      const found = await subscriptions.getPackages();
      setPackages(found);
      setSelectedId(found[0]?.id ?? null);
      setLoad(found.length ? 'ready' : 'error');
    } catch {
      setLoad('error');
    }
  }, []);

  useEffect(() => {
    analytics.track('paywall_viewed', { expired, variant: 'dark_editorial_v5' });
    void loadPackages();
  }, [loadPackages, expired]);

  const selected = packages.find(p => p.id === selectedId) ?? null;
  // Lapsed subscribers are generally not eligible for another introductory offer.
  const intro = !expired ? selected?.introOffer ?? null : null;
  const anyTrialEligible = !expired && packages.some(p => !!p.introOffer);
  const savingsPct = useMemo(() => computeAnnualSavingsPercent(packages), [packages]);

  const purchase = async () => {
    if (!selected) return;
    setBusy('purchase');
    try {
      const result = await subscriptions.purchase(selected.id);
      applySubscriptionStatus(result.status);
      if (!result.cancelled && result.status.isActive && result.status.isTrial) {
        void syncTrialEndReminder(result.status, { requestIfUndetermined: true });
      }
    } catch (error) {
      Alert.alert('Purchase didn’t go through', error instanceof Error ? error.message : 'Please try again.');
    } finally {
      setBusy(null);
    }
  };

  const restore = async () => {
    setBusy('restore');
    try {
      const status = await subscriptions.restore();
      applySubscriptionStatus(status);
      analytics.track('purchases_restored', { active: !!status?.isActive });
      if (!status?.isActive) showToast('No active subscription found for this Apple ID.');
    } catch {
      Alert.alert('Restore failed', 'Please check your connection and try again.');
    } finally {
      setBusy(null);
    }
  };

  const terms = selected
    ? intro
      ? `${intro}, then ${selected.priceString}/${selected.period === 'annual' ? 'year' : 'month'}${
          selected.period === 'annual' && selected.pricePerMonthString ? ` (${selected.pricePerMonthString}/mo)` : ''
        }. We’ll remind you before it ends. Cancel anytime in Settings.`
      : `${selected.priceString}/${selected.period === 'annual' ? 'year' : 'month'}. Renews automatically. Cancel anytime in Settings.`
    : '';

  return (
    <Screen
      tone="hero"
      testID="paywall-screen"
      footer={
        <>
          <View style={styles.reassureRow}>
            <Icon name="check" size={14} color={colors.lime} strokeWidth={2.8} />
            <AppText variant="captionStrong" tone="lime" testID="paywall-reassurance">
              {intro ? 'No payment due now · Cancel anytime' : 'Everything you logged is safe · Cancel anytime'}
            </AppText>
          </View>
          <Button
            label={formatTrialCta(intro)}
            variant="onDark"
            onPress={purchase}
            loading={busy === 'purchase'}
            disabled={!selected || !!busy}
            testID="paywall-purchase"
          />
          {terms ? (
            <AppText variant="caption" tone="onHeroMuted" align="center" style={styles.terms} testID="paywall-terms">
              {terms}
            </AppText>
          ) : null}
          <View style={styles.links}>
            <Pressable accessibilityRole="button" onPress={restore} disabled={!!busy} hitSlop={8}>
              <AppText variant="captionStrong" tone="onHeroMuted">
                {busy === 'restore' ? 'Restoring…' : 'Restore purchases'}
              </AppText>
            </Pressable>
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(appConfig.termsUrl)} hitSlop={8}>
              <AppText variant="caption" tone="onHeroMuted" style={styles.linkMuted}>
                Terms
              </AppText>
            </Pressable>
            <Pressable accessibilityRole="link" onPress={() => Linking.openURL(appConfig.privacyUrl)} hitSlop={8}>
              <AppText variant="caption" tone="onHeroMuted" style={styles.linkMuted}>
                Privacy
              </AppText>
            </Pressable>
          </View>
          {__DEV__ ? (
            <Pressable
              accessibilityRole="button"
              onPress={() => setState(s => ({ flags: { ...s.flags, devBypassPaywall: true } }))}
              style={styles.devBypass}
            >
              <AppText variant="caption" tone="onHeroMuted" align="center">
                Skip paywall (dev only)
              </AppText>
            </Pressable>
          ) : null}
        </>
      }
    >
      <View style={styles.header}>
        <Wordmark inverted />
      </View>

      <AppText variant="title" tone="onHero" accessibilityRole="header" style={styles.title} testID="paywall-headline">
        {expired ? (
          <>
            Welcome back.{' '}
            <AppText variant="title" tone="lime">
              Your logs are safe and waiting.
            </AppText>
          </>
        ) : (
          <>
            Hit your protein every day{' '}
            <AppText variant="title" tone="lime">
              without tracking your entire diet.
            </AppText>
          </>
        )}
      </AppText>

      <View style={styles.quoteCard} accessible accessibilityLabel="Member review, 5 out of 5 stars">
        <AppText style={styles.stars} accessibilityElementsHidden>
          ★★★★★
        </AppText>
        <AppText variant="body" tone="onHero" style={styles.quoteText}>
          “The Lock Screen ring + 1-tap shake button is genius. First nutrition app I’ve actually stuck with past week two.”
        </AppText>
        <AppText variant="caption" tone="onHeroMuted" style={styles.quoteAuthor}>
          Early Beta Member · 19-day streak
        </AppText>
      </View>

      <View style={styles.features}>
        {FEATURES.map(item => (
          <View key={item.lead} style={styles.featureRow}>
            <View style={styles.featureIcon}>
              <Icon name={item.icon} size={16} color={colors.lime} strokeWidth={2.2} />
            </View>
            <AppText variant="body" tone="onHero" style={styles.flex}>
              <AppText variant="bodyStrong" tone="onHero">
                {item.lead}
              </AppText>{' '}
              <AppText variant="body" tone="onHeroMuted">
                {item.rest}
              </AppText>
            </AppText>
          </View>
        ))}
      </View>

      {anyTrialEligible ? (
        <View style={styles.reminderBanner} testID="paywall-trial-reminder">
          <Icon name="bell" size={16} color={colors.lime} strokeWidth={2.2} />
          <AppText variant="captionStrong" tone="lime" style={styles.flex}>
            We’ll remind you 2 days before your free trial ends.
          </AppText>
        </View>
      ) : null}

      {load === 'loading' ? (
        <ActivityIndicator color={colors.lime} style={styles.loading} />
      ) : load === 'error' ? (
        <View style={styles.error}>
          <AppText variant="bodyStrong" tone="onHero" align="center">
            Plans couldn’t load
          </AppText>
          <AppText variant="caption" tone="onHeroMuted" align="center">
            Check your connection and try again.
          </AppText>
          <Button label="Try again" variant="onDark" size="medium" onPress={() => void loadPackages()} />
        </View>
      ) : (
        <View style={styles.plans} accessibilityRole="radiogroup">
          {packages.map(pkg => {
            const isSelected = pkg.id === selectedId;
            const pkgIntro = !expired ? pkg.introOffer : null;
            const isAnnual = pkg.period === 'annual';
            const badgeLabel = isAnnual && packages.length > 1 ? (savingsPct ? `Save ${savingsPct}%` : 'Best value') : null;
            const subtitle = pkgIntro
              ? `${pkgIntro}, then ${pkg.priceString}/${isAnnual ? 'year' : 'month'}`
              : isAnnual
                ? `${pkg.priceString} billed yearly`
                : 'Flexible · billed monthly';
            const rightPrimary = isAnnual && pkg.pricePerMonthString ? pkg.pricePerMonthString : pkg.priceString;

            return (
              <Pressable
                key={pkg.id}
                onPress={() => setSelectedId(pkg.id)}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSelected }}
                testID={`paywall-plan-${pkg.period}`}
                style={({ pressed }) => [styles.plan, isSelected && styles.planSelected, pressed && styles.planPressed]}
              >
                <View style={[styles.radio, isSelected && styles.radioOn]}>
                  {isSelected ? <View style={styles.radioDot} /> : null}
                </View>
                <View style={styles.flex}>
                  <View style={styles.planTitleRow}>
                    <AppText variant="bodyStrong" tone="onHero">
                      {pkg.title}
                    </AppText>
                    {badgeLabel ? (
                      <View style={styles.badge}>
                        <AppText variant="eyebrow" style={styles.badgeText}>
                          {badgeLabel}
                        </AppText>
                      </View>
                    ) : null}
                  </View>
                  <AppText variant="caption" tone="onHeroMuted" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>
                    {subtitle}
                  </AppText>
                </View>
                <View style={styles.planPriceCol}>
                  <AppText variant="bodyStrong" tone="onHero" style={styles.tabular}>
                    {rightPrimary}
                  </AppText>
                  <AppText variant="caption" tone="onHeroMuted" style={styles.perMonthLabel}>
                    per month
                  </AppText>
                </View>
              </Pressable>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tabular: { fontVariant: ['tabular-nums'] },
  header: { paddingTop: spacing.md },
  title: { marginTop: spacing.lg, fontSize: 28, lineHeight: 33 },
  quoteCard: {
    marginTop: spacing.lg,
    backgroundColor: colors.heroSurface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.09)',
    padding: spacing.md + 2,
    gap: spacing.xs,
  },
  stars: {
    color: colors.calorieHero,
    fontSize: 13,
    lineHeight: 16,
    letterSpacing: 1.5,
  },
  quoteText: { fontSize: 14, lineHeight: 20 },
  quoteAuthor: { opacity: 0.78, marginTop: 2 },
  features: { gap: spacing.md, marginTop: spacing.lg },
  featureRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  featureIcon: {
    width: 32,
    height: 32,
    borderRadius: radii.sm,
    backgroundColor: 'rgba(183, 236, 146, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderBanner: {
    marginTop: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radii.md,
    backgroundColor: 'rgba(183, 236, 146, 0.11)',
    borderWidth: 1,
    borderColor: 'rgba(183, 236, 146, 0.26)',
  },
  loading: { marginTop: spacing.xxl },
  error: { marginTop: spacing.xl, gap: spacing.sm },
  plans: { gap: spacing.sm + 2, marginTop: spacing.lg },
  plan: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md + 2,
    paddingVertical: spacing.md + 2,
    borderRadius: radii.lg,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    backgroundColor: colors.heroSurface,
  },
  planSelected: {
    borderColor: colors.lime,
    backgroundColor: '#235B49',
  },
  planPressed: { opacity: 0.9 },
  planTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  badge: {
    backgroundColor: colors.lime,
    borderRadius: radii.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
  },
  badgeText: {
    color: colors.textOnLime,
    fontSize: 10,
    lineHeight: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  planPriceCol: { alignItems: 'flex-end' },
  perMonthLabel: { fontSize: 11, lineHeight: 14, opacity: 0.85 },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: 'rgba(210, 229, 217, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.lime },
  radioDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.lime },
  reassureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  terms: { fontSize: 11.5, lineHeight: 16, opacity: 0.82 },
  links: { flexDirection: 'row', justifyContent: 'center', gap: spacing.xl, paddingTop: 2 },
  linkMuted: { opacity: 0.78 },
  devBypass: { paddingVertical: spacing.xs, opacity: 0.75 },
});
