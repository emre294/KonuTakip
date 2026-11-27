import { getPurchaseAuthorization } from "../utils/billing/verification/PurchaseVerifier";

export const getPremiumStatus = () => !!getPurchaseAuthorization().Authorization;
export const checkIsPremium = async () => getPremiumStatus();
