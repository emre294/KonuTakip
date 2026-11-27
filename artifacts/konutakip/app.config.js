const testAndroidAppId = "ca-app-pub-3940256099942544~3347511713";
const testAds = process.env.NODE_ENV === "development"
  || process.env.ADMOB_TEST_ADS === "true"
  || ["development", "preview"].includes(process.env.EAS_BUILD_PROFILE);
const androidAppId = process.env.ADMOB_ANDROID_APP_ID?.trim();
const liveAppIdValid = !testAds && androidAppId === "ca-app-pub-9527538389348648~4537675959";
const bannerIds = {
  home: process.env.EXPO_PUBLIC_ADMOB_ANDROID_BANNER_ID?.trim(),
  tyt: process.env.EXPO_PUBLIC_ADMOB_ANDROID_TYT_BANNER_ID?.trim(),
  ayt: process.env.EXPO_PUBLIC_ADMOB_ANDROID_AYT_BANNER_ID?.trim(),
  questions: process.env.EXPO_PUBLIC_ADMOB_ANDROID_QUESTIONS_BANNER_ID?.trim(),
  mockExams: process.env.EXPO_PUBLIC_ADMOB_ANDROID_MOCK_EXAMS_BANNER_ID?.trim(),
  statistics: process.env.EXPO_PUBLIC_ADMOB_ANDROID_STATISTICS_BANNER_ID?.trim(),
};
const bannerIdPattern = /^ca-app-pub-9527538389348648\/\d{10}$/;
const androidBannerIds = liveAppIdValid
  ? Object.fromEntries(Object.entries(bannerIds).filter(([, id]) => bannerIdPattern.test(id ?? "")))
  : {};

module.exports = ({ config }) => ({
  ...config,
  plugins: [
    ...(config.plugins ?? []),
    ["react-native-google-mobile-ads", { androidAppId: liveAppIdValid ? androidAppId : testAndroidAppId, iosAppId: "ca-app-pub-3940256099942544~1458002511", delayAppMeasurementInit: true }],
  ],
  android: {
    ...config.android,
    blockedPermissions: [...(config.android?.blockedPermissions ?? []), "com.google.android.gms.permission.AD_ID"],
  },
  extra: {
    ...config.extra,
    androidBannerIds,
    androidTestAds: testAds,
  },
});
