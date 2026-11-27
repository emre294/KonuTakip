import { useBilling } from "@/contexts/BillingContext";
import { useColors } from "@/hooks/useColors";
import { Feather, MaterialCommunityIcons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Redirect, router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import Animated, { FadeInDown, Keyframe, ReduceMotion, useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const benefits = ["Altı reklam alanında reklamsız kullanım", "Aynı Google Play hesabıyla geri yükleme"];
const confetti = Array.from({ length: 16 }, (_, i) => {
  const x = ((i * 41) % 256) - 128;
  const y = ((i * 29) % 108) - 54;
  const angle = (i * 37) % 180;
  return new Keyframe({
    0: { opacity: 0, transform: [{ translateX: 0 }, { translateY: 0 }, { rotate: "0deg" }] },
    20: { opacity: 0.9, transform: [{ translateX: x * 0.5 }, { translateY: y * 0.7 - 12 }, { rotate: `${angle / 2}deg` }] },
    100: { opacity: 0, transform: [{ translateX: x }, { translateY: y + 40 }, { rotate: `${angle}deg` }] },
  }).duration(840).delay(i * 16).reduceMotion(ReduceMotion.System);
});

export default function PremiumSuccessScreen() {
  const { adFree, celebrateAdFree, dismissAdFreeCelebration } = useBilling();
  const colors = useColors();
  const motionReduced = useReducedMotion();
  const insets = useSafeAreaInsets();
  const [showConfetti, setShowConfetti] = useState(!motionReduced);
  const [admitted] = useState(() => adFree === true && celebrateAdFree);
  useEffect(() => {
    const timer = setTimeout(() => setShowConfetti(false), 1200);
    return () => clearTimeout(timer);
  }, []);
  useFocusEffect(useCallback(() => dismissAdFreeCelebration, [dismissAdFreeCelebration]));

  if (!adFree || !admitted) return <Redirect href="/" />;

  const finish = () => {
    dismissAdFreeCelebration();
    router.dismissTo("/(tabs)");
  };

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.background }}
      contentContainerStyle={[styles.screen, { paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }]}
    >
      <TouchableOpacity accessibilityRole="button" accessibilityLabel="Kutlamayı kapat" onPress={finish}
        style={[styles.close, { backgroundColor: colors.card }]}>
        <Feather name="x" size={23} color={colors.foreground} />
      </TouchableOpacity>
      <Animated.View entering={motionReduced ? undefined : FadeInDown.duration(420).reduceMotion(ReduceMotion.System)}
        style={[styles.card, { borderColor: colors.goldBorder }]}>
        <LinearGradient colors={colors.goldGradient} style={styles.gradient}>
          <View style={styles.crownArea} accessible={false} importantForAccessibility="no-hide-descendants">
            {!motionReduced && showConfetti && confetti.map((entering, i) => (
              <Animated.View key={i} entering={entering}
                style={[styles.confetti, { backgroundColor: i % 3 === 0 ? colors.goldBorder : colors.gold }]} />
            ))}
            <Animated.View entering={motionReduced ? undefined : FadeInDown.duration(540).reduceMotion(ReduceMotion.System)}
              style={[styles.crown, { backgroundColor: colors.goldTint, borderColor: colors.goldBorder }]}>
              <MaterialCommunityIcons name="crown" size={52} color={colors.gold} />
            </Animated.View>
          </View>
          <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>Tebrikler!</Text>
          <Text style={[styles.subtitle, { color: colors.gold }]}>KonuTakip Premium Reklamsız</Text>
          <Text style={[styles.description, { color: colors.foreground }]}>Reklamsız çalışma deneyimin başladı.</Text>
          <View style={[styles.benefits, { backgroundColor: colors.card }]}>
            {benefits.map((benefit) => (
              <View key={benefit} style={styles.benefit}>
                <Feather name="check-circle" size={19} color={colors.success} />
                <Text style={{ color: colors.foreground, flex: 1 }}>{benefit}</Text>
              </View>
            ))}
          </View>
          <TouchableOpacity accessibilityRole="button" onPress={finish} style={styles.button}>
            <Text style={styles.buttonText}>Çalışmaya Başla</Text>
            <Feather name="arrow-right" size={19} color="#172438" />
          </TouchableOpacity>
          <Text style={[styles.thanks, { color: colors.mutedForeground }]}>KonuTakip’i desteklediğin için teşekkürler.</Text>
        </LinearGradient>
      </Animated.View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { paddingHorizontal: 20, flexGrow: 1, justifyContent: "center", gap: 14 },
  close: { alignSelf: "flex-end", width: 44, height: 44, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  card: { alignSelf: "center", width: "100%", maxWidth: 520, borderWidth: 1, borderRadius: 28, overflow: "hidden" },
  gradient: { padding: 22, gap: 12 },
  crownArea: { height: 132, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  crown: { width: 96, height: 96, borderWidth: 1, borderRadius: 30, alignItems: "center", justifyContent: "center" },
  confetti: { position: "absolute", width: 5, height: 10, borderRadius: 2 },
  title: { textAlign: "center", fontFamily: "Inter_700Bold", fontSize: 34 },
  subtitle: { textAlign: "center", fontFamily: "Inter_700Bold", fontSize: 18 },
  description: { textAlign: "center", fontSize: 15, lineHeight: 22 },
  benefits: { padding: 14, gap: 12, borderRadius: 16, marginVertical: 6 },
  benefit: { flexDirection: "row", gap: 10, alignItems: "center" },
  button: { backgroundColor: "#F2D69B", padding: 15, borderRadius: 14, flexDirection: "row", justifyContent: "center", alignItems: "center", gap: 10 },
  buttonText: { color: "#172438", fontFamily: "Inter_700Bold", fontSize: 16 },
  thanks: { textAlign: "center", fontSize: 13, lineHeight: 19 },
});
