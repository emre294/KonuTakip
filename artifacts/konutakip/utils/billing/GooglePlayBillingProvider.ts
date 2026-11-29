import { BACKEND_URL } from "@/constants/backend";
import { AD_FREE_BASE_PLAN_ID, AD_FREE_PRODUCT_ID, LEGACY_AD_FREE_PRODUCT_ID } from "@/constants/ads";
import { verifyAdFreePurchase } from "./verification/PurchaseVerifier";
import { verifyLocalAdFreePurchase } from "./verification/LocalPurchaseVerifier";
import { AD_FREE_BILLING_MODE } from "./config";
/**
 * GooglePlayBillingProvider — production Google Play Billing implementation.
 *
 * Uses react-native-iap (v15+) which wraps the official Google Play Billing
 * Library. All IAP calls are Android-only; the provider is a no-op on other
 * platforms.
 *
 * Responsibilities:
 *  - Connection lifecycle (connect / disconnect / auto-reconnect)
 *  - Product fetching with real prices from Google Play
 *  - Purchase flow: initiate → listen → verify → acknowledge → callback
 *  - Restore flow: query active subscriptions → callback
 *  - Pending purchase support (e.g. cash payments, parental approval)
 *  - Error mapping to BillingErrorCode
 *
 * Do NOT import React or use hooks here — this is a plain class.
 */

import { Platform } from "react-native";
import {
  initConnection,
  endConnection,
  fetchProducts,
  requestPurchase,
  purchaseUpdatedListener,
  purchaseErrorListener,
  finishTransaction,
  getAvailablePurchases,
  getActiveSubscriptions,
  ErrorCode,
} from "react-native-iap";
import type { Purchase } from "react-native-iap";

import { MONTHLY_BASE_PLAN_ID } from "./config";
import {
  PRODUCT_IDS,
  ALL_PRODUCT_IDS,
  type ProductId,
  type BillingProduct,
  type BillingPurchase,
  type BillingError,
  type BillingErrorCode,
  type IBillingService,
  type BillingCallbacks,
} from "./types";
import { BillingLogger } from "./BillingLogger";
import { verifyPurchase } from "./verification/PurchaseVerifier";

// ─── Constants ────────────────────────────────────────────────────────────────

const MAX_RECONNECT_ATTEMPTS = 5;
const RECONNECT_BASE_DELAY_MS = 2_000;

// ─── Helpers ──────────────────────────────────────────────────────────────────

function mapErrorCode(code: ErrorCode | string): BillingErrorCode {
  switch (code) {
    case ErrorCode.BillingUnavailable:
    case ErrorCode.IapNotAvailable:
    case ErrorCode.FeatureNotSupported:
      return "unavailable";
    case ErrorCode.UserCancelled:
      return "cancelled";
    case ErrorCode.AlreadyOwned:
      return "already_owned";
    case ErrorCode.NetworkError:
      return "network_error";
    case ErrorCode.Pending:
    case ErrorCode.DeferredPayment:
      return "pending";
    case ErrorCode.ServiceDisconnected:
    case ErrorCode.ConnectionClosed:
    case ErrorCode.NotPrepared:
      return "not_connected";
    default:
      return "unknown";
  }
}

function mapIapPurchase(purchase: Purchase): BillingPurchase | null {
  if (!purchase.purchaseToken || !purchase.productId) return null;
  return {
    productId: purchase.productId,
    purchaseToken: purchase.purchaseToken,
    transactionId:
      // PurchaseAndroid has transactionId; PurchaseCommon falls back to id
      (purchase as { transactionId?: string }).transactionId ??
      (purchase as { id?: string }).id ??
      "",
    purchaseTime: purchase.transactionDate,
    purchaseState:
      purchase.purchaseState === "purchased"
        ? "purchased"
        : purchase.purchaseState === "pending"
          ? "pending"
          : "unknown",
    isAcknowledged:
      (purchase as { isAcknowledgedAndroid?: boolean }).isAcknowledgedAndroid ??
      false,
  };
}

