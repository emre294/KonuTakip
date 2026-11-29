import { StudyBanner } from "@/components/StudyBanner";
import { LinearGradient } from "expo-linear-gradient";
import { Feather, Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import React, { useCallback, useMemo, useState, useEffect, useRef } from "react";
import {
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApp } from "@/contexts/AppContext";
import { AYT_SUBJECTS_BY_FIELD, FIELD_LABELS, Subject, TYT_SUBJECTS } from "@/data/subjects";
import { useColors } from "@/hooks/useColors";
import { getSubjectProgressUnits, getSubjectsProgressUnits } from "@/utils/progress/curriculumProgress";

interface ReminderModalProps {
  visible: boolean;
  topicName: string;
  subjectName: string;
  currentInterval: 3 | 5 | 7 | null;
  onSelect: (interval: 3 | 5 | 7) => void;
  onRemove: () => void;
  onClose: () => void;
  colors: ReturnType<typeof import("@/hooks/useColors").useColors>;
}

function ReminderModal({
  visible, topicName, subjectName, currentInterval,
  onSelect, onRemove, onClose, colors,
}: ReminderModalProps) {
  const intervals: (3 | 5 | 7)[] = [3, 5, 7];
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={rStyles.overlay} activeOpacity={1} onPress={onClose} />
      <View style={[rStyles.sheet, { backgroundColor: colors.card }]}>
        <View style={[rStyles.header, { borderBottomColor: colors.border }]}>
          <View style={[rStyles.bellCircle, { backgroundColor: colors.warning + "20" }]}>
            <Feather name="bell" size={20} color={colors.warning} />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[rStyles.title, { color: colors.foreground }]}>Konu Hatırlatması</Text>
            <Text style={[rStyles.subtitle, { color: colors.mutedForeground }]} numberOfLines={1}>
              {subjectName} › {topicName}
            </Text>
          </View>
          <TouchableOpacity onPress={onClose}>
            <Feather name="x" size={20} color={colors.mutedForeground} />
          </TouchableOpacity>
        </View>

        <Text style={[rStyles.prompt, { color: colors.mutedForeground }]}>
          Kaç günde bir hatırlatılsın?
        </Text>

        {intervals.map((interval) => {
          const active = currentInterval === interval;
          return (
            <TouchableOpacity
              key={interval}
              onPress={() => { onSelect(interval); onClose(); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium); }}
              style={[
                rStyles.option,
                { backgroundColor: active ? colors.warning + "15" : colors.secondary, borderColor: active ? colors.warning : "transparent" },
              ]}
            >
              <Feather name="clock" size={16} color={active ? colors.warning : colors.mutedForeground} />
              <Text style={[rStyles.optionText, { color: active ? colors.warning : colors.foreground }]}>
                Her {interval} günde bir hatırlat
              </Text>
              {active && <Feather name="check" size={16} color={colors.warning} />}
            </TouchableOpacity>
          );
        })}

        {currentInterval && (
          <TouchableOpacity
            onPress={() => { onRemove(); onClose(); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
            style={[rStyles.removeBtn, { borderColor: colors.destructive + "60" }]}
          >
            <Feather name="bell-off" size={15} color={colors.destructive} />
            <Text style={[rStyles.removeBtnText, { color: colors.destructive }]}>Hatırlatmayı kaldır</Text>
          </TouchableOpacity>
        )}
      </View>
    </Modal>
  );
}

interface TopicRowProps {
  topicId: string;
  topicName: string;
  completed: boolean;
  solvedCount: number;
  hasReminder: boolean;
  onToggle: () => void;
  onSetSolved: (count: number) => void;
  onBellPress: () => void;
  colors: ReturnType<typeof import("@/hooks/useColors").useColors>;
}

