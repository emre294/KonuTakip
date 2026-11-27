import { useBilling } from "./BillingContext";

export function usePremium() {
  const billing = useBilling();
  const isSubscribed = !!billing.expiresAt && Date.parse(billing.expiresAt) > Date.now();
  return { ...billing, isPremium: isSubscribed, isSubscribed };
}
