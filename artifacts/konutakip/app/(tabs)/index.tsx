import { StudyBanner } from "@/components/StudyBanner";
import { AI_FEATURES_ENABLED } from "@/constants/features";
import { usePremium } from "@/contexts/PremiumContext";
import { useBilling } from "@/contexts/BillingContext";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Circle } from "react-native-svg";
import { Feather, Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import * as Haptics from "expo-haptics";
import React, { useCallback, useMemo, useState } from "react";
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

import { AYT_EXAM_DATE, AYT_SUBJECTS_BY_FIELD, TYT_EXAM_DATE, TYT_SUBJECTS } from "@/data/subjects";
import { nextQuote } from "@/data/quotes";
import { getSubjectsProgressUnits } from "@/utils/progress/curriculumProgress";

const EXAMS = [
  { label: "TYT", date: TYT_EXAM_DATE, gradient: ["#286FF1", "#1547B9"] as const, color: "#438AFF" },
  { label: "AYT", date: AYT_EXAM_DATE, gradient: ["#783BF2", "#4D19BD"] as const, color: "#A773FF" },
];

function CountdownCards() {
  const [now, setNow] = useState(Date.now);
  useFocusEffect(useCallback(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []));

  return (
    <View style={styles.dashboardRow}>
      {EXAMS.map(({ label, date, gradient }) => {
        const remaining = Math.max(0, Math.floor((date.getTime() - now) / 1000));
        const days = Math.floor(remaining / 86400);
        const clock = [Math.floor(remaining / 3600) % 24, Math.floor(remaining / 60) % 60, remaining % 60]
          .map((value) => String(value).padStart(2, "0")).join(":");
        return (
          <LinearGradient key={label} colors={gradient} style={[styles.dashboardTile, styles.countdownTile]}>
            <Text style={styles.examLabel}>{label} 2027</Text>
            <Text style={styles.countdownDays}>{days}</Text>
            <Text style={styles.examLabel}>GÜN KALDI</Text>
            <Text style={styles.countdownClock}>{clock}</Text>
          </LinearGradient>
        );
      })}
    </View>
  );
}

export default function HomeScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { profile, sessions, completeSession, studyStreak, topicCompletion, subtopicCompletion } = useApp();
  const { isPremium } = usePremium();
  const { adFree } = useBilling();
  const [quote, setQuote] = useState<Awaited<ReturnType<typeof nextQuote>> | null>(null);
  useFocusEffect(useCallback(() => {
    let active = true;
    void nextQuote().then((value) => { if (active) setQuote(value); });
    return () => { active = false; };
  }, []));
  const [lockModalVisible, setLockModalVisible] = useState(false);
  const [lockedFeatureName, setLockedFeatureName] = useState("");
  const [today, setToday] = useState(() => new Date());
  useFocusEffect(useCallback(() => {
    setToday(new Date());
  }, []));

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const botPad = insets.bottom + (Platform.OS === "web" ? 34 : 0) + 90;
  const dateKey = today.toISOString().slice(0, 10);

  const sortedSessionsList = useMemo(() => sessions
    .filter((session) => session.repeatType === "one_time" ? session.date === dateKey
      : session.repeatType === "every_day" || session.weekdays?.includes(today.getDay()))
    .map((session) => ({
      ...session,
      completed: session.repeatType === "one_time" ? session.completed : !!session.completedDates?.includes(dateKey),
    }))
    .sort((a, b) => a.time.localeCompare(b.time)), [sessions, dateKey, today]);
  const total = sortedSessionsList.length;
  const completed = sortedSessionsList.filter((session) => session.completed).length;
  const planStats = { total, completed, pct: total ? Math.round(completed / total * 100) : 0 };
  const field = profile?.studyField;
  const progress = useMemo(() => [TYT_SUBJECTS, field ? AYT_SUBJECTS_BY_FIELD[field] ?? [] : []]
    .map((subjects) => getSubjectsProgressUnits(subjects, topicCompletion, subtopicCompletion)),
    [field, topicCompletion, subtopicCompletion]);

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

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: botPad, paddingHorizontal: 20 }}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.headerRow}>
          <View style={{ flex: 1, paddingRight: 8 }}>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              Merhaba{profile?.name ? `, ${profile.name}` : ""},
            </Text>
            <Text style={[styles.greeting, { color: colors.foreground }]}>KonuTakip</Text>
            {adFree === true && <Text style={[styles.examLabel, { color: colors.gold, marginTop: 4 }]}>★ Premium Reklamsız</Text>}
          </View>
          <View style={[styles.streak, { backgroundColor: colors.warning + "22" }]} accessibilityLabel={`${studyStreak} günlük seri`}>
            <Ionicons name="flame" size={19} color={colors.warning} />
            <Text style={[styles.examLabel, { color: colors.warning }]}>{studyStreak}</Text>
          </View>
        </View>

        {quote && <View style={[styles.quote, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={{ flexDirection: "row", justifyContent: "space-between", alignItems: "center" }}>
            <Feather name="message-circle" size={19} color={colors.tint} />
            <TouchableOpacity accessibilityRole="button" accessibilityLabel="Başka bir söz göster" hitSlop={10} onPress={() => void nextQuote().then(setQuote)}>
              <Feather name="shuffle" size={17} color={colors.tint} />
            </TouchableOpacity>
          </View>
          <Text style={[styles.quoteText, { color: colors.foreground }]}>“{quote.text}”</Text>
          <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>— {quote.author} · {quote.work}</Text>
        </View>}

        {studyStreak > 0 && (
          <View style={[styles.encouragement, { backgroundColor: colors.secondary }]}>
            <Ionicons name="flame" size={27} color={colors.warning} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.examLabel, { color: colors.foreground }]}>Çalışma serin devam ediyor</Text>
              <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>{studyStreak} gündür düzenli çalışıyorsun.</Text>
            </View>
          </View>
        )}

        <Text style={[styles.dashboardHeading, { color: colors.foreground }]}>Sınava Geri Sayım</Text>
        <CountdownCards />

        <Text style={[styles.dashboardHeading, { color: colors.foreground }]}>Konu İlerlemesi</Text>
        <View style={styles.dashboardRow}>
          {EXAMS.map(({ label, color }, index) => (
            <TouchableOpacity key={label} onPress={() => navigateTo("/(tabs)/subjects")}
              style={[styles.dashboardTile, styles.progressTile, { backgroundColor: colors.card, borderColor: colors.border }]}
              accessibilityLabel={`${label} yüzde ${progress[index].percentage} tamamlandı, konuları aç`}>
              <View style={styles.ring}>
                <Svg width={76} height={76} viewBox="0 0 76 76">
                  <Circle cx={38} cy={38} r={32} stroke={colors.premiumGold ? colors.goldBorder : colors.border} strokeWidth={7} fill="none" />
                  {progress[index].percentage > 0 && (
                    <Circle cx={38} cy={38} r={32} stroke={color} strokeWidth={7} fill="none"
                      strokeLinecap="round" strokeDasharray={2 * Math.PI * 32}
                      strokeDashoffset={2 * Math.PI * 32 * (1 - progress[index].percentage / 100)}
                      rotation={-90} originX={38} originY={38} />
                  )}
                </Svg>
                <Text style={[styles.ringText, { color }]}>{progress[index].percentage}%</Text>
              </View>
              <Text style={[styles.examLabel, { color: colors.foreground }]}>{label}</Text>
              <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>tamamlandı</Text>
            </TouchableOpacity>
          ))}
        </View>

        {/* 📅 Günlük Çalışma Programı Kartı */}
        <View style={[styles.planCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.planHeader}>
            <View style={styles.planHeaderMain}>
              <View style={[styles.planIconCircle, { backgroundColor: colors.primary + "15" }]}>
                <Feather name="calendar" size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1, justifyContent: "center" }}>
                <Text style={[styles.planTitle, { color: colors.foreground }]} numberOfLines={1}>
                  Günün Programı
                </Text>
                <Text style={[styles.planSub, { color: colors.mutedForeground }]} numberOfLines={1}>
                  {planStats.total > 0
                    ? `${planStats.completed}/${planStats.total} tamamlandı (%${planStats.pct})`
                    : "Plan oluşturulmadı"}
                </Text>
              </View>
            </View>
            
            <TouchableOpacity
              style={[styles.planActionBtn, { backgroundColor: colors.secondary }]}
              onPress={() => navigateTo("/(tabs)/plan")}
            >
              <Text style={[styles.planActionText, { color: colors.primary }]}>
                {planStats.total > 0 ? "Düzenle" : "Planla"}
              </Text>
              <Feather name="chevron-right" size={13} color={colors.primary} />
            </TouchableOpacity>
          </View>

          {planStats.total > 0 && (
            <View style={{ marginTop: 12 }}>
              <View style={[styles.planTrack, { backgroundColor: colors.border, marginBottom: 10 }]}>
                <View style={[styles.planFill, { width: `${planStats.pct}%`, backgroundColor: colors.primary }]} />
              </View>

              {/* Saate Göre Sıralı Ders Listesi */}
              <View style={styles.sessionListContainer}>
                {sortedSessionsList.map((item, index) => {
                  const isDone = item.completed;
                  const timeStr = item.time;

                  return (
                    <TouchableOpacity
                      key={item.id || index.toString()}
                      activeOpacity={0.7}
                      style={[
                        styles.sessionRow,
                        { borderBottomColor: colors.border },
                        index === sortedSessionsList.length - 1 && { borderBottomWidth: 0 },
                      ]}
                      disabled={isDone}
                      onPress={() => {
                        void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                        completeSession(item.id);
                      }}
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
                          {item.subjectName}
                        </Text>
                        {item.topic ? (
                          <Text style={[styles.sessionTopic, { color: colors.mutedForeground }]} numberOfLines={1}>
                            {item.topic}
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

        {/* 🤖 Yapay Zeka Asistanları (Premium Kilitli) */}
        {AI_FEATURES_ENABLED && (<>
        <Text style={[styles.sectionTitle, { color: colors.foreground, marginTop: 18 }]}>Yapay Zeka Asistanları</Text>
        <View style={styles.gridContainer}>
          <TouchableOpacity
            style={[styles.aiCard, { backgroundColor: "#7C3AED" }]}
            activeOpacity={0.85}
            onPress={() => handleAiNavigation("/ai-coach", "AI Koç")}
            accessibilityLabel={isPremium ? "AI Koç" : "AI Koç, Premium kilitli"}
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
            <Text style={styles.aiCardTitle}>AI Koç</Text>
            <Text style={styles.aiCardSub} numberOfLines={1}>Çalışma rehberi & analiz</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.aiCard, { backgroundColor: "#2563EB" }]}
            activeOpacity={0.85}
            onPress={() => handleAiNavigation("/ai-teacher", "AI Öğretmen")}
            accessibilityLabel={isPremium ? "AI Öğretmen" : "AI Öğretmen, Premium kilitli"}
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
            <Text style={styles.aiCardTitle}>AI Öğretmen</Text>
            <Text style={styles.aiCardSub} numberOfLines={1}>Konu anlatımı & soru çözümü</Text>
          </TouchableOpacity>
        </View>

        </>)}

        {/* 📊 Hızlı Erişim & Analizler */}
        <Text style={[styles.sectionTitle, { color: colors.foreground, marginTop: 22 }]}>Hızlı Erişim & Analizler</Text>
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
              <Text style={[styles.menuTitle, { color: colors.foreground }]} numberOfLines={1}>Deneme Sınavları</Text>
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
              <Text style={[styles.menuTitle, { color: colors.foreground }]} numberOfLines={1}>Başarılar & Rozetler</Text>
              <Text style={[styles.menuSub, { color: colors.mutedForeground }]} numberOfLines={1}>Kazanılan rozetler ve istatistikler</Text>
            </View>
            <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
          </TouchableOpacity>

          {AI_FEATURES_ENABLED && (
          <TouchableOpacity
            style={[styles.menuRow, { backgroundColor: colors.card, borderColor: colors.border }]}
            onPress={() => navigateTo("/premium")}
          >
            <View style={[styles.menuIcon, { backgroundColor: "#DC262615" }]}>
              <Feather name="star" size={20} color="#DC2626" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.menuTitle, { color: colors.foreground }]} numberOfLines={1}>Premium Kulübü</Text>
              <Text style={[styles.menuSub, { color: colors.mutedForeground }]} numberOfLines={1}>Abonelik ve avantajlı özellikler</Text>
            </View>
            <Feather name="chevron-right" size={20} color={colors.mutedForeground} />
          </TouchableOpacity>
          )}
        </View>
        {!lockModalVisible && <StudyBanner placement="home" />}
      </ScrollView>

      {/* 🔒 Özel Tasarım Premium Kilit Modalı */}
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

            <Text style={[modalStyles.title, { color: colors.foreground }]}>Premium Özellik 🔒</Text>
            <Text style={[modalStyles.desc, { color: colors.mutedForeground }]}>
              {lockedFeatureName} özelliğini kullanabilmek ve yapay zeka desteğinden faydalanmak için Premium Kulübü'ne katılman gerekiyor.
            </Text>

            <TouchableOpacity
              style={[modalStyles.primaryBtn, { backgroundColor: colors.primary }]}
              activeOpacity={0.85}
              onPress={() => {
                setLockModalVisible(false);
                router.push("/premium");
              }}
            >
              <Text style={modalStyles.primaryBtnText}>Premium'a Geç</Text>
              <Feather name="arrow-right" size={16} color="#FFF" />
            </TouchableOpacity>

            <TouchableOpacity
              style={[modalStyles.secondaryBtn, { backgroundColor: colors.secondary }]}
              activeOpacity={0.8}
              onPress={() => setLockModalVisible(false)}
            >
              <Text style={[modalStyles.secondaryBtnText, { color: colors.mutedForeground }]}>Vazgeç</Text>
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

  dashboardRow: { flexDirection: "row", gap: 10, marginBottom: 16 },
  dashboardHeading: { fontSize: 17, fontFamily: "Inter_700Bold", marginBottom: 10 },
  dashboardTile: { flex: 1, minWidth: 0, borderRadius: 19, alignItems: "center", padding: 12 },
  countdownTile: { paddingVertical: 13 },
  progressTile: { borderWidth: 1, gap: 3 },
  examLabel: { color: "#FFF", fontFamily: "Inter_600SemiBold", fontSize: 13 },
  countdownDays: { color: "#FFF", fontFamily: "Inter_700Bold", fontSize: 44, fontVariant: ["tabular-nums"] },
  countdownClock: { color: "#FFF", fontFamily: "Inter_600SemiBold", fontVariant: ["tabular-nums"], backgroundColor: "#0003", borderRadius: 8, paddingHorizontal: 9, paddingVertical: 4, marginTop: 8 },
  ring: { width: 76, height: 76, alignItems: "center", justifyContent: "center" },
  ringText: { position: "absolute", fontSize: 20, fontFamily: "Inter_700Bold" },
  streak: { flexDirection: "row", gap: 4, alignItems: "center", borderRadius: 20, paddingHorizontal: 10, paddingVertical: 7 },
  quote: { borderWidth: 1, borderRadius: 18, padding: 14, gap: 6, marginBottom: 16 },
  encouragement: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 16, padding: 12, marginBottom: 16 },
  quoteText: { fontSize: 14, lineHeight: 21, fontFamily: "Inter_500Medium" },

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