const TopicRow = React.memo(function TopicRow({
  topicId, topicName, completed, solvedCount, hasReminder,
  onToggle, onSetSolved, onBellPress, colors,
}: TopicRowProps) {
  const [localCount, setLocalCount] = useState(solvedCount > 0 ? String(solvedCount) : "");

  useEffect(() => {
    setLocalCount(solvedCount > 0 ? String(solvedCount) : "");
  }, [solvedCount]);

  const handlePress = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    onToggle();
  }, [onToggle]);

  const handleBlur = useCallback(() => {
    const n = parseInt(localCount.replace(/[^0-9]/g, "")) || 0;
    if (n !== solvedCount) {
      onSetSolved(n);
    }
  }, [localCount, onSetSolved, solvedCount]);

  return (
    <View style={[styles.topicRow, { borderBottomColor: colors.border }]}>
      <TouchableOpacity onPress={handlePress} activeOpacity={0.7} style={styles.topicCheckBtn}>
        <View style={[
          styles.topicCheck,
          { borderColor: completed ? colors.success : colors.border, backgroundColor: completed ? colors.success : "transparent" },
        ]}>
          {completed && <Feather name="check" size={11} color="#fff" />}
        </View>
      </TouchableOpacity>

      <Text
        style={[styles.topicName, { color: completed ? colors.mutedForeground : colors.foreground, textDecorationLine: completed ? "line-through" : "none" }]}
        numberOfLines={2}
      >
        {topicName}
      </Text>

      <View style={styles.topicRight}>
        <TextInput
          style={[
            styles.solvedInput,
            { backgroundColor: colors.secondary, color: colors.foreground, borderColor: colors.border },
            (parseInt(localCount) || 0) >= 10000 ? { fontSize: 10 } : (parseInt(localCount) || 0) >= 1000 ? { fontSize: 11 } : null,
            Platform.OS === "android" && { textAlignVertical: "center", includeFontPadding: false, paddingVertical: 0 },
          ]}
          value={localCount}
          onChangeText={setLocalCount}
          onBlur={handleBlur}
          keyboardType="number-pad"
          placeholder="0"
          placeholderTextColor={colors.mutedForeground}
          maxLength={5}
          selectTextOnFocus
        />
        <Text style={[styles.soruLabel, { color: colors.mutedForeground }]}>soru</Text>
        <TouchableOpacity onPress={onBellPress} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}>
          <Feather
            name={hasReminder ? "bell" : "bell-off"}
            size={14}
            color={hasReminder ? colors.warning : colors.border}
          />
        </TouchableOpacity>
      </View>
    </View>
  );
});

interface TopicWithSubtopicsProps {
  topicId: string;
  topicName: string;
  subjectName: string;
  subtopics?: Array<{ id: string; name: string }>;
  completed: boolean;
  solvedCount: number;
  hasReminder: boolean;
  subtopicCompletion: Record<string, boolean>;
  onToggle: (topicId: string) => void;
  onToggleSubtopic: (topicId: string, subtopicId: string) => void;
  onSetSolved: (topicId: string, count: number) => void;
  onBellPress: (topicId: string, topicName: string, subjectName: string) => void;
  colors: ReturnType<typeof import("@/hooks/useColors").useColors>;
}

