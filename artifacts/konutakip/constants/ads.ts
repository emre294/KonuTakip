import Constants from "expo-constants";

export const LEGACY_AD_FREE_PRODUCT_ID = "konutakip_reklamsiz";
export const AD_FREE_PRODUCT_ID = "konutakip_premium_reklam";
export const AD_FREE_BASE_PLAN_ID = "reklamsiz-aylik";
export const SHOW_TEST_ADS = __DEV__ || Constants.expoConfig?.extra?.androidTestAds === true;

export type BannerPlacement = "home" | "tyt" | "ayt" | "questions" | "mockExams" | "statistics";

export function getAndroidBannerId(placement: BannerPlacement): string | undefined {
  const id = Constants.expoConfig?.extra?.androidBannerIds?.[placement];
  return !SHOW_TEST_ADS && typeof id === "string" && /^ca-app-pub-9527538389348648\/\d{10}$/.test(id)
    ? id
    : undefined;
}

export const HAS_ANDROID_BANNERS = (
  ["home", "tyt", "ayt", "questions", "mockExams", "statistics"] satisfies BannerPlacement[]
).some((placement) => !!getAndroidBannerId(placement));