/** Extract the formatted display price from an Android subscription product. */
function extractPrice(product: Record<string, unknown>): string {
  // Try cross-platform subscriptionOffers first (react-native-iap v15+)
  const offers = product.subscriptionOffers as Array<{ displayPrice?: string }> | undefined;
  const offerPrice = offers?.[0]?.displayPrice;
  if (offerPrice) return offerPrice;

  // Fallback: legacy Android offer details
  const legacyOffers = product.subscriptionOfferDetailsAndroid as
    | Array<{ pricingPhases?: { pricingPhaseList?: Array<{ formattedPrice?: string }> } }>
    | undefined;
  return legacyOffers?.[0]?.pricingPhases?.pricingPhaseList?.[0]?.formattedPrice ?? "—";
}

function getAndroidSubscriptionOffer(
  product: Record<string, unknown>,
): { offerToken: string; displayPrice?: string } | null {
  const offers = product.subscriptionOffers as
    | Array<{
        basePlanIdAndroid?: string | null;
        offerTokenAndroid?: string | null;
        displayPrice?: string;
      }>
    | undefined;
  const offer = offers?.find(
    (candidate) =>
      candidate.basePlanIdAndroid === MONTHLY_BASE_PLAN_ID &&
      Boolean(candidate.offerTokenAndroid),
  );
  if (offer?.offerTokenAndroid) {
    return {
      offerToken: offer.offerTokenAndroid,
      displayPrice: offer.displayPrice,
    };
  }

  const legacyOffers = product.subscriptionOfferDetailsAndroid as
    | Array<{
        basePlanId?: string;
        offerToken?: string;
        pricingPhases?: {
          pricingPhaseList?: Array<{ formattedPrice?: string }>;
        };
      }>
    | undefined;
  const legacyOffer = legacyOffers?.find(
    (candidate) =>
      candidate.basePlanId === MONTHLY_BASE_PLAN_ID &&
      Boolean(candidate.offerToken),
  );
  if (legacyOffer?.offerToken) {
    return {
      offerToken: legacyOffer.offerToken,
      displayPrice:
        legacyOffer.pricingPhases?.pricingPhaseList?.[0]?.formattedPrice,
    };
  }

  return null;
}

/** Extract the offer token required for requestPurchase on Android. */
function extractOfferToken(product: Record<string, unknown>): string | null {
  return getAndroidSubscriptionOffer(product)?.offerToken ?? null;
}

// ─── Provider ─────────────────────────────────────────────────────────────────

export class GooglePlayBillingProvider implements IBillingService {
  // ── Connection state ────────────────────────────────────────────────────────
  private _connected = false;
  private _reconnectAttempts = 0;
  private _reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  // ── IAP listeners ───────────────────────────────────────────────────────────
  private _purchaseListener: { remove: () => void } | null = null;
  private _errorListener: { remove: () => void } | null = null;

  // ── External callbacks (set by BillingContext) ──────────────────────────────
  private _callbacks: BillingCallbacks | null = null;

  // ── Public API ──────────────────────────────────────────────────────────────

  /**
   * Register callbacks before calling initialize().
   * BillingContext calls this once on mount with the appropriate handlers.
   */
  setCallbacks(callbacks: BillingCallbacks): void {
    this._callbacks = callbacks;
  }

  async isBillingAvailable(): Promise<boolean> {
    if (Platform.OS !== "android") return false;
    try {
      await initConnection();
      return true;
    } catch {
      return false;
    }
  }

  /** Initialize billing: connect + set up listeners. */
  async initialize(): Promise<void> {
    await this.connect();
  }

  /** Connect to Google Play Billing. Idempotent. */
  async connect(): Promise<void> {
    if (this._connected) return;
    if (Platform.OS !== "android") {
      BillingLogger.log("Billing skipped (non-Android platform)");
      return;
    }
    try {
      await initConnection();
      this._connected = true;
      this._reconnectAttempts = 0;
      BillingLogger.event("Connected");
      this._callbacks?.onConnectionChange(true);
      this._setupListeners();
    } catch (err) {
      BillingLogger.error("Connection failed", err);
      this._connected = false;
      this._callbacks?.onConnectionChange(false);
      throw err;
    }
  }

  /** Disconnect from Google Play Billing and clean up listeners. */
  async disconnect(): Promise<void> {
    this._clearListeners();
    this._clearReconnectTimer();
    if (!this._connected) return;
    try {
      await endConnection();
    } catch {
      // Non-fatal — already disconnecting
    }
    this._connected = false;
    BillingLogger.event("Disconnected");
  }

