import { getActiveSubscriptions } from "react-native-iap";
import type { Purchase, PurchaseAndroid } from "react-native-iap";
import {
  AD_FREE_PRODUCT_ID,
  AD_FREE_BASE_PLAN_ID,
  LEGACY_AD_FREE_PRODUCT_ID,
} from "@/constants/ads";
import type { AdFreeEntitlement } from "../types";

export async function verifyLocalAdFreePurchase(
  purchase: Purchase
): Promise<AdFreeEntitlement | null> {
  if (purchase.platform !== "android") return null;
  const androidPurchase = purchase as PurchaseAndroid;

  if (
    purchase.platform !== "android" ||
    purchase.purchaseState !== "purchased" ||
    !purchase.purchaseToken ||
    androidPurchase.isSuspendedAndroid === true
  ) return null;

  if (
    androidPurchase.packageNameAndroid &&
    androidPurchase.packageNameAndroid !== "com.KonuTakip.app"
  ) return null;

  if (purchase.productId === LEGACY_AD_FREE_PRODUCT_ID) {
    return { kind: "legacy" };
  }

  if (purchase.productId !== AD_FREE_PRODUCT_ID) return null;

  const subscriptions = await getActiveSubscriptions([
    AD_FREE_PRODUCT_ID,
  ]);

  const active = subscriptions.find((sub) =>
    sub.isActive === true &&
    sub.productId === AD_FREE_PRODUCT_ID &&
    (sub.basePlanIdAndroid ?? sub.currentPlanId) === AD_FREE_BASE_PLAN_ID &&
    (sub.purchaseToken ?? sub.purchaseTokenAndroid) === purchase.purchaseToken
  );

  if (!active) return null;

  return {
    kind: "localSubscription",
    autoRenewing:
      active.autoRenewingAndroid ?? androidPurchase.isAutoRenewing,
    startedAt: Number.isFinite(purchase.transactionDate)
      ? new Date(purchase.transactionDate).toISOString()
      : null,
  };
}
