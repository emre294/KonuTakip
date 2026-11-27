import type { BillingCallbacks, BillingProduct, BillingPurchase } from "./types";

class NativeBillingStub {
  // Called by BillingContext before initialize() to register event handlers.
  setCallbacks(_callbacks: BillingCallbacks): void {}

  async isBillingAvailable(): Promise<boolean> {
    return false;
  }

  async initialize(): Promise<void> {}

  async connect(): Promise<void> {}

  async disconnect(): Promise<void> {}

  async queryProducts(): Promise<BillingProduct[]> {
    return [];
  }

  async purchaseMonthlySubscription(): Promise<void> {}

  async restorePurchases(): Promise<boolean> {
    return false;
  }

  async queryPurchases(): Promise<BillingPurchase[]> {
    return [];
  }

  async checkActiveSubscription(): Promise<boolean> {
    return false;
  }
}

export const nativeBillingStub = new NativeBillingStub();