  /**
   * Fetch subscription products with real prices from Google Play.
   * Returns an empty array when billing is unavailable or products not found.
   */
  async queryProducts(): Promise<BillingProduct[]> {
    if (!this._connected) {
      BillingLogger.warn("queryProducts: not connected");
      return [];
    }
    try {
      const results = await fetchProducts({
        skus: ALL_PRODUCT_IDS,
        type: "subs",
      });
      if (!results || results.length === 0) {
        BillingLogger.warn("No Google Play subscription products returned", {
          productIds: ALL_PRODUCT_IDS,
          basePlanId: MONTHLY_BASE_PLAN_ID,
        });
        return [];
      }

      const products: BillingProduct[] = [];
      for (const item of results) {
        const raw = item as unknown as Record<string, unknown>;
        // Only process Android subscriptions
        if (raw.platform !== "android" || raw.type !== "subs") {
          continue;
        }
        const productId = (raw.id ?? raw.productId) as string;

        if (!ALL_PRODUCT_IDS.includes(productId as ProductId)) continue;

        products.push({
          productId: productId as ProductId,
          title: (raw.title ?? raw.nameAndroid ?? productId) as string,
          description: (raw.description ?? "") as string,
        localizedPrice:
          getAndroidSubscriptionOffer(raw)?.displayPrice ?? extractPrice(raw),
          currency: (raw.currency ?? "") as string,
          offerToken: extractOfferToken(raw),
          type: "monthly",
        });
      }

      BillingLogger.log(
        "Products fetched",
        products.map((p) => `${p.productId}: ${p.localizedPrice}`)
      );
      if (products.length === 0) {
        BillingLogger.warn("Configured Google Play product was not found", {
          productIds: ALL_PRODUCT_IDS,
          basePlanId: MONTHLY_BASE_PLAN_ID,
        });
      }
      return products;
    } catch (err) {
      BillingLogger.error("queryProducts failed", err);
      return [];
    }
  }

  /** Initiate the monthly subscription purchase flow. */
  async purchaseMonthlySubscription(): Promise<void> {
    return this._purchase(PRODUCT_IDS.MONTHLY);
  }

  /**
   * Query all purchases made by the user.
   * Used for debugging and manual status checks.
   */
  async queryPurchases(): Promise<BillingPurchase[]> {
    try {
      const purchases = await getAvailablePurchases();
      return purchases.flatMap((p) => {
        const mapped = mapIapPurchase(p);
        return mapped ? [mapped] : [];
      });
    } catch (err) {
      BillingLogger.error("queryPurchases failed", err);
      return [];
    }
  }

  /**
   * Lightweight check: returns true when the user has at least one active
   * Google Play subscription for any of the known product IDs.
   *
   * Used by BillingContext for periodic expiry checks on app foreground.
   * Does NOT trigger the full restore flow or call any callbacks.
   *
   * Returns false (not true) on any error — network issues, connection drops,
   * offline state — so callers must never revoke premium based on a false return
   * value caused by an exception. The catch in BillingContext provides an
   * additional safety net.
   */
  async checkActiveSubscription(): Promise<boolean> {
    if (!this._connected) return false;
    try {
      const active = await getActiveSubscriptions(ALL_PRODUCT_IDS);
      return active.length > 0;
    } catch {
      // Treat any error as "unknown" — never revoke on uncertainty.
      return false;
    }
  }

  /**
   * Restore purchases for the current Google account.
   * Checks active subscriptions first, falls back to available purchases.
   * Returns true when an active entitlement is found and restored.
   */
  private adFreeOfferToken: string | undefined;
  private adFreeCheckoutStartedAt: number | null = null;
  private adFreeUpdateVersion = 0;
  private adFreeValidation = new Map<string, ReturnType<typeof verifyAdFreePurchase>>();

