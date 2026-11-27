import { AI_FEATURES_ENABLED } from "@/constants/features";
import { Feather } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, router } from "expo-router";
import React, { useEffect, useState } from "react";
import { ActivityIndicator, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { BACKEND_URL } from "@/constants/backend";
import { usePremium } from "@/contexts/PremiumContext";
import { useColors } from "@/hooks/useColors";

export default function PremiumScreen() {
  return AI_FEATURES_ENABLED ? <PremiumScreenContent /> : <Redirect href="/" />;
}

function PremiumScreenContent() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const { isPremium, products, expiresAt, isLoading, isConnected, error, purchasePackage, restorePurchases } = usePremium();
  const product = products[0];
  const [billingReady, setBillingReady] = useState<boolean | null>(null);

  useEffect(() => {
    if (Platform.OS !== "android") return;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    let active = true;
    fetch(`${BACKEND_URL}/api/billing/status`, { signal: controller.signal })
      .then(async (response) => response.ok && (await response.json()).available === true)
      .then((available) => { if (active) setBillingReady(available); })
      .catch(() => { if (active) setBillingReady(false); })
      .finally(() => clearTimeout(timer));
    return () => {
      active = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, []);


  return (
    <ScrollView style={{ backgroundColor: colors.background }} contentContainerStyle={{ padding: 20, paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24, gap: 16 }}>
      <TouchableOpacity onPress={() => router.back()} accessibilityRole="button" accessibilityLabel="Geri dön" style={[styles.back, { backgroundColor: colors.card }]}>
        <Feather name="arrow-left" size={21} color={colors.foreground} />
      </TouchableOpacity>
      <LinearGradient colors={["#1644A7", "#5426B7"]} style={styles.hero}>
        <Feather name="zap" size={29} color="#FFF" />
        <Text style={styles.title}>KonuTakip Premium</Text>
        <Text style={styles.heroText}>{isPremium ? "Aboneliğin aktif" : "YKS hazırlığında kişisel destek"}</Text>
      </LinearGradient>
      <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
        <Text style={[styles.heading, { color: colors.foreground }]}>AI Öğretmen</Text>
        <Text style={{ color: colors.mutedForeground }}>Konu anlatımı ve adım adım soru çözümü</Text>
        <Text style={[styles.heading, { color: colors.foreground, marginTop: 10 }]}>AI Koç</Text>
        <Text style={{ color: colors.mutedForeground }}>İlerlemeni yorumlayan kişisel çalışma önerileri</Text>
      </View>
      {isPremium && expiresAt && (
        <Text style={{ color: colors.success }}>Etkin abonelik dönemi {new Date(expiresAt).toLocaleDateString("tr-TR")} tarihine kadar.</Text>
      )}
      {!isPremium && billingReady && isConnected && product?.offerToken && product.localizedPrice && (
        <>
          <TouchableOpacity disabled={isLoading} onPress={() => void purchasePackage()} accessibilityRole="button" style={[styles.button, { backgroundColor: colors.primary, opacity: isLoading ? 0.55 : 1 }]}>
            <Text style={styles.buttonText}>Aylık abone ol · {product.localizedPrice}</Text>
          </TouchableOpacity>
          <Text style={{ color: colors.mutedForeground, lineHeight: 20 }}>Abonelik aylık yenilenir. Aboneliğini Google Play üzerinden yönetebilirsin.</Text>
        </>
      )}
      {(isLoading || (Platform.OS === "android" && billingReady === null)) ? <ActivityIndicator color={colors.tint} /> : Platform.OS === "android" && !isPremium && (!billingReady || !product?.offerToken) ? (
        <Text style={{ color: colors.mutedForeground }}>Google Play abonelik teklifi şu anda kullanılamıyor.</Text>
      ) : Platform.OS !== "android" && (
        <Text style={{ color: colors.mutedForeground }}>Abonelik işlemleri Android uygulamasında Google Play üzerinden yapılır.</Text>
      )}
      {Platform.OS === "android" && (
        <TouchableOpacity onPress={() => void restorePurchases()} disabled={isLoading} accessibilityRole="button" style={[styles.button, { backgroundColor: colors.secondary, opacity: isLoading ? 0.55 : 1 }]}>
          <Text style={[styles.buttonText, { color: colors.secondaryForeground }]}>Satın alımları geri yükle</Text>
        </TouchableOpacity>
      )}
      {error && <Text accessibilityLiveRegion="polite" style={{ color: colors.destructive }}>{error}</Text>}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  back: { width: 46, height: 46, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  hero: { padding: 22, gap: 9, borderRadius: 22 },
  title: { color: "#FFF", fontFamily: "Inter_700Bold", fontSize: 26 },
  heroText: { color: "#E1E8FF", fontSize: 15 },
  card: { borderWidth: 1, borderRadius: 18, padding: 17, gap: 6 },
  heading: { fontSize: 16, fontFamily: "Inter_700Bold" },
  button: { borderRadius: 14, alignItems: "center", padding: 15 },
  buttonText: { color: "#FFF", fontFamily: "Inter_700Bold" },
});
