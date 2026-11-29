import { BACKEND_URL } from "@/constants/backend";
import { AD_FREE_BILLING_MODE } from "@/utils/billing/config";
import { AD_FREE_PRODUCT_ID, HAS_ANDROID_BANNERS, SHOW_TEST_ADS } from "@/constants/ads";
import { useBilling } from "@/contexts/BillingContext";
import { Feather, Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import * as Haptics from "expo-haptics";
import { router, useFocusEffect } from "expo-router";
import React, { useCallback, useState } from "react";
import {
  Linking,
  Platform,
  Switch,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import Animated, { FadeIn, FadeInDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApp } from "@/contexts/AppContext";
import { usePremium } from "@/contexts/PremiumContext";
import { ThemePreference, useTheme } from "@/contexts/ThemeContext";
import { FIELD_LABELS } from "@/data/subjects";
import { useColors } from "@/hooks/useColors";
import { PREMIUM_COLOR } from "@/components/PremiumBadge";

function SettingRow({ icon, label, value, onPress, rightElement, colors, last }: {
  icon: string; label: string; value?: string; onPress?: () => void;
  rightElement?: React.ReactNode; last?: boolean;
  colors: ReturnType<typeof import("@/hooks/useColors").useColors>;
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={!onPress}
      style={[styles.row, { borderBottomColor: last ? "transparent" : colors.border }]}
      activeOpacity={onPress ? 0.7 : 1}
    >
      <View style={[styles.iconWrap, { backgroundColor: colors.secondary }]}>
        <Feather name={icon as never} size={17} color={colors.primary} />
      </View>
      <View style={styles.rowContent}>
        <Text style={[styles.rowLabel, { color: colors.foreground }]}>{label}</Text>
        {value ? <Text style={[styles.rowValue, { color: colors.mutedForeground }]}>{value}</Text> : null}
      </View>
      {rightElement ?? (onPress ? <Feather name="chevron-right" size={15} color={colors.mutedForeground} /> : null)}
    </TouchableOpacity>
  );
}

function Section({ title, children, colors }: { title: string; children: React.ReactNode; colors: ReturnType<typeof import("@/hooks/useColors").useColors> }) {
  return (
    <View style={styles.section}>
      <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>{title}</Text>
      <View style={[styles.sectionCard, { backgroundColor: colors.card }]}>{children}</View>
    </View>
  );
}

const THEME_OPTIONS: { value: ThemePreference; label: string; icon: string }[] = [
  { value: "light", label: "Açık Mod", icon: "sun" },
  { value: "dark",  label: "Koyu Mod", icon: "moon" },
  { value: "system", label: "Sistem", icon: "smartphone" },
];

function ThemeSelector({ colors }: { colors: ReturnType<typeof import("@/hooks/useColors").useColors> }) {
  const { preference, setPreference } = useTheme();

  return (
    <View style={[styles.themeSelector, { backgroundColor: colors.muted, borderRadius: 14 }]}>
      {THEME_OPTIONS.map((opt) => {
        const active = preference === opt.value;
        return (
          <TouchableOpacity
            key={opt.value}
            onPress={() => { setPreference(opt.value); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
            style={[
              styles.themeOption,
              { backgroundColor: active ? colors.card : "transparent" },
              active && styles.themeOptionActive,
            ]}
            activeOpacity={0.7}
          >
            <Feather name={opt.icon as never} size={15} color={active ? colors.primary : colors.mutedForeground} />
            <Text style={[styles.themeOptionText, { color: active ? colors.primary : colors.mutedForeground }]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

export default function SettingsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { profile, achievements, questions, sessions, mockExamResults } = useApp();
  const { adFree, adFreeEntitlement, adFreePrice, isConnected, isLoading, error: billingError, purchaseAdFree, restoreAdFree } = useBilling();
  const { isPremium } = usePremium();
  const { premiumGold, setPremiumGold } = useTheme();
  const [manageError, setManageError] = useState(false);
  const [checkoutReady, setCheckoutReady] = useState<boolean | null>(null);
  useFocusEffect(useCallback(() => {
    if (Platform.OS !== "android" || adFree || !adFreePrice) return;
    if (AD_FREE_BILLING_MODE === "local") {
      setCheckoutReady(isConnected && !!adFreePrice);
      return;
    }
    const controller = new AbortController();
    setCheckoutReady(null);
    const timeout = setTimeout(() => controller.abort(), 8000);
    let active = true;
    fetch(`${BACKEND_URL}/api/billing/ad-free/status`, { signal: controller.signal })
      .then(async (response) => response.ok && (await response.json()).available === true)
      .then((ready) => { if (active) setCheckoutReady(ready); })
      .catch(() => { if (active) setCheckoutReady(false); })
      .finally(() => clearTimeout(timeout));
    return () => {
      active = false;
      clearTimeout(timeout);
      controller.abort();
    };
  }, [adFree, adFreePrice, isConnected]));
  const canCheckout = !isLoading && isConnected && adFree === false && !!adFreePrice && checkoutReady === true;
  const subscription = adFreeEntitlement?.kind === "subscription" ? adFreeEntitlement : null;
  const expiry = subscription ? new Date(subscription.expiresAt).toLocaleDateString("tr-TR") : null;
  const localSubscription = adFreeEntitlement?.kind === "localSubscription"
    ? adFreeEntitlement : null;

  const subscriptionStatus = localSubscription
    ? localSubscription.autoRenewing
      ? "Aktif - otomatik yenileme açık"
      : "Aktif - otomatik yenileme kapalı"
    : subscription?.state === "IN_GRACE_PERIOD"
    ? "Ödeme düzeltme süresinde · reklamsız erişim etkin"
    : subscription?.autoRenewing
      ? `Aktif · sonraki yenileme ${expiry}`
      : subscription
        ? `Yenileme kapalı · erişim ${expiry} tarihine kadar`
        : adFree ? "Reklamsız kullanım etkin" : "Aylık abonelik";
  const manageSubscription = () => {
    setManageError(false);
    void Linking.openURL(`https://play.google.com/store/account/subscriptions?sku=${AD_FREE_PRODUCT_ID}&package=com.KonuTakip.app`)
      .catch(() => setManageError(true));
  };

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const botPad = insets.bottom + (Platform.OS === "web" ? 34 : 0) + 90;

  const unlockedCount = achievements.filter((a) => a.unlocked).length;
  const fieldLabel = profile ? FIELD_LABELS[profile.studyField] : "-";

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: botPad, paddingHorizontal: 20 }}
      showsVerticalScrollIndicator={false}
    >
      <Animated.View entering={FadeIn.duration(400)}>
        <Text style={[styles.pageTitle, { color: colors.foreground }]}>Ayarlar</Text>
      </Animated.View>

      {profile && (
        <Animated.View entering={FadeInDown.delay(60).duration(500)}>
          <View style={[styles.profileCard, { backgroundColor: colors.primary }]}>
            <View style={[styles.profileAvatar, { backgroundColor: "rgba(255,255,255,0.22)" }]}>
              <Text style={styles.profileInitial}>{(profile.name[0] ?? "K").toUpperCase()}</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.profileName}>{profile.name}</Text>
              <Text style={styles.profileMeta}>{profile.grade === "12" ? "12. Sınıf" : "Mezun"} • {fieldLabel}</Text>
              <Text style={styles.profileTarget} numberOfLines={1}>{profile.targetUniversity} — {profile.targetDepartment}</Text>
            </View>
          </View>
        </Animated.View>
      )}

      {Platform.OS === "android" && (adFree || HAS_ANDROID_BANNERS || SHOW_TEST_ADS) && (
        <Section title="REKLAMSIZ KULLANIM" colors={colors}>
          {adFree ? (
            <>
              <LinearGradient colors={colors.goldGradient} style={{ borderColor: colors.goldBorder, borderWidth: 1, borderRadius: 16, margin: 10, padding: 14, gap: 6 }}>
                <Text style={{ color: colors.gold, fontFamily: "Inter_700Bold" }}>★ Premium Reklamsız</Text>
                <Text style={{ color: colors.foreground }}>{subscriptionStatus}</Text>
              </LinearGradient>
              <SettingRow icon="star" label="Premium Gold" colors={colors}
                rightElement={<Switch accessibilityLabel="Premium Gold temasını kullan" value={premiumGold}
                  onValueChange={setPremiumGold} trackColor={{ false: colors.border, true: colors.goldBorder }} />} />
            </>
          ) : (
            <LinearGradient colors={colors.goldGradient} style={{ margin: 10, padding: 16, gap: 10, borderRadius: 18, borderWidth: 1, borderColor: colors.goldBorder }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                <Feather name="shield" size={21} color={colors.gold} />
                <Text accessibilityRole="header" style={{ flex: 1, color: colors.foreground, fontSize: 17, fontFamily: "Inter_700Bold" }}>KonuTakip Premium Reklamsız</Text>
              </View>
              <View style={{ gap: 10 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
                  <Feather name="check-circle" size={18} color={colors.gold} />
                  <Text style={{ flex: 1, color: colors.foreground, lineHeight: 21 }}>Altı reklam alanında reklamsız kullanım</Text>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 9 }}>
                  <Feather name="star" size={18} color={colors.gold} />
                  <Text style={{ flex: 1, color: colors.foreground, lineHeight: 21 }}>İsteğe bağlı Premium Gold teması</Text>
                </View>
              </View>
              {adFreePrice ? (
                <>
                  <Text style={{ color: colors.gold, fontFamily: "Inter_700Bold", fontSize: 23 }}>{adFreePrice}<Text style={{ fontSize: 14 }}> / ay</Text></Text>
                  <Text style={{ color: colors.mutedForeground, lineHeight: 20 }}>Aylık abonelik, Google Play’de iptal edilene kadar otomatik yenilenir.</Text>
                  <TouchableOpacity accessibilityRole="button" accessibilityState={{ disabled: !canCheckout }}
                    disabled={!canCheckout} onPress={() => void purchaseAdFree()}
                    style={{ alignItems: "center", padding: 13, borderRadius: 12, backgroundColor: "#F2D69B", opacity: canCheckout ? 1 : 0.55 }}>
                    <Text style={{ color: "#172438", fontFamily: "Inter_700Bold" }}>{checkoutReady === false ? "Satın alma şu anda kullanılamıyor" : canCheckout ? "Google Play’de devam et" : "Satın alma kontrol ediliyor"}</Text>
                  </TouchableOpacity>
                </>
              ) : <Text accessibilityLiveRegion="polite" style={{ color: colors.mutedForeground }}>{isLoading ? "Google Play fiyatı alınıyor…" : "Aylık plan şu anda Google Play’de görüntülenemiyor."}</Text>}
            </LinearGradient>
          )}
          <SettingRow icon="external-link" label="Google Play’de aboneliği yönet veya iptal et"
            onPress={manageSubscription} colors={colors} />
          {manageError && <Text accessibilityLiveRegion="polite" style={{ color: colors.destructive, margin: 12 }}>Google Play abonelik sayfası açılamadı.</Text>}
          <SettingRow
            icon="refresh-cw"
            label="Reklamsız erişimi geri yükle"
            onPress={isLoading || !isConnected ? undefined : () => void restoreAdFree()}
            colors={colors}
            last
          />
          {billingError && <Text accessibilityLiveRegion="polite" style={{ color: colors.destructive, margin: 12 }}>{billingError}</Text>}
        </Section>
      )}

      {/* ── Premium card ──────────────────────────────────────────────────── */}
      {false && (
<Animated.View entering={FadeInDown.delay(100).duration(500)}>
        <TouchableOpacity
          onPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); router.push("/premium"); }}
          activeOpacity={0.85}
          style={[
            styles.premiumCard,
            { backgroundColor: isPremium ? "#16A34A" : PREMIUM_COLOR },
          ]}
        >
          <View style={styles.premiumCardLeft}>
            <Text style={styles.premiumCardStar} numberOfLines={1}>★</Text>
            <View style={styles.premiumCardTextWrap}>
              <Text style={styles.premiumCardTitle}>
                {isPremium ? "Premium Üye" : "KonuTakip Premium"}
              </Text>
              <Text style={styles.premiumCardSub}>
                {isPremium
                  ? "AI özellikleri ve gelişmiş analitik aktif"
                  : "AI özellikleri ve çok daha fazlası"}
              </Text>
            </View>
          </View>
          {!isPremium && (
            <View style={styles.premiumCardBadge}>
              <Text style={styles.premiumCardBadgeText}>Keşfet</Text>
            </View>
          )}
          {isPremium && (
            <Feather name="check-circle" size={20} color="rgba(255,255,255,0.9)" />
          )}
        </TouchableOpacity>
      </Animated.View>
)}

      <Animated.View entering={FadeInDown.delay(120).duration(500)}>
        <Section title="HEDEFLER" colors={colors}>
          <SettingRow icon="target" label="Hedef Üniversite" value={profile?.targetUniversity ?? "-"} colors={colors} />
          <SettingRow icon="book-open" label="Hedef Bölüm" value={profile?.targetDepartment ?? "-"} colors={colors} />
          <SettingRow icon="trending-up" label="TYT Hedef Puan" value={`${profile?.tytTargetScore ?? "-"}`} colors={colors} />
          <SettingRow icon="trending-up" label="AYT Hedef Puan" value={`${profile?.aytTargetScore ?? "-"}`} colors={colors} />
          <SettingRow icon="layers" label="Çalışma Alanı" value={fieldLabel} colors={colors}
/>

        </Section>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(160).duration(500)}>
        <Section title="ANALİTİK" colors={colors}>
          <SettingRow icon="bar-chart-2" label="İstatistikler" onPress={() => router.push("/statistics")} colors={colors} />
          <SettingRow icon="clipboard" label="Deneme Takibi" value={`${mockExamResults.length} deneme`} onPress={() => router.push("/mock-exams")} colors={colors} />
          <SettingRow icon="trending-up" label="Deneme Analizi" onPress={() => router.push("/exam-analytics")} colors={colors} />
          <SettingRow icon="award" label="Başarılar" value={`${unlockedCount}/${achievements.length}`} onPress={() => router.push("/achievements")} colors={colors} />
          {false && (
<SettingRow icon="zap" label="AI Çalışma Koçu" onPress={() => router.push("/ai-coach")} colors={colors}
/>
)}

          {false && (
<SettingRow
            icon="book-open"
            label="AI Öğretmen"
            onPress={() => router.push("/ai-teacher")}
            colors={colors}
            last
          />
)}
        </Section>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(200).duration(500)}>
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: colors.mutedForeground }]}>GÖRÜNÜM</Text>
          <View style={[styles.sectionCard, { backgroundColor: colors.card, padding: 14 }]}>
            <View style={styles.themeHeaderRow}>
              <View style={[styles.iconWrap, { backgroundColor: colors.secondary }]}>
                <Feather name="sun" size={17} color={colors.primary} />
              </View>
              <Text style={[styles.rowLabel, { color: colors.foreground, flex: 1, marginLeft: 12 }]}>Tema</Text>
            </View>
            <ThemeSelector colors={colors} />
          </View>
        </View>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(240).duration(500)}>
        <Section title="YARDIM" colors={colors}>
          <SettingRow icon="help-circle" label="Sık Sorulan Sorular" onPress={() => router.push("/faq")} colors={colors}