  async queryAdFreePrice(): Promise<string | null> {
    this.adFreeOfferToken = undefined;
    if (!this._connected) return null;
    const products = await fetchProducts({ skus: [AD_FREE_PRODUCT_ID], type: "subs" });
    const product = products?.find((item) => item.id === AD_FREE_PRODUCT_ID);
    if (!product || product.platform !== "android") return null;
    const offer = product.subscriptionOfferDetailsAndroid?.find((item) =>
      item.basePlanId === AD_FREE_BASE_PLAN_ID && !item.offerId && !item.installmentPlanDetails
    );
    const phase = offer?.pricingPhases.pricingPhaseList.find((item) =>
      item.billingPeriod === "P1M" && item.recurrenceMode === 1
    );
    if (!phase?.formattedPrice || !offer?.offerToken) return null;
    this.adFreeOfferToken = offer.offerToken;
    return phase.formattedPrice;
  }

  async purchaseAdFree(): Promise<void> {
    if (this.adFreeCheckoutStartedAt !== null && Date.now() - this.adFreeCheckoutStartedAt < 15 * 60_000) return;
    const price = await this.queryAdFreePrice();
    const offerToken = this.adFreeOfferToken;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    try {
      if (!this._connected || !price || !offerToken) {
        throw new Error("Google Play abonelik planı şu anda kullanılamıyor.");
      }

      if (AD_FREE_BILLING_MODE === "server") {
        const response = await fetch(`${BACKEND_URL}/api/billing/ad-free/status`, { signal: controller.signal });
        if (!response.ok || (await response.json()).available !== true) {
          throw new Error("Abonelik doğrulaması şu anda kullanılamıyor.");
        }
      }
      this.adFreeCheckoutStartedAt = Date.now();
      await requestPurchase({
        request: { google: { skus: [AD_FREE_PRODUCT_ID], subscriptionOffers: [{ sku: AD_FREE_PRODUCT_ID, offerToken }] } },
        type: "subs",
      });
    } catch (error) {
      this.adFreeCheckoutStartedAt = null;
      throw error;
    } finally {
      clearTimeout(timer);
    }
  }

  async restoreAdFree(): Promise<boolean> {
    if (!this._connected) throw new Error("Google Play bağlantısı kurulamadı.");
    const version = this.adFreeUpdateVersion;
    const purchases = (await getAvailablePurchases()).filter((purchase) =>
      (purchase.productId === AD_FREE_PRODUCT_ID || purchase.productId === LEGACY_AD_FREE_PRODUCT_ID)
      && purchase.purchaseState === "purchased"
    );
    let transientFailure: unknown;
    for (const purchase of purchases.sort((a, b) =>
      Number(b.productId === AD_FREE_PRODUCT_ID) - Number(a.productId === AD_FREE_PRODUCT_ID) || b.transactionDate - a.transactionDate
    )) {
      try {
        const entitlement = await this.processAdFree(purchase);
        if (!entitlement) continue;
        if (version === this.adFreeUpdateVersion) this._callbacks?.onAdFreeChange?.(entitlement);
        return true;
      } catch (error) {
        transientFailure = error;
      }
    }
    if (transientFailure) throw transientFailure;
    if (version === this.adFreeUpdateVersion) this._callbacks?.onAdFreeChange?.(null);
    return false;
  }

  private async processAdFree(purchase: Purchase) {
    const mapped = mapIapPurchase(purchase);
    if (!mapped?.purchaseToken) return null;
    const token = mapped.purchaseToken;
    let pending = this.adFreeValidation.get(token);
    if (!pending) {
      pending = (async () => {
        const entitlement = AD_FREE_BILLING_MODE === "local"
          ? await verifyLocalAdFreePurchase(purchase)
          : await verifyAdFreePurchase(token, purchase.productId === LEGACY_AD_FREE_PRODUCT_ID);
        if (entitlement && (AD_FREE_BILLING_MODE === "local" || purchase.productId === LEGACY_AD_FREE_PRODUCT_ID) && !mapped.isAcknowledged) {
          await finishTransaction({ purchase, isConsumable: false });
        }
        return entitlement;
      })().finally(() => this.adFreeValidation.delete(token));
      this.adFreeValidation.set(token, pending);
    }
    return pending;
  }

