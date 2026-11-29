/**
 * Billing Product Configuration — the ONLY place where Google Play SKU strings live.
 *
 * Product ID: konutakip_premium_aylik
 * Base Plan ID: premium-aylik
 *
 * To verify: Google Play Console → Your app → Monetize → Subscriptions
 */

// Google Play Monthly Subscription ID
export const MONTHLY_PRODUCT_ID = "konutakip_premium_aylik" as const;

// Google Play base plan ID for the monthly subscription.
export const MONTHLY_BASE_PLAN_ID = "premium-aylik" as const;

export type AdFreeBillingMode = "local" | "server";

export const AD_FREE_BILLING_MODE: AdFreeBillingMode =
  process.env.EXPO_PUBLIC_AD_FREE_BILLING_MODE === "local"
    ? "local"
    : "server";
