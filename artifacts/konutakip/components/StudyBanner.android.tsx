import { useFocusEffect } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Constants from "expo-constants";
import { useCallback, useEffect, useState } from "react";
import { AppState, View, useWindowDimensions } from "react-native";
import { getAndroidBannerId, SHOW_TEST_ADS, type BannerPlacement } from "@/constants/ads";
import { useBilling } from "@/contexts/BillingContext";

type Ads = typeof import("react-native-google-mobile-ads");
const requestOptions = { requestNonPersonalizedAdsOnly: true };
let initialization: Promise<Ads | null> | undefined;

function initializeAds() {
  initialization ??= (async () => {
    const ads = require("react-native-google-mobile-ads") as Ads;
    await ads.default().setRequestConfiguration({
      maxAdContentRating: ads.MaxAdContentRating.G,
      tagForChildDirectedTreatment: true,
    });
    const consent = await ads.AdsConsent.gatherConsent({ tagForUnderAgeOfConsent: true });
    if (!consent.canRequestAds ||
        consent.privacyOptionsRequirementStatus !== ads.AdsConsentPrivacyOptionsRequirementStatus.NOT_REQUIRED) {
      return null;
    }
    await ads.default().initialize();
    return ads;
  })().catch(() => {
    initialization = undefined;
    return null;
  });
  return initialization;
}

export function StudyBanner({ placement, visible = true }: { placement: BannerPlacement; visible?: boolean }) {
  const [focused, setFocused] = useState(false);
  useFocusEffect(useCallback(() => {
    setFocused(true);
    return () => setFocused(false);
  }, []));
  const { width: screenWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const width = Math.floor(screenWidth - insets.left - insets.right - 40);
  const liveUnitId = getAndroidBannerId(placement);
  const { adFree } = useBilling();
  const [ads, setAds] = useState<Ads | null>(null);
  const [foreground, setForeground] = useState(AppState.currentState === "active");
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => setForeground(state === "active"));
    setForeground(AppState.currentState === "active");
    return () => subscription.remove();
  }, []);
  const enabled = visible && focused && foreground && width >= 150 && adFree === false && Constants.executionEnvironment !== "storeClient"
    && (SHOW_TEST_ADS || Boolean(liveUnitId));

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    console.info("[KonuTakipAds]", placement, "INITIALIZING");
    void initializeAds().then((value) => {
      if (active) {
        setAds(value);
        console.info("[KonuTakipAds]", placement, value ? "READY" : "NOT_READY");
      }
    });
    return () => { active = false; };
  }, [enabled, placement]);

  if (!enabled || !ads) return null;
  const unitId = SHOW_TEST_ADS ? ads.TestIds.BANNER : liveUnitId;
  if (!unitId) return null;
  return (
    <View style={{ alignItems: "center", marginVertical: 16 }}>
      <ads.BannerAd key={`${placement}:${unitId}`} unitId={unitId} size={ads.BannerAdSize.INLINE_ADAPTIVE_BANNER} width={width} maxHeight={90} requestOptions={requestOptions}
        onAdLoaded={(dimensions) => {
          console.info("[KonuTakipAds]", placement, "LOADED", dimensions.width, dimensions.height);
        }}
        onAdFailedToLoad={(error) => {
          console.warn("[KonuTakipAds]", placement, "FAILED", error.code ?? "unknown");
        }}
      />
    </View>
  );
}