const TopicWithSubtopics = React.memo(function TopicWithSubtopics({
  topicId, topicName, subjectName, subtopics, completed, solvedCount,
  hasReminder, subtopicCompletion, onToggle, onToggleSubtopic, onSetSolved, onBellPress, colors,
}: TopicWithSubtopicsProps) {
  const [expanded, setExpanded] = useState(false);
  const hasSubtopics = Array.isArray(subtopics) && subtopics.length > 0;

  const completedCount = useMemo(
    () => subtopics?.filter((s) => !!subtopicCompletion[s.id]).length ?? 0,
    [subtopics, subtopicCompletion]
  );

  const percentage = useMemo(
    () => hasSubtopics ? Math.round((completedCount / subtopics!.length) * 100) : completed ? 100 : 0,
    [completed, completedCount, hasSubtopics, subtopics]
  );

  return (
    <View>
      <TopicRow
        topicId={topicId}
        topicName={topicName}
        completed={completed}
        solvedCount={solvedCount}
        hasReminder={hasReminder}
        onToggle={() => onToggle(topicId)}
        onSetSolved={(c) => onSetSolved(topicId, c)}
        onBellPress={() => onBellPress(topicId, topicName, subjectName)}
        colors={colors}
      />

      {hasSubtopics && (
        <>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => { setExpanded(!expanded); Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light); }}
            style={[styles.subtopicToggle, { backgroundColor: colors.secondary + "66", borderBottomColor: colors.border }]}
          >
            <View style={styles.subtopicToggleLeft}>
              <Ionicons name="list-outline" size={14} color={completedCount > 0 ? colors.primary : colors.mutedForeground} />
              <Text style={[styles.subtopicToggleText, { color: completedCount > 0 ? colors.primary : colors.mutedForeground }]}>
                {completedCount}/{subtopics!.length} alt kazanım
              </Text>
            </View>

            <View style={styles.subtopicToggleRight}>
              <View style={[styles.subtopicMiniTrack, { backgroundColor: colors.border }]}>
                <View style={[styles.subtopicMiniFill, { width: `${percentage}%`, backgroundColor: completed ? colors.success : colors.primary }]} />
              </View>
              <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={15} color={colors.mutedForeground} />
            </View>
          </TouchableOpacity>

          {expanded && (
            <View style={[styles.subtopicList, { backgroundColor: colors.secondary + "33", borderBottomColor: colors.border }]}>
              {subtopics!.map((subtopic, index) => {
                const isCompleted = !!subtopicCompletion[subtopic.id];
                return (
                  <TouchableOpacity
                    key={subtopic.id}
                    activeOpacity={0.72}
                    onPress={() => onToggleSubtopic(topicId, subtopic.id)}
                    style={[
                      styles.subtopicRow,
                      index < subtopics!.length - 1 && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
                    ]}
                  >
                    <View style={[styles.subtopicCheck, { borderColor: isCompleted ? colors.success : colors.border, backgroundColor: isCompleted ? colors.success : colors.card }]}>
                      {isCompleted && <Feather name="check" size={10} color="#FFFFFF" />}
                    </View>
                    <Text style={[styles.subtopicName, { color: isCompleted ? colors.mutedForeground : colors.foreground, textDecorationLine: isCompleted ? "line-through" : "none" }]}>
                      {subtopic.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          )}
        </>
      )}
    </View>
  );
});

interface SubjectCardProps {
  subject: Subject;
  topicCompletion: Record<string, boolean>;
  subtopicCompletion: Record<string, boolean>;
  topicSolvedQuestions: Record<string, number>;
  topicReminders: Record<string, { interval: 3 | 5 | 7; nextDate: string }>;
  onToggle: (id: string) => void;
  onToggleSubtopic: (topicId: string, subtopicId: string) => void;
  onSetSolved: (topicId: string, count: number) => void;
  onBellPress: (topicId: string, topicName: string, subjectName: string) => void;
  colors: ReturnType<typeof import("@/hooks/useColors").useColors>;
}

function areSubjectCardPropsEqual(prev: SubjectCardProps, next: SubjectCardProps) {
  if (prev.subject !== next.subject || prev.colors !== next.colors) return false;
  for (const t of prev.subject.topics) {
    if (
      !!prev.topicCompletion[t.id] !== !!next.topicCompletion[t.id] ||
      (prev.topicSolvedQuestions[t.id] ?? 0) !== (next.topicSolvedQuestions[t.id] ?? 0) ||
      !!prev.topicReminders[t.id] !== !!next.topicReminders[t.id]
    ) {
      return false;
    }
    for (const st of t.subtopics ?? []) {
      if (!!prev.subtopicCompletion[st.id] !== !!next.subtopicCompletion[st.id]) {
        return false;
      }
    }
  }
  return true;
}

const SubjectCard = React.memo(function SubjectCard({
  subject, topicCompletion, subtopicCompletion,
  topicSolvedQuestions, topicReminders, onToggle, onToggleSubtopic, onSetSolved, onBellPress, colors,
}: SubjectCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [visibleCount, setVisibleCount] = useState(8);

  const subjectProgress = useMemo(
    () => getSubjectProgressUnits(subject, topicCompletion, subtopicCompletion),
    [subject, topicCompletion, subtopicCompletion]
  );

  const completed = subjectProgress.completed;
  const total = subjectProgress.total;
  const remaining = total - completed;
  const pct = subjectProgress.percentage;

  const handleToggle = useCallback(() => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    if (!expanded) {
      setVisibleCount(8);
      setExpanded(true);
      setTimeout(() => {
        setVisibleCount(subject.topics.length);
      }, 40);
    } else {
      setExpanded(false);
    }
  }, [expanded, subject.topics.length]);

  return (
    <View style={[styles.subjectCard, { backgroundColor: colors.card }]}>
      <TouchableOpacity onPress={handleToggle} activeOpacity={0.8} style={styles.subjectHeader}>
        <View style={[styles.subjectDot, { backgroundColor: subject.color }]} />
        <View style={styles.subjectInfo}>
          <Text style={[styles.subjectName, { color: colors.foreground }]}>{subject.name}</Text>
          <View style={styles.subjectMeta}>
            <View style={[styles.progressBar, { backgroundColor: colors.border }]}>
              <View style={[styles.progressFill, { width: `${pct}%`, backgroundColor: subject.color }]} />
            </View>
          </View>
          <View style={styles.subjectStats}>
            <View style={styles.subjectStatItem}>
              <Feather name="check-circle" size={11} color={colors.success} />
              <Text style={[styles.subjectStatText, { color: colors.success }]}>{completed}</Text>
            </View>
            <Text style={[styles.subjectStatSep, { color: colors.border }]}>•</Text>
            <View style={styles.subjectStatItem}>
              <Feather name="circle" size={11} color={colors.mutedForeground} />
              <Text style={[styles.subjectStatText, { color: colors.mutedForeground }]}>{remaining} kalan</Text>
            </View>
            {pct > 0 && (
              <>
                <Text style={[styles.subjectStatSep, { color: colors.border }]}>•</Text>
                <Text style={[styles.pctText, { color: subject.color }]}>{pct}%</Text>
              </>
            )}
          </View>
        </View>
        <Ionicons name={expanded ? "chevron-up" : "chevron-down"} size={18} color={colors.mutedForeground} />
      </TouchableOpacity>

      {expanded && (
        <View style={[styles.topicsContainer, { borderTopColor: colors.border }]}>
          {subject.topics.slice(0, visibleCount).map((t) => (
            <TopicWithSubtopics
              key={t.id}
              topicId={t.id}
              topicName={t.name}
              subjectName={subject.name}
              subtopics={t.subtopics}
              completed={!!topicCompletion[t.id]}
              solvedCount={topicSolvedQuestions[t.id] ?? 0}
              hasReminder={!!topicReminders[t.id]}
              subtopicCompletion={subtopicCompletion}
              onToggle={onToggle}
              onToggleSubtopic={onToggleSubtopic}
              onSetSolved={onSetSolved}
              onBellPress={onBellPress}
              colors={colors}
            />
          ))}
        </View>
      )}
    </View>
  );
}, areSubjectCardPropsEqual);

export default function SubjectsScreen() {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const {
    profile, topicCompletion, toggleTopic, subtopicCompletion, toggleSubtopic,
    topicSolvedQuestions, setTopicSolvedQuestion, topicReminders,
    setTopicReminder, removeTopicReminder,
  } = useApp();

  const aytSubjects = useMemo(() => profile ? AYT_SUBJECTS_BY_FIELD[profile.studyField] ?? [] : [], [profile]);
  const fieldLabel = useMemo(() => profile ? FIELD_LABELS[profile.studyField] : "AYT", [profile]);

  const bannerPositions = useRef<Record<string, number>>({});
  const sectionPositions = useRef<Record<string, number>>({});
  const viewport = useRef({ y: 0, height: 0 });
  const [reachedBanners, setReachedBanners] = useState<Record<string, boolean>>({});

  const checkBannerVisibility = useCallback(() => {
    const { y, height } = viewport.current;
    if (height <= 0) return;

    setReachedBanners((previous) => {
      const next = { ...previous };
      let changed = false;

      for (const key of ["TYT", "AYT"]) {
        const sectionY = sectionPositions.current[key];
        const bannerY = bannerPositions.current[key];
        if (sectionY === undefined || bannerY === undefined) continue;

        const position = sectionY + bannerY;
        if (!next[key] && position >= y && position < y + height) {
          next[key] = true;
          changed = true;
        }
      }

      return changed ? next : previous;
    });
  }, []);

  const [tytOpen, setTytOpen] = useState(true);
  const [aytOpen, setAytOpen] = useState(true);
  const tytProgress = useMemo(() => getSubjectsProgressUnits(TYT_SUBJECTS, topicCompletion, subtopicCompletion), [topicCompletion, subtopicCompletion]);
  const aytProgress = useMemo(() => getSubjectsProgressUnits(aytSubjects, topicCompletion, subtopicCompletion), [aytSubjects, topicCompletion, subtopicCompletion]);
  const openReminder = useCallback((topicId: string, topicName: string, subjectName: string) => {
    setReminderModal({ topicId, topicName, subjectName });
  }, []);

  const [reminderModal, setReminderModal] = useState<{
    topicId: string; topicName: string; subjectName: string;
  } | null>(null);

  const topPad = insets.top + (Platform.OS === "web" ? 67 : 0);
  const botPad = insets.bottom + (Platform.OS === "web" ? 34 : 0) + 90;

  const sections = [
    { key: "TYT", title: "TYT — Temel Yeterlilik", subjects: TYT_SUBJECTS, progress: tytProgress, open: tytOpen, setOpen: setTytOpen, colors: ["#286FF1", "#1547B9"] as const },
    { key: "AYT", title: `AYT — ${fieldLabel}`, subjects: aytSubjects, progress: aytProgress, open: aytOpen, setOpen: setAytOpen, colors: ["#783BF2", "#4D19BD"] as const },
  ];
  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <ScrollView
        contentContainerStyle={{ paddingTop: topPad + 16, paddingBottom: botPad, paddingHorizontal: 20 }}
        onLayout={(event) => {
          viewport.current.height = event.nativeEvent.layout.height;
          checkBannerVisibility();
        }}
        onScroll={(event) => {
          viewport.current.y = event.nativeEvent.contentOffset.y;
          viewport.current.height = event.nativeEvent.layoutMeasurement.height;
          checkBannerVisibility();
        }}
        scrollEventThrottle={100}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ marginBottom: 16 }}>
          <Text style={[styles.pageTitle, { color: colors.foreground }]}>Konular</Text>
          <Text style={[styles.pageSubtitle, { color: colors.mutedForeground }]}>Tamamladığın konuları işaretle ve çözdüğün soru sayısını gir</Text>
        </View>

        {sections.map((section) => (
          <View key={section.key} onLayout={(event) => {
            sectionPositions.current[section.key] = event.nativeEvent.layout.y;
            checkBannerVisibility();
          }}>
            <TouchableOpacity onPress={() => {
              section.setOpen(!section.open);
            }} accessibilityRole="button" accessibilityState={{ expanded: section.open }}>
              <LinearGradient colors={section.colors} style={[styles.examHeader, colors.premiumGold && { borderWidth: 1, borderColor: colors.goldBorder }, { marginTop: 12, flexDirection: "row", alignItems: "center" }]}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.examTitle, { color: "#FFF" }]}>{section.title}</Text>
                  <Text style={{ color: "#E9EFFF", marginTop: 5 }}>{section.progress.completed}/{section.progress.total} konu · %{section.progress.percentage} · {section.progress.total - section.progress.completed} kaldı</Text>
                </View>
                <Feather name={section.open ? "chevron-up" : "chevron-down"} size={21} color="#FFF" />
              </LinearGradient>
            </TouchableOpacity>
            {section.open && (
              <View style={styles.subjectsGroup}>
                {section.subjects.map((subject) => (
                  <SubjectCard key={subject.id} subject={subject} topicCompletion={topicCompletion}
                    subtopicCompletion={subtopicCompletion} topicSolvedQuestions={topicSolvedQuestions}
                    topicReminders={topicReminders} onToggle={toggleTopic} onToggleSubtopic={toggleSubtopic}
                    onSetSolved={setTopicSolvedQuestion} onBellPress={openReminder} colors={colors} />
                ))}
              </View>
            )}
            {section.open && !reminderModal && section.subjects.length > 0 && (
              <View collapsable={false} onLayout={(event) => {
                bannerPositions.current[section.key] = event.nativeEvent.layout.y;
                checkBannerVisibility();
              }}>
                <StudyBanner
                  placement={section.key === "TYT" ? "tyt" : "ayt"}
                  visible={reachedBanners[section.key] === true}
                />
              </View>
            )}
          </View>
        ))}
      </ScrollView>

      {reminderModal && (
        <ReminderModal
          visible={!!reminderModal}
          topicName={reminderModal.topicName}
          subjectName={reminderModal.subjectName}
          currentInterval={topicReminders[reminderModal.topicId]?.interval ?? null}
          onSelect={(interval) => reminderModal && setTopicReminder(reminderModal.topicId, reminderModal.topicName, reminderModal.subjectName, interval)}
          onRemove={() => reminderModal && removeTopicReminder(reminderModal.topicId)}
          onClose={() => setReminderModal(null)}
          colors={colors}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  pageTitle: { fontSize: 28, fontFamily: "Inter_700Bold", marginBottom: 4 },
  pageSubtitle: { fontSize: 13, fontFamily: "Inter_400Regular" },
  examHeader: { borderRadius: 16, padding: 16, marginBottom: 12 },
  examTitle: { fontSize: 16, fontFamily: "Inter_700Bold" },
  subjectsGroup: { gap: 10 },
  subjectCard: { borderRadius: 16, overflow: "hidden", elevation: 2 },
  subjectHeader: { flexDirection: "row", alignItems: "center", padding: 16, gap: 12 },
  subjectDot: { width: 10, height: 10, borderRadius: 5 },
  subjectInfo: { flex: 1 },
  subjectName: { fontSize: 15, fontFamily: "Inter_600SemiBold", marginBottom: 8 },
  subjectMeta: { marginBottom: 6 },
  progressBar: { height: 4, borderRadius: 2, overflow: "hidden" },
  progressFill: { height: "100%", borderRadius: 2 },
  subjectStats: { flexDirection: "row", alignItems: "center", gap: 6 },
  subjectStatItem: { flexDirection: "row", alignItems: "center", gap: 3 },
  subjectStatText: { fontSize: 11, fontFamily: "Inter_400Regular" },
  subjectStatSep: { fontSize: 10 },
  pctText: { fontSize: 12, fontFamily: "Inter_600SemiBold" },
  topicsContainer: { borderTopWidth: 1 },
  topicRow: { flexDirection: "row", alignItems: "center", paddingHorizontal: 12, paddingVertical: 10, gap: 10, borderBottomWidth: 1, minHeight: 52 },
  topicCheckBtn: { padding: 2 },
  topicCheck: { width: 22, height: 22, borderRadius: 6, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  topicName: { fontSize: 13, fontFamily: "Inter_400Regular", flex: 1, lineHeight: 18 },
  topicRight: { flexDirection: "row", alignItems: "center", gap: 4, flexShrink: 0 },
  solvedInput: { width: 54, height: 30, borderRadius: 8, borderWidth: 1, fontSize: 12, fontFamily: "Inter_500Medium", textAlign: "center" },
  soruLabel: { fontSize: 11, fontFamily: "Inter_400Regular" },
  subtopicToggle: { minHeight: 38, paddingLeft: 46, paddingRight: 14, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  subtopicToggleLeft: { flexDirection: "row", alignItems: "center", gap: 6, flex: 1 },
  subtopicToggleText: { fontSize: 11, fontFamily: "Inter_500Medium" },
  subtopicToggleRight: { flexDirection: "row", alignItems: "center", gap: 8 },
  subtopicMiniTrack: { width: 62, height: 4, borderRadius: 2, overflow: "hidden" },
  subtopicMiniFill: { height: "100%", borderRadius: 2 },
  subtopicList: { paddingLeft: 46, paddingRight: 14, paddingBottom: 5, borderBottomWidth: StyleSheet.hairlineWidth },
  subtopicRow: { minHeight: 42, paddingHorizontal: 4, paddingVertical: 9, flexDirection: "row", alignItems: "center", gap: 10 },
  subtopicCheck: { width: 20, height: 20, borderRadius: 6, borderWidth: 1.5, alignItems: "center", justifyContent: "center" },
  subtopicName: { flex: 1, fontSize: 12, lineHeight: 17, fontFamily: "Inter_400Regular" },
});

const rStyles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)" },
  sheet: { borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 20, paddingBottom: 36, elevation: 12 },
  header: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 16, paddingBottom: 16, borderBottomWidth: 1 },
  bellCircle: { width: 40, height: 40, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  title: { fontSize: 16, fontFamily: "Inter_700Bold" },
  subtitle: { fontSize: 12, fontFamily: "Inter_400Regular", marginTop: 2 },
  prompt: { fontSize: 12, fontFamily: "Inter_500Medium", marginBottom: 10 },
  option: { flexDirection: "row", alignItems: "center", gap: 10, borderRadius: 14, padding: 14, marginBottom: 8, borderWidth: 1.5 },
  optionText: { flex: 1, fontSize: 15, fontFamily: "Inter_500Medium" },
  removeBtn: { flexDirection: "row", alignItems: "center", gap: 8, borderRadius: 12, padding: 12, marginTop: 4, borderWidth: 1 },
  removeBtnText: { fontSize: 14, fontFamily: "Inter_500Medium" },
});