/>

        </Section>
      </Animated.View>

      <Animated.View entering={FadeInDown.delay(280).duration(500)}>
        <View style={styles.statsGrid}>
          <View style={[styles.statBox, { backgroundColor: colors.card }]}>
            <Text style={[styles.statValue, { color: colors.primary }]}>{sessions.length}</Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Oturum</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: colors.card }]}>
            <Text style={[styles.statValue, { color: colors.warning }]}>{questions.length}</Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Soru</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: colors.card }]}>
            <Text style={[styles.statValue, { color: colors.success }]}>{unlockedCount}</Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Başarı</Text>
          </View>
          <View style={[styles.statBox, { backgroundColor: colors.card }]}>
            <Text style={[styles.statValue, { color: "#7C3AED" }]}>{mockExamResults.length}</Text>
            <Text style={[styles.statLabel, { color: colors.mutedForeground }]}>Deneme</Text>
          </View>
        </View>
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  pageTitle: { fontSize: 28, fontFamily: "Inter_700Bold", marginBottom: 20 },
  profileCard: {
    borderRadius: 20, padding: 18, flexDirection: "row", alignItems: "center", gap: 14, marginBottom: 28,
    shadowColor: "#000", shadowOffset: { width: 0, height: 4 }, shadowOpacity: 0.15, shadowRadius: 12, elevation: 4,
  },
  profileAvatar: { width: 50, height: 50, borderRadius: 15, alignItems: "center", justifyContent: "center", flexShrink: 0 },
  profileInitial: { fontSize: 22, fontFamily: "Inter_700Bold", color: "#fff" },
  profileName: { fontSize: 17, fontFamily: "Inter_700Bold", color: "#fff" },
  profileMeta: { fontSize: 12, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.8)", marginTop: 2 },
  profileTarget: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.65)", marginTop: 2 },
  section: { marginBottom: 22 },
  sectionTitle: { fontSize: 11, fontFamily: "Inter_600SemiBold", letterSpacing: 0.9, marginBottom: 8, paddingLeft: 4 },
  sectionCard: {
    borderRadius: 16,
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 8, elevation: 1,
  },
  row: { flexDirection: "row", alignItems: "center", padding: 13, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  iconWrap: { width: 34, height: 34, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  rowContent: { flex: 1 },
  rowLabel: { fontSize: 14, fontFamily: "Inter_500Medium" },
  rowValue: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 1 },
  themeHeaderRow: { flexDirection: "row", alignItems: "center", marginBottom: 12 },
  themeSelector: { flexDirection: "row", padding: 4, gap: 4 },
  themeOption: {
    flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center",
    gap: 5, paddingVertical: 9, paddingHorizontal: 4, borderRadius: 10,
  },
  themeOptionActive: {
    shadowColor: "#000", shadowOffset: { width: 0, height: 1 }, shadowOpacity: 0.08, shadowRadius: 4, elevation: 2,
  },
  themeOptionText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  premiumCard: {
    borderRadius: 20, padding: 18, flexDirection: "row", alignItems: "center",
    justifyContent: "space-between", marginBottom: 22,
    shadowColor: PREMIUM_COLOR, shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.28, shadowRadius: 12, elevation: 4,
  },
  premiumCardLeft: { flexDirection: "row", alignItems: "center", gap: 12, flex: 1 },
  premiumCardStar: { fontSize: 26, color: "#fff", flexShrink: 0 },
  premiumCardTextWrap: { flex: 1, flexShrink: 1 },
  premiumCardTitle: { fontSize: 15, fontFamily: "Inter_700Bold", color: "#fff" },
  premiumCardSub: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.82)", marginTop: 2, lineHeight: 16 },
  premiumCardBadge: {
    backgroundColor: "rgba(255,255,255,0.22)", borderRadius: 10,
    paddingHorizontal: 10, paddingVertical: 5,
  },
  premiumCardBadgeText: { fontSize: 12, fontFamily: "Inter_600SemiBold", color: "#fff" },
  statsGrid: { flexDirection: "row", gap: 10, marginBottom: 8 },
  statBox: {
    flex: 1, borderRadius: 14, padding: 14, alignItems: "center", gap: 4,
    shadowColor: "#000", shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, shadowRadius: 6, elevation: 1,
  },
  statValue: { fontSize: 22, fontFamily: "Inter_700Bold" },
  statLabel: { fontSize: 10, fontFamily: "Inter_500Medium" },
});
