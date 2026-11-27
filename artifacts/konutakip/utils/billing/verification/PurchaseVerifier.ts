import { BACKEND_URL } from "@/constants/backend";
import { MONTHLY_PRODUCT_ID } from "../config";
import type { AdFreeEntitlement, BillingPurchase } from "../types";

export interface VerificationResult {
  isValid: boolean;
  expiresAt: string | null;
  error?: string;
}

let verifiedPurchase: { token: string; expiresAt: string } | null = null;

export function setVerifiedPurchase(token: string, expiresAt: string) {
  verifiedPurchase = { token, expiresAt };
}

export function getPurchaseAuthorization(): Record<string, string> {
  return verifiedPurchase && Date.parse(verifiedPurchase.expiresAt) > Date.now()
    ? { Authorization: `Bearer ${verifiedPurchase.token}` }
    : {};
}

export async function verifyPurchase(purchase: BillingPurchase): Promise<VerificationResult> {
  if (!purchase.purchaseToken || purchase.purchaseState !== "purchased" || purchase.productId !== MONTHLY_PRODUCT_ID) {
    return { isValid: false, expiresAt: null, error: "Etkin bir Premium aboneliği bulunamadı." };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);
  try {
    const response = await fetch(`${BACKEND_URL}/api/billing/verify`, {
      method: "POST",
      headers: { Authorization: `Bearer ${purchase.purchaseToken}` },
      signal: controller.signal,
    });
    if (!response.ok) {
      return {
        isValid: false,
        expiresAt: null,
        error: response.status === 403 ? "Etkin bir Premium aboneliği bulunamadı." : "Abonelik şu anda doğrulanamıyor.",
      };
    }

    const result = await response.json() as VerificationResult;
    if (result.isValid && result.expiresAt && Date.parse(result.expiresAt) > Date.now()) return result;
    return { isValid: false, expiresAt: null, error: "Abonelik süresi dolmuş." };
  } catch {
    return { isValid: false, expiresAt: null, error: "Abonelik sunucusuna ulaşılamadı." };
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyAdFreePurchase(token: string, legacy: boolean): Promise<AdFreeEntitlement | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(`${BACKEND_URL}/api/billing/ad-free/${legacy ? "verify" : "subscription"}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
    });
    if (response.status === 403) return null;
    if (!response.ok) throw new Error("Reklamsız satın alma doğrulanamadı.");
    const result = await response.json();
    if (legacy) return result.isValid === true ? { kind: "legacy" } : null;
    if (result.kind !== "subscription" || !["ACTIVE", "IN_GRACE_PERIOD", "CANCELED"].includes(result.state)
      || !(Date.parse(result.expiresAt) > Date.now()) || typeof result.autoRenewing !== "boolean") return null;
    return result;
  } finally {
    clearTimeout(timer);
  }
}
