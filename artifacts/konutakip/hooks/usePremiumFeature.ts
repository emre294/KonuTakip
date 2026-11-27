import { usePremium } from "@/contexts/PremiumContext";

export const usePremiumFeature = () => {
  const { isPremium, isSubscribed } = usePremium();
  return { isPremium, isSubscribed, hasAccess: isPremium };
};
export default usePremiumFeature;