  async restorePurchases(): Promise<boolean> {
    if (!this._connected) {
      try {
        await this.connect();
      } catch {
        return false;
      }
    }

    try {
      const available = await getAvailablePurchases();
      for (const purchase of [...available].sort((a, b) => b.transactionDate - a.transactionDate)) {
        const mapped = mapIapPurchase(purchase);
        if (!mapped || mapped.purchaseState !== "purchased" || !ALL_PRODUCT_IDS.includes(mapped.productId as ProductId)) continue;

        if (!mapped.isAcknowledged) {
          const verification = await verifyPurchase(mapped);
          if (!verification.isValid) {
            this._callbacks?.onPurchaseError({
              code: "unknown",
              message: verification.error ?? "Satın alma doğrulanamadı.",
            });
            continue;
          }
          await finishTransaction({ purchase, isConsumable: false });
        }
        await this._callbacks?.onPurchaseSuccess(mapped);
        return true;
      }

      const active = await getActiveSubscriptions(ALL_PRODUCT_IDS);
      for (const sub of active) {
        const token = sub.purchaseToken ?? sub.purchaseTokenAndroid;
        if (sub.isActive === false || !token) continue;
        await this._callbacks?.onPurchaseSuccess({
          productId: sub.productId,
          purchaseToken: token,
          transactionId: sub.transactionId,
          purchaseTime: sub.transactionDate,
          purchaseState: "purchased",
          isAcknowledged: true,
        });
        return true;
      }

      return false;
    } catch (err) {
      BillingLogger.error("restorePurchases failed", err instanceof Error ? err.name : undefined);
      return false;
    }
  }

  // ── Private helpers ─────────────────────────────────────────────────────────

  private async _purchase(productId: ProductId): Promise<void> {
    if (!this._connected) {
      const err: BillingError = {
        code: "not_connected",
        message: "Ödeme sistemi bağlı değil. Lütfen tekrar deneyin.",
      };
      this._callbacks?.onPurchaseError(err);
      return;
    }

    // Resolve the offer token for this product
    let offerToken: string | null = null;
    try {
      const products = await this.queryProducts();
      offerToken = products.find((p) => p.productId === productId)?.offerToken ?? null;
    } catch {
      // The product was already loaded during initialization. This is only a
      // defensive fallback for a transient re-query failure.
    }

    if (!offerToken) {
      const error: BillingError = {
        code: "no_products",
        message:
          "Google Play aboneliği bulunamadı. Ürünün premium-aylik base planı ile yayınlandığını kontrol edin.",
      };
      BillingLogger.error("Subscription offer token missing", {
        productId,
        basePlanId: MONTHLY_BASE_PLAN_ID,
      });
      this._callbacks?.onPurchaseError(error);
      return;
    }

    BillingLogger.log("Initiating purchase", { productId, offerToken });

    try {
      await requestPurchase({
        request: {
          // Use 'google' (current) instead of deprecated 'android'
          google: {
            skus: [productId],
            ...(offerToken
              ? { subscriptionOffers: [{ sku: productId, offerToken }] }
              : {}),
          },
        },
        type: "subs",
      });
      // Purchase result is delivered via purchaseUpdatedListener — not here.
    } catch (err) {
      // requestPurchase may throw synchronously before the error listener fires.
      BillingLogger.error("requestPurchase threw synchronously", err);
      const error = err as {
        code?: string;
        message?: string;
        debugMessage?: string;
      };
      const code = mapErrorCode(error.code ?? "unknown");
      if (code !== "cancelled") {
        this._callbacks?.onPurchaseError({
          code,
          message: error.message ?? "Satın alma başlatılamadı.",
          debugMessage: error.debugMessage,
        });
      }
    }
  }

