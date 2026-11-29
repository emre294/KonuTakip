import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { AppState } from "react-native";
import { BillingManager } from "@/utils/billing/BillingManager";
import type { AdFreeEntitlement, BillingProduct } from "@/utils/billing/types";
import { setVerifiedPurchase, verifyPurchase } from "@/utils/billing/verification/PurchaseVerifier";

interface BillingContextValue {
  adFree: boolean | null;
  adFreeEntitlement: AdFreeEntitlement | null;
  celebrateAdFree: boolean;
  dismissAdFreeCelebration: () => void;
  adFreePrice: string | null;
  purchaseAdFree: () => Promise<void>;
  restoreAdFree: () => Promise<void>;
  expiresAt: string | null;
  products: BillingProduct[];
  isLoading: boolean;
  isConnected: boolean;
  error: string | null;
  purchasePackage: () => Promise<void>;
  restorePurchases: () => Promise<boolean>;
}

const BillingContext = createContext<BillingContextValue>({
  adFree: null, adFreeEntitlement: null, celebrateAdFree: false, dismissAdFreeCelebration: () => {}, adFreePrice: null, purchaseAdFree: async () => {}, restoreAdFree: async () => {},
  expiresAt: null, products: [], isLoading: true, isConnected: false, error: null,
  purchasePackage: async () => {}, restorePurchases: async () => false,
});

