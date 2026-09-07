import { Feather, Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import React, { useMemo, useState, useEffect } from "react";
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApp } from "@/contexts/AppContext";
import { useColors } from "@/hooks/useColors";

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { profile, dailyPlans, sessions, toggleSession, toggleDailyPlanTask, isPremium } = useApp();

  const [lockModalVisible, setLockModalVisible] = useState(true);
  const [lockedFeatureName, setLockedFeatureName] = useState("");

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const botPad = insets.bottom + (Platform.OS === "web" ? 34 : 0) + 90;

  // â±ï¸ CanlÄ± SÄ±nav Geri SayÄ±mÄ± (2027 YKS)
  const targetDate = useMemo(() => new Date(2027, 5, 20, 10, 0, 0), []);
  const [timeLeft, setTimeLeft] = useState({ days: 0, hours: 0, minutes: 0, seconds: 0 });

  useEffect(() => {
    const updateCountdown = () => {
      const now = new Date().getTime();
      const difference = targetDate.getTime() - now;

      if (difference > 0) {
        const days = Math.floor(difference / (1000 * 60 * 60 * 24));
        const hours = Math.floor((difference % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((difference % (1000 * 60 * 60)) / (1000 * 60));
        const seconds = Math.floor((difference % (1000 * 60)) / 1000);

        setTimeLeft({ days, hours, minutes, seconds });
      } else {
        setTimeLeft({ days: 0, hours: 0, minutes: 0, seconds: 0 });
      }
    };

    updateCountdown();
    const interval = setInterval(updateCountdown, 1000);
    return () => clearInterval(interval);
  }, [targetDate]);

  // ðŸ“… TÃ¼m Program SeanslarÄ±nÄ± Derleme ve Saate GÃ¶re SÄ±ralama
  const sortedSessionsList = useMemo(() => {
    let list: any[] = [];

    if (Array.isArray(sessions)) {
      list = [...sessions];
    } else if (sessions && typeof sessions === "object") {
      Object.values(sessions).forEach((val) => {
        if (Array.isArray(val)) list = [...list, ...val];
        else if (val && typeof val === "object") list.push(val);
      });
    }

    if (dailyPlans && typeof dailyPlans === "object") {
      Object.values(dailyPlans).forEach((p: any) => {
        const items = p?.items || p?.tasks || p?.topics || [];
        if (Array.isArray(items)) {
          list = [...list, ...items];
        }
      });
    }

    return list.sort((a, b) => {
      const timeA = a.startTime || a.time || "00:00";
      const timeB = b.startTime || b.time || "00:00";
      return timeA.localeCompare(timeB);
    });
  }, [sessions, dailyPlans]);

  const planStats = useMemo(() => {
    if (sortedSessionsList.length === 0) return { total: 0, completed: 0, pct: 0 };
    const total = sortedSessionsList.length;
    const completed = sortedSessionsList.filter((s) => !!(s.completed || s.isDone || s.done)).length;
    const pct = Math.round((completed / total) * 100);
    return { total, completed, pct };
  }, [sortedSessionsList]);

  const navigateTo = (path: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push(path as any);
  };

  const handleAiNavigation = (path: string, featureName: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    if (isPremium) {
      router.push(path as any);
    } else {
      setLockedFeatureName(featureName);
      setLockModalVisible(true);
    }
  };

  const handleToggleTask = (item: any) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (toggleSession && item.id) {
      toggleSession(item.id);
    } else if (toggleDailyPlanTask && item.id) {
      toggleDailyPlanTask(item.id);
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: botPad, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        {/* ðŸ‘‹ KarÅŸÄ±lama BaÅŸlÄ±ÄŸÄ± */}
        <View style={styles.headerRow}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={[styles.greeting, { color: colors.foreground }]} numberOfLines={1}>
              HoÅŸ geldin{profile?.name ? `, ${profile.name}` : ""} ðŸ‘‹
            </Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]} numberOfLines={1}>
              BugÃ¼n hedeflerine bir adÄ±m daha yaklaÅŸ!
            </Text>
          </View>
          <TouchableOpacity
            style={[styles.profileIconBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => navigateTo("/(tabs)/settings")}
          >
            <Feather name="user" size={20} color={colors.foreground} />
          </TouchableOpacity>
        </View>

        {/* â±ï¸ SÄ±nav Geri SayÄ±m SayacÄ± */}
        <View style={[styles.countdownCard, { backgroundColor: colors.primary }]}>
          <View style={styles.countdownHeader}>
            <View style={styles.countdownBadge}>
              <Text style={styles.countdownBadgeText}>YKS 2027</Text>
            </View>
            <Text style={styles.countdownTitle}>SÄ±nava Kalan SÃ¼re</Text>
          </View>

          <View style={styles.timeGrid}>
            <View style={styles.timeBox}>
              <Text style={styles.timeNum}>{timeLeft.days}</Text>
              <Text style={styles.timeLabel}>GÃœN</Text>
            </View>
            <Text style={styles.timeColon}>:</Text>
            <View style={styles.timeBox}>
              <Text style={styles.timeNum}>{String(timeLeft.hours).padStart(2, "0")}</Text>
              <Text style={styles.timeLabel}>SAAT</Text>
            </View>
            <Text style={styles.timeColon}>:</Text>
            <View style={styles.timeBox}>
              <Text style={styles.timeNum}>{String(timeLeft.minutes).padStart(2, "0")}</Text>
              <Text style={styles.timeLabel}>DK</Text>
            </View>
            <Text style={styles.timeColon}>:</Text>
            <View style={styles.timeBox}>
              <Text style={styles.timeNum}>{String(timeLeft.seconds).padStart(2, "0")}</Text>
              <Text style={styles.timeLabel}>SN</Text>
            </View>
          </View>
        </View>

        {/* ðŸ“… GÃ¼nlÃ¼k Ã‡alÄ±ÅŸma ProgramÄ± KartÄ± */}
        <View style={[styles.planCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.planHeader}>
            <View style={styles.planHeaderMain}>
              <View style={[styles.planIconCircle, { backgroundColor: colors.primary + "15" }]}>
                <Feather name="calendar" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1, justifyContent: "center" }}>
                <Text style={[styles.planTitle, { color: colors.foreground }]} numberOfLines={1}>
                  GÃ¼nÃ¼n ProgramÄ±
                </Text>
                <Text style={[styles.planSub, { color: colors.mutedForeground }]} numberOfLines={1}>
                  {planStats.total > 0
                    ? `${planStats.completed}/${planStats.total} tamamlandÄ± (%${planStats.pct})`
                    : "Plan oluÅŸturulmadÄ±"}
                </Text>
              </View>
            </View>
            
            <TouchableOpacity
              style={[styles.planActionBtn, { backgroundColor: colors.secondary }]}
              onPress={() => navigateTo("/(tabs)/plan")}
            >
              <Text style={[styles.planActionText, { color: colors.primary }]}>
                {planStats.total > 0 ? "DÃ¼zenle" : "Planla"}
              </Text>
              <Feather name="chevron-right" size={13} color={colors.primary} />
            </TouchableOpacity>
          </View>

          {planStats.total > 0 && (
            <View style={{ marginTop: 12 }}>
              <View style={[styles.planTrack, { backgroundColor: colors.border, marginBottom: 10 }]}>
                <View style={[styles.planFill, { width: `${planStats.pct}%`, backgroundColor: colors.primary }]} />
              </View>

              {/* Saate GÃ¶re SÄ±ralÄ± Ders Listesi */}
              <View style={styles.sessionListContainer}>
                {sortedSessionsList.map((item, index) => {
                  const isDone = !!(item.completed || item.isDone || item.done);
                  const timeStr = item.startTime || item.time || "--:--";
                  const durationStr = item.durationMinutes ? `${item.durationMinutes} dk` : null;

                  return (
                    <TouchableOpacity
                      key={item.id || index.toString()}
                      activeOpacity={0.7}
                      style={[
                        styles.sessionRow,
                        { borderBottomColor: colors.border },
                        index === sortedSessionsList.length - 1 && { borderBottomWidth: 0 },
                      ]}
                      onPress={() => handleToggleTask(item)}
                    >
                      <View style={styles.sessionTimeBadge}>
                        <Feather name="clock" size={10} color={colors.mutedForeground} />
                        <Text style={[styles.sessionTimeText, { color: colors.mutedForeground }]}>{timeStr}</Text>
                      </View>

                      <View style={styles.sessionContentWrapper}>
                        <Text
                          style={[
                            styles.sessionSubject,
                            {
                              color: isDone ? colors.mutedForeground : colors.foreground,
                              textDecorationLine: isDone ? "line-through" : "none",
                            },
                          ]}
                          numberOfLines={1}
                        >
                          {item.subjectName || item.title || item.name || "Ã‡alÄ±ÅŸma SeansÄ±"}
                        </Text>
                        {item.topicName ? (
                          <Text style={[styles.sessionTopic, { color: colors.mutedForeground }]} numberOfLines={1}>
                            {item.topicName} {durationStr ? `â€¢ ${durationStr}` : ""}
                          </Text>
                        ) : durationStr ? (
                          <Text style={[styles.sessionTopic, { color: colors.mutedForeground }]} numberOfLines={1}>
                            {durationStr}
                          </Text>
                        ) : null}
                      </View>

                      <View
                        style={[
                          styles.checkCircle,
                          {
                            borderColor: isDone ? colors.primary : colors.border,
                            backgroundColor: isDone ? colors.primary : "transparent",
                          },
                        ]}
                      >
                        {isDone && <Feather name="check" size={12} color="#FFF" />}
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          )}
        </View>

        {/* ðŸ¤– Yapay Zeka AsistanlarÄ± (Premium Kilitli) */}
        <Text style={[styles.sectionTitle, { color: colors.foreground, marginTop: 18 }]}>Yapay Zeka AsistanlarÄ±</Text>
        <View style={styles.gridContainer}>
          <TouchableOpacity
            style={[styles.aiCard, { backgroundColor: "#7C3AED" }]}
            activeOpacity={0.85}
            onPress={() => handleAiNavigation("/ai-coach", "AI KoÃ§")}
          >
            <View style={styles.aiHeaderRow}>
              <View style={styles.iconCircle}>
                <MaterialCommunityIcons name="robot" size={24} color="#7C3AED" />
              </View>
              {!isPremium && (
                <View style={styles.lockBadge}>
                  <Feather name="lock" size={12} color="#FFF" />
                </View>
              )}
            </View>
            <Text style={styles.aiCardTitle}>AI KoÃ§</Text>
            <Text style={styles.aiCardSub} numberOfLines={1}>Ã‡alÄ±ÅŸma rehberi & analiz</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.aiCard, { backgroundColor: "#2563EB" }]}
            activeOpacity={0.85}
            onPress={() => handleAiNavigation("/ai-teacher", "AI Ã–ÄŸretmen")}
          >
            <View style={styles.aiHeaderRow}>
              <View style={styles.iconCircle}>
                <Ionicons name="school" size={24} color="#2563EB" />
              </View>
              {!isPremium && (
                <View style={styles.lockBadge}>
                  <Feather name="lock" size={12} color="#FFF" />
                </View>
              )}
            </View>
            <Text style={styles.aiCardTitle}>AI Ã–ÄŸretmen</Text>
            <Text style={styles.aiCardSub} numberOfLines={1}>Konu anlatÄ±mÄ± & soru Ã§Ã¶zÃ¼mÃ¼</Text>
          </TouchableOpacity>
        </View>

        {/* ðŸ“Š HÄ±zlÄ± EriÅŸim & Analizler */}
        <Text style={[styles.sectionTitle, { color: colors.foreground, marginTop: 22 }]}>HÄ±zlÄ± EriÅŸim & Analizler</Text>
        <View style={styles.listContainer}>
          <TouchableOpacity
            style={[styles.menuRow, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => navigateTo("/exam-analytics")}
          >
            <View style={[styles.menuIcon, { backgroundColor: colors.primary + "15" }]}>
              <Feather name="bar-chart-2" size={20} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitle, { color: colors.foreground }]} numberOfLines={1}>Deneme Analizi</Text>
              <Text style={[styles.menuSub, { color: colors.mutedForeground }]} numberOfLines={1}>Net takibi ve performans grafikleri</Text>
            </View>
            <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.menuRow, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => navigateTo("/mock-exams")}
          >
            <View style={[styles.menuIcon, { backgroundColor: "#05966915" }]}>
              <Feather name="file-text" size={20} color="#059669" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitle, { color: colors.foreground }]} numberOfLines={1}>Deneme SÄ±navlarÄ±</Text>
              <Text style={[styles.menuSub, { color: colors.mutedForeground }]} numberOfLines={1}>TYT & AYT denemelerini kaydet</Text>
            </View>
            <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.menuRow, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => navigateTo("/achievements")}
          >
            <View style={[styles.menuIcon, { backgroundColor: "#D9770615" }]}>
              <Feather name="award" size={20} color="#D97706" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitle, { color: colors.foreground }]} numberOfLines={1}>BaÅŸarÄ±lar & Rozetler</Text>
              <Text style={[styles.menuSub, { color: colors.mutedForeground }]} numberOfLines={1}>KazanÄ±lan rozetler ve istatistikler</Text>
            </View>
            <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.menuRow, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => navigateTo("/premium")}
          >
            <View style={[styles.menuIcon, { backgroundColor: "#DC262615" }]}>
              <Feather name="star" size={20} color="#DC2626" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitle, { color: colors.foreground }]} numberOfLines={1}>Premium KulÃ¼bÃ¼</Text>
              <Text style={[styles.menuSub, { color: colors.mutedForeground }]} numberOfLines={1}>Abonelik ve avantajlÄ± Ã¶zellikler</Text>
            </View>
            <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
          </TouchableOpacity>
        </View>
      </ScrollView>

      {/* ðŸ”’ Ã–zel TasarÄ±m Premium Kilit ModalÄ± */}
      <Modal
        visible={lockModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setLockModalVisible(false)}
      >
        <TouchableOpacity
          style={modalStyles.overlay}
          activeOpacity={1}
          onPress={() => setLockModalVisible(false)}
        >
          <View style={[modalStyles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={[modalStyles.iconBg, { backgroundColor: colors.primary + "15" }]}>
              <Feather name="lock" size={28} color={colors.primary} />
            </View>

            <Text style={[modalStyles.title, { color: colors.foreground }]}>Premium Ã–zellik ðŸ”’</Text>
            <Text style={[modalStyles.desc, { color: colors.mutedForeground }]}>
              {lockedFeatureName} Ã¶zelliÄŸini kullanabilmek ve yapay zeka desteÄŸinden faydalanmak iÃ§in Premium KulÃ¼bÃ¼'ne katÄ±lman gerekiyor.
            </Text>

            <TouchableOpacity
              style={[modalStyles.primaryBtn, { backgroundColor: colors.primary }]}
              activeOpacity={0.85}
              onPress={() => {
                setLockModalVisible(false);
                router.push("/premium");
              }}
            >
              <Text style={modalStyles.primaryBtnText}>Premium'a GeÃ§</Text>
              <Feather name="arrow-right" size={16} color="#FFF" />
            </TouchableOpacity>

            <TouchableOpacity
              style={[modalStyles.secondaryBtn, { backgroundColor: colors.secondary }]}
              activeOpacity={0.8}
              onPress={() => setLockModalVisible(false)}
            >
              <Text style={[modalStyles.secondaryBtnText, { color: colors.mutedForeground }]}>VazgeÃ§</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const modalStyles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    elevation: 8,
  },
  iconBg: {
    width: 60,
    height: 60,
    borderRadius: 20,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
    marginBottom: 8,
    textAlign: "center",
  },
  desc: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
    textAlign: "center",
    lineHeight: 19,
    marginBottom: 20,
  },
  primaryBtn: {
    width: "100%",
    height: 46,
    borderRadius: 14,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    marginBottom: 10,
  },
  primaryBtnText: {
    color: "#FFFFFF",
    fontSize: 14,
    fontFamily: "Inter_600SemiBold",
  },
  secondaryBtn: {
    width: "100%",
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  secondaryBtnText: {
    fontSize: 13,
    fontFamily: "Inter_500Medium",
  },
});

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 16 },
  greeting: { fontSize: 24, fontFamily: "Inter_700Bold", marginBottom: 2 },
  subtitle: { fontSize: 13, fontFamily: "Inter_400Regular" },
  profileIconBtn: { width: 42, height: 42, borderRadius: 14, borderWidth: 1, alignItems: "center", justifyContent: "center" },

  countdownCard: { borderRadius: 20, padding: 16, marginBottom: 14, elevation: 3 },
  countdownHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 12 },
  countdownBadge: { backgroundColor: "rgba(255,255,255,0.2)", paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  countdownBadgeText: { color: "#FFF", fontSize: 11, fontFamily: "Inter_700Bold" },
  countdownTitle: { color: "#FFF", fontSize: 14, fontFamily: "Inter_600SemiBold" },

  timeGrid: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 4 },
  timeBox: { flex: 1, alignItems: "center", backgroundColor: "rgba(255,255,255,0.15)", borderRadius: 12, paddingVertical: 8 },
  timeNum: { color: "#FFF", fontSize: 20, fontFamily: "Inter_700Bold", lineHeight: 24 },
  timeLabel: { color: "rgba(255,255,255,0.85)", fontSize: 9, fontFamily: "Inter_600SemiBold", marginTop: 2, letterSpacing: 0.5 },
  timeColon: { color: "#FFF", fontSize: 18, fontFamily: "Inter_700Bold", marginHorizontal: 2, opacity: 0.7 },

  planCard: { borderRadius: 18, borderWidth: 1, padding: 14, marginBottom: 16 },
  planHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 8 },
  planHeaderMain: { flexDirection: "row", alignItems: "center", gap: 10, flex: 1 },
  planIconCircle: { width: 36, height: 36, borderRadius: 10, alignItems: "center", justifyContent: "center" },
  planTitle: { fontSize: 15, fontFamily: "Inter_700Bold" },
  planSub: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  planActionBtn: { flexDirection: "row", alignItems: "center", gap: 3, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, flexShrink: 0 },
  planActionText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  planTrack: { height: 6, borderRadius: 3, overflow: "hidden" },
  planFill: { height: "100%", borderRadius: 3 },

  sessionListContainer: { gap: 2 },
  sessionRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  sessionTimeBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(150,150,150,0.1)",
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: 6,
  },
  sessionTimeText: { fontSize: 11, fontFamily: "Inter_600SemiBold" },
  sessionContentWrapper: { flex: 1 },
  sessionSubject: { fontSize: 13, fontFamily: "Inter_600SemiBold" },
  sessionTopic: { fontSize: 11, fontFamily: "Inter_400Regular", marginTop: 2 },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    alignItems: "center",
    justifyContent: "center",
  },

  sectionTitle: { fontSize: 16, fontFamily: "Inter_700Bold", marginBottom: 12 },
  gridContainer: { flexDirection: "row", gap: 12 },
  aiCard: { flex: 1, borderRadius: 18, padding: 14, justifyContent: "space-between", minHeight: 115, elevation: 3 },
  aiHeaderRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  iconCircle: { width: 36, height: 36, borderRadius: 12, backgroundColor: "#FFFFFF", alignItems: "center", justifyContent: "center" },
  lockBadge: { width: 24, height: 24, borderRadius: 12, backgroundColor: "rgba(0,0,0,0.3)", alignItems: "center", justifyContent: "center" },
  aiCardTitle: { fontSize: 15, fontFamily: "Inter_700Bold", color: "#FFFFFF", marginTop: 8 },
  aiCardSub: { fontSize: 11, fontFamily: "Inter_400Regular", color: "rgba(255,255,255,0.85)", marginTop: 2 },

  listContainer: { gap: 10 },
  menuRow: { flexDirection: "row", alignItems: "center", padding: 14, borderRadius: 16, borderWidth: 1, gap: 12 },
  menuIcon: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  menuTitle: { fontSize: 15, fontFamily: "Inter_600SemiBold" },
  menuSub: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
});