  private _setupListeners(): void {
    this._clearListeners();

    // ── Purchase update listener ─────────────────────────────────────────────
    this._purchaseListener = purchaseUpdatedListener(
      async (purchase: Purchase) => {
        BillingLogger.event("PurchaseUpdated", {
          productId: purchase.productId,
          state: purchase.purchaseState,
        });

        const mapped = mapIapPurchase(purchase);
        if (!mapped) {
          BillingLogger.warn("Could not map purchase", purchase.productId);
          return;
        }

        const isAdFree = mapped.productId === AD_FREE_PRODUCT_ID || mapped.productId === LEGACY_AD_FREE_PRODUCT_ID;
        const checkoutStartedAt = this.adFreeCheckoutStartedAt;
        if (isAdFree) this.adFreeCheckoutStartedAt = null;

        // Pending purchase (e.g. cash payment, parental approval)
        if (mapped.purchaseState === "pending") {
          BillingLogger.event("PurchasePending", mapped.productId);
          this._callbacks?.onPurchasePending(mapped);
          return;
        }

        if (mapped.purchaseState !== "purchased") {
          BillingLogger.warn("Unexpected purchase state", mapped.purchaseState);
          return;
        }

        try {
          if (isAdFree) {
            const entitlement = await this.processAdFree(purchase);
            if (!entitlement) throw new Error("Reklamsız satın alma doğrulanamadı.");
            const newPurchase = (entitlement.kind === "subscription" || entitlement.kind === "localSubscription") && checkoutStartedAt !== null
              && Date.parse(entitlement.startedAt ?? "") >= checkoutStartedAt - 60_000
              && Date.now() - checkoutStartedAt < 15 * 60_000;
            this.adFreeUpdateVersion += 1;
            this._callbacks?.onAdFreeChange?.(entitlement, newPurchase);
            return;
          }

          // 1. Verify purchase
          const verification = await verifyPurchase(mapped);
          if (!verification.isValid) {
            BillingLogger.error("Verification failed", verification.error);
            this._callbacks?.onPurchaseError({
              code: "unknown",
              message: verification.error ?? "Satın alma doğrulanamadı.",
            });
            return;
          }

          // 2. Acknowledge — required within 3 days or Google auto-refunds
          await finishTransaction({ purchase, isConsumable: false });
          BillingLogger.event("PurchaseAcknowledged", mapped.productId);

          // 3. Update premium status via callback
          await this._callbacks?.onPurchaseSuccess(mapped);
          BillingLogger.event("PremiumGranted", mapped.productId);
        } catch (err) {
          BillingLogger.error("Error processing purchase", err instanceof Error ? err.name : undefined);
          this._callbacks?.onPurchaseError({
            code: "unknown",
            message:
              "Satın alma işlenirken bir hata oluştu. Lütfen destek ile iletişime geçin.",
          });
        }
      }
    );

    // ── Purchase error listener ──────────────────────────────────────────────
    this._errorListener = purchaseErrorListener((error) => {
      this.adFreeCheckoutStartedAt = null;
      BillingLogger.error("PurchaseError", {
        code: error.code,
        message: error.message,
      });

      const code = mapErrorCode(error.code);

      // Auto-reconnect on service disconnection
      if (code === "not_connected") {
        this._connected = false;
        this._callbacks?.onConnectionChange(false);
        this._scheduleReconnect();
        return;
      }

      // User cancellation — don't show as an error in the UI
      if (code === "cancelled") {
        BillingLogger.log("Purchase cancelled by user");
        return;
      }

      this._callbacks?.onPurchaseError({
        code,
        message: error.message ?? "Satın alma başarısız.",
        debugMessage: error.debugMessage ?? undefined,
      });
    });
  }

  private _clearListeners(): void {
    this._purchaseListener?.remove();
    this._errorListener?.remove();
    this._purchaseListener = null;
    this._errorListener = null;
  }

  /** Exponential-backoff reconnect with a capped attempt count. */
  private _scheduleReconnect(): void {
    if (this._reconnectAttempts >= MAX_RECONNECT_ATTEMPTS) {
      BillingLogger.warn(
        `Max reconnect attempts (${MAX_RECONNECT_ATTEMPTS}) reached`
      );
      return;
    }
    this._clearReconnectTimer();
    const delay =
      RECONNECT_BASE_DELAY_MS * Math.pow(2, this._reconnectAttempts);
    BillingLogger.log(
      `Reconnecting in ${delay}ms (attempt ${this._reconnectAttempts + 1}/${MAX_RECONNECT_ATTEMPTS})`
    );
    this._reconnectTimer = setTimeout(async () => {
      this._reconnectAttempts++;
      try {
        await this.connect();
      } catch {
        this._scheduleReconnect();
      }
    }, delay);
  }

  private _clearReconnectTimer(): void {
    if (this._reconnectTimer !== null) {
      clearTimeout(this._reconnectTimer);
      this._reconnectTimer = null;
    }
  }
}