export function BillingProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<BillingProduct[]>([]);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [isConnected, setConnected] = useState(false);
  const [isLoading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);
  const [adFreeEntitlement, setAdFreeEntitlement] = useState<AdFreeEntitlement | null>(null);
  const [adFreeChecked, setAdFreeChecked] = useState(false);
  const [localVerifiedAt, setLocalVerifiedAt] = useState<number | null>(null);

  useEffect(() => {
    if (localVerifiedAt === null) return;

    const timer = setTimeout(() => {
      setAdFreeEntitlement((current) =>
        current?.kind === "localSubscription" ? null : current
      );
      setAdFreeChecked(false);
      setCelebrateAdFree(false);
    }, Math.max(0, localVerifiedAt + 5 * 60_000 - Date.now()));

    return () => clearTimeout(timer);
  }, [localVerifiedAt]);
  const [celebrateAdFree, setCelebrateAdFree] = useState(false);
  const dismissAdFreeCelebration = useCallback(() => setCelebrateAdFree(false), []);
  const adFree = adFreeEntitlement
    ? adFreeEntitlement.kind === "legacy" || adFreeEntitlement.kind === "localSubscription" || Date.parse(adFreeEntitlement.expiresAt) > Date.now()
    : adFreeChecked ? false : null;
  const [adFreePrice, setAdFreePrice] = useState<string | null>(null);

  const runAdFree = useCallback(async (restore: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError(null);
    try {
      if (restore) {
        if (!await BillingManager.restoreAdFree?.()) setError("Reklamsız satın alma bulunamadı.");
      } else {
        await BillingManager.purchaseAdFree?.();
      }
    } catch {
      setError("İşlem tamamlanamadı. Google Play bağlantısını kontrol edip tekrar dene.");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);

  const restorePurchases = useCallback(async () => {
    if (busy.current) return false;
    busy.current = true;
    setLoading(true);
    setError(null);
    try {
      const restored = await BillingManager.restorePurchases();
      if (!restored) setError((message) => message ?? "Geri yüklenebilecek abonelik bulunamadı.");
      return restored;
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let mounted = true;
    BillingManager.setCallbacks({
      onAdFreeChange: (entitlement, newPurchase) => {
        if (!mounted) return;
        setAdFreeEntitlement(entitlement);
        setLocalVerifiedAt(
          entitlement?.kind === "localSubscription" ? Date.now() : null
        );
        setAdFreeChecked(true);
        if (newPurchase) setCelebrateAdFree(true);
        if (!entitlement) setCelebrateAdFree(false);
        setError(null);
      },
      onConnectionChange: (value) => { if (mounted) setConnected(value); },
      onPurchaseSuccess: async (purchase) => {
        const result = await verifyPurchase(purchase);
        if (!mounted) return;
        if (!result.isValid || !result.expiresAt) {
          setError(result.error ?? "Abonelik doğrulanamadı.");
          throw new Error("Abonelik doğrulanamadı.");
        }
        setVerifiedPurchase(purchase.purchaseToken, result.expiresAt);
        setExpiresAt(result.expiresAt);
        setError(null);
      },
      onPurchaseError: (issue) => { if (mounted && issue.code !== "cancelled") setError(issue.message); },
      onPurchasePending: () => { if (mounted) setError("Google Play ödeme onayı bekleniyor."); },
    });

    const refresh = async () => {
      if (busy.current) return;
      busy.current = true;
      try {
        if (!mounted) return;
        await BillingManager.initialize();
        if (!mounted) return;
        if (BillingManager.restoreAdFree) {
          const [price] = await Promise.allSettled([
            BillingManager.queryAdFreePrice?.(),
            BillingManager.restoreAdFree(),
          ]);
          if (!mounted) return;
          if (price.status === "fulfilled") setAdFreePrice(price.value ?? null);
        }
        const available = await BillingManager.queryProducts();
        if (!mounted) return;
        setProducts(available);
        await BillingManager.restorePurchases();
      } catch {
        if (mounted) setError("Google Play bağlantısı kurulamadı.");
      } finally {
        busy.current = false;
        if (mounted) setLoading(false);
      }
    };

    void refresh();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") void refresh();
    });
    const recheck = setInterval(() => {
      if (AppState.currentState === "active" && BillingManager.restoreAdFree && !busy.current) {
        busy.current = true;
        void BillingManager.restoreAdFree().catch(() => {}).finally(() => { busy.current = false; });
      }
    }, 60_000);
    return () => {
      mounted = false;
      subscription.remove();
      clearInterval(recheck);
      void BillingManager.disconnect();
    };
  }, []);

  useEffect(() => {
    if (!expiresAt) return;
    const timer = setTimeout(() => {
      if (Date.parse(expiresAt) <= Date.now()) setExpiresAt(null);
    }, Math.min(2147483647, Math.max(0, Date.parse(expiresAt) - Date.now())));
    return () => clearTimeout(timer);
  }, [expiresAt]);

  useEffect(() => {
    if (adFreeEntitlement?.kind !== "subscription") return;
    const deadline = Date.parse(adFreeEntitlement.expiresAt);
    let timer: ReturnType<typeof setTimeout>;
    const checkExpiry = () => {
      const remaining = deadline - Date.now();
      if (remaining > 0) {
        timer = setTimeout(checkExpiry, Math.min(remaining, 2147483647));
        return;
      }
      setAdFreeEntitlement((current) => current === adFreeEntitlement ? null : current);
      setCelebrateAdFree(false);
      if (AppState.currentState === "active" && !busy.current && BillingManager.restoreAdFree) {
        busy.current = true;
        void BillingManager.restoreAdFree().catch(() => {}).finally(() => { busy.current = false; });
      }
    };
    checkExpiry();
    return () => clearTimeout(timer);
  }, [adFreeEntitlement]);

  const purchasePackage = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    setLoading(true);
    setError(null);
    try {
      await BillingManager.purchaseMonthlySubscription();
    } catch {
      setError("Satın alma başlatılamadı. Google Play bağlantısını kontrol et.");
    } finally {
      busy.current = false;
      setLoading(false);
    }
  }, []);

  return (
    <BillingContext.Provider value={{ adFree, adFreeEntitlement, celebrateAdFree, dismissAdFreeCelebration, adFreePrice, purchaseAdFree: () => runAdFree(false), restoreAdFree: () => runAdFree(true), expiresAt, products, isLoading, isConnected, error, purchasePackage, restorePurchases }}>
      {children}
    </BillingContext.Provider>
  );
}

export function useBilling() {
  return useContext(BillingContext);
}
