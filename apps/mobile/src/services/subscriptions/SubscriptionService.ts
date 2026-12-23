import type { SubscriptionSnapshot } from '../../types/models';

export type PlanPeriod = 'annual' | 'monthly' | 'other';

export interface PaywallPackage {
  id: string;
  period: PlanPeriod;
  title: string;
  /** Localized store price, e.g. "$29.99". Never hard-coded. */
  priceString: string;
  /** Raw numeric store price in the user's currency, for computing annual savings %. */
  price?: number;
  /** e.g. "$2.50/mo" for annual plans when derivable. */
  pricePerMonthString: string | null;
  /** e.g. "2 weeks free" from the store's introductory offer. */
  introOffer: string | null;
}

export interface PurchaseResult {
  status: SubscriptionSnapshot;
  cancelled: boolean;
}

/** Vendor-neutral billing contract; RevenueCat is the default adapter. */
export interface SubscriptionService {
  isConfigured(): boolean;
  configure(appUserId: string): Promise<void>;
  logIn(appUserId: string): Promise<SubscriptionSnapshot | null>;
  getStatus(): Promise<SubscriptionSnapshot | null>;
  getPackages(): Promise<PaywallPackage[]>;
  purchase(packageId: string): Promise<PurchaseResult>;
  restore(): Promise<SubscriptionSnapshot | null>;
  onStatusChange(listener: (status: SubscriptionSnapshot) => void): () => void;
  manageSubscriptionsUrl(): string;
}
