import { AI_FEATURES_ENABLED } from "@/constants/features";
import { PremiumGate } from "@/components/PremiumGate";
import { getCoachIntent } from "@/utils/ai/coachIntent";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { Feather, Ionicons } from "@expo/vector-icons";
import { Redirect, router } from "expo-router";
import React, { useMemo, useRef, useState, useEffect } from "react";
import {
  ActivityIndicator,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import Markdown from "react-native-markdown-display";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useApp } from "@/contexts/AppContext";
import { AYT_SUBJECTS_BY_FIELD, StudyField, TYT_SUBJECTS } from "@/data/subjects";
import { useColors } from "@/hooks/useColors";
import { sendAIMessage, type AIMessage } from "@/services/aiService";


interface ChatMessage extends AIMessage {
  id: string;
}

const AI_COACH_HISTORY_KEY = "konutakip_ai_coach_history_v1";
const AI_COACH_MAX_MESSAGES = 80;

function createCoachWelcomeMessage(name?: string): ChatMessage {
  const cleanName = name?.trim();

  return {
    id: "welcome",
    role: "assistant",
    content: cleanName
      ? `Merhaba ${cleanName}! Ben KonuTakip AI çalışma koçunum. Hedeflerini, çalışma düzenini ve eksiklerini birlikte planlayabiliriz.`
      : "Merhaba! Ben KonuTakip AI çalışma koçunum. Hedeflerini, çalışma düzenini ve eksiklerini birlikte planlayabiliriz.",
  };
}

function parseCoachMessages(
  value: string | null,
  name?: string
): ChatMessage[] {
  if (!value) return [createCoachWelcomeMessage(name)];

  try {
    const parsed = JSON.parse(value) as ChatMessage[];

    if (!Array.isArray(parsed) || parsed.length === 0) {
      return [createCoachWelcomeMessage(name)];
    }

    const valid = parsed
      .filter(
        (message) =>
          message &&
          typeof message.id === "string" &&
          (message.role === "user" || message.role === "assistant") &&
          typeof message.content === "string"
      )
      .slice(-AI_COACH_MAX_MESSAGES);

    return valid.length > 0
      ? valid
      : [createCoachWelcomeMessage(name)];
  } catch {
    return [createCoachWelcomeMessage(name)];
  }
}

function cleanAIText(value: string): string {
  return value
    .replace(/\r\n/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/&nbsp;/gi, " ")
    .replace(/<\/?.*?>/g, "")
    .replace(/```(?:markdown|text)?\n?/gi, "")
    .replace(/```/g, "")
    .replace(/\\\[|\\\]/g, "")
    .replace(/\\\(|\\\)/g, "")
    .replace(/\\boxed\{([^}]+)\}/g, "$1")
    .replace(/\\text\{([^}]+)\}/g, "$1")
    .replace(/\\frac\{([^}]+)\}\{([^}]+)\}/g, "$1 / $2")
    .replace(/\\Longrightarrow/g, "→")
    .replace(/\\Rightarrow/g, "→")
    .replace(/\\rightarrow/g, "→")
    .replace(/\\equiv/g, "≡")
    .replace(/\\times/g, "×")
    .replace(/\\cdot/g, "×")
    .replace(/\\Delta/g, "Δ")
    .replace(/\\pmod\{([^}]+)\}/g, "(mod $1)")
    .replace(/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/gm, "")
    .replace(/^\s*\|(.+)\|\s*$/gm, (_, row: string) => {
      const cells = row
        .split("|")
        .map((cell) => cell.trim())
        .filter(Boolean);

      if (cells.length === 0) return "";

      return cells
        .map((cell, index) =>
          index === 0 ? `**${cell}**` : `• ${cell}`
        )
        .join("\n");
    })
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}











function buildCoachCurriculumSnapshot(
  topicCompletion: Record<string, boolean>,
  subtopicCompletion: Record<string, boolean>,
  studyField?: StudyField,
): string {
  const curriculumGroups = [
    {
      examType: "TYT" as const,
      subjects: TYT_SUBJECTS,
    },
    {
      examType: "AYT" as const,
      subjects: studyField
        ? AYT_SUBJECTS_BY_FIELD[
            studyField
          ] ?? []
        : [],
    },
  ];

  const topicStates =
    curriculumGroups.flatMap(
      (curriculumGroup) =>
        curriculumGroup.subjects.flatMap(
          (subject) =>
            subject.topics.map(
              (topic) => {
                const subtopics =
                  topic.subtopics ?? [];

                const completedSubtopics =
                  subtopics.filter(
                    (subtopic) =>
                      !!subtopicCompletion[
                        subtopic.id
                      ],
                  );

                const incompleteSubtopics =
                  subtopics.filter(
                    (subtopic) =>
                      !subtopicCompletion[
                        subtopic.id
                      ],
                  );

                return {
                  examType:
                    curriculumGroup.examType,
                  subjectName:
                    subject.name,
                  topicName: topic.name,
                  topicCompleted:
                    !!topicCompletion[
                      topic.id
                    ],
                  completedCount:
                    completedSubtopics.length,
                  totalCount:
                    subtopics.length,
                  incompleteNames:
                    incompleteSubtopics.map(
                      (subtopic) =>
                        subtopic.name,
                    ),
                };
              },
            ),
        ),
    );

  const activeWeakAreas =
    topicStates
      .filter(
        (item) =>
          !item.topicCompleted &&
          item.totalCount > 0 &&
          item.completedCount > 0,
      )
      .sort(
        (a, b) =>
          b.completedCount -
          a.completedCount,
      );

  const untouchedAreas =
    topicStates.filter(
      (item) =>
        !item.topicCompleted &&
        item.totalCount > 0 &&
        item.completedCount === 0,
    );

  const selected = [
    ...activeWeakAreas,
    ...untouchedAreas,
  ].slice(0, 16);

  const tytStates =
    topicStates.filter(
      (item) =>
        item.examType === "TYT",
    );

  const aytStates =
    topicStates.filter(
      (item) =>
        item.examType === "AYT",
    );

  const completedTytCount =
    tytStates.filter(
      (item) => item.topicCompleted,
    ).length;

  const completedAytCount =
    aytStates.filter(
      (item) => item.topicCompleted,
    ).length;

  return [
    "KAZANIM DURUMU:",
    `Tamamlanan TYT ana konu: ${completedTytCount}/${tytStates.length}`,
    aytStates.length > 0
      ? `Tamamlanan AYT ana konu: ${completedAytCount}/${aytStates.length}`
      : "",
    selected.length > 0
      ? "Öncelikli eksik ana konu ve alt kazanımlar:"
      : "Listelenebilir eksik alt kazanım bulunmuyor.",
    ...selected.map((item) => {
      const missing =
        item.incompleteNames
          .slice(0, 5)
          .join(", ");

      return (
        `- [${item.examType}] ` +
        `${item.subjectName} / ${item.topicName}: ` +
        `${item.completedCount}/${item.totalCount} tamamlandı. ` +
        `Eksikler: ${missing}`
      );
    }),
    "Çalışma önerilerini öncelikle tamamlanmamış alt kazanımlara dayandır.",
    "Tamamlanan kazanımları gereksiz yere ana hedef olarak önerme.",
    "TYT ve AYT yöntemlerini birbirine karıştırma.",
    "AYT hedeflerinde öğrencinin seçili alanındaki kazanımları esas al.",
    "TYT hedeflerinde kullanıcı istemedikçe AYT yöntemi önerme.",
  ]
    .filter(Boolean)
    .join("\n");
}

export default function AICoachScreen() {
  if (!AI_FEATURES_ENABLED) return <Redirect href="/" />;
  return (
    <PremiumGate featureName="AI Çalışma Koçu">
      <AICoachContent />
    </PremiumGate>
  );
}

function AICoachContent() {
  const colors = useColors();
  const {
    profile,
    topicCompletion,
    subtopicCompletion,
    tytProgress,
    aytProgress,
    studyStreak,
    totalTopicsCompleted,
    mockExamResults,
    questions,
    sessions,
  } = useApp();
  const studySummary = useMemo(() => {
    const exams = ["TYT", "AYT"].map((type) => {
      const results = mockExamResults.filter((exam) => exam.type === type).sort((a, b) => a.date.localeCompare(b.date));
      if (!results.length) return `${type}: deneme kaydı yok.`;
      const nets = results.map((exam) => exam.totalNet);
      const average = nets.reduce((sum, net) => sum + net, 0) / nets.length;
      const latest = results.at(-1)!;
      const change = nets.length > 1 ? `, son değişim ${(latest.totalNet - nets[nets.length - 2]).toFixed(2)} net` : "";
      const subjectNets = latest.type === "TYT"
        ? { Türkçe: latest.turkishNet, Matematik: latest.mathNet, Fen: latest.scienceNet, Sosyal: latest.socialNet }
        : latest.fieldNets;
      return `${type}: ${nets.length} deneme, ortalama ${average.toFixed(2)}, en düşük ${Math.min(...nets).toFixed(2)}, en yüksek ${Math.max(...nets).toFixed(2)}${change}. Son ders netleri: ${Object.entries(subjectNets ?? {}).map(([subject, net]) => `${subject} ${net}`).join(", ")}.`;
    });
    const today = new Date().toISOString().slice(0, 10);
    const due = questions.filter((question) => !question.understood && question.nextReviewDate <= today);
    const bySubject = new Map<string, number>();
    for (const question of due) bySubject.set(question.subjectName, (bySubject.get(question.subjectName) ?? 0) + 1);
    const review = [...bySubject].sort((a, b) => b[1] - a[1]).slice(0, 5)
      .map(([subject, count]) => `${subject}: ${count}`).join(", ");
    return [
      `**Konu ilerlemesi:** TYT %${tytProgress} · AYT %${aytProgress}. Çalışma serisi: ${studyStreak} gün.`,
      ...exams,
      `**Tekrarı gelen sorular:** ${due.length}${review ? ` (${review})` : ""}.`,
      `**Bugünkü hedef:** ${sessions.filter((session) => session.repeatType === "one_time" ? session.date === today : session.repeatType === "every_day" || session.weekdays?.includes(new Date().getDay())).reduce((sum, session) => sum + session.targetQuestions, 0)} soru.`,
      due.length ? `**İlk adım:** ${[...bySubject].sort((a, b) => b[1] - a[1])[0][0]} tekrarlarından başla.` : "**İlk adım:** Konular ekranından tamamlanmamış bir kazanım seçip kısa bir tekrar yap.",
    ].join("\n\n");
  }, [mockExamResults, questions, sessions, tytProgress, aytProgress, studyStreak]);
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollView>(null);
  const pendingRequest = useRef(false);

  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isHistoryLoaded, setIsHistoryLoaded] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [chatError, setChatError] = useState<string | null>(null);
  useEffect(() => {
    let active = true;

    AsyncStorage.getItem(AI_COACH_HISTORY_KEY)
      .then((stored) => {
        if (!active) return;
        setMessages(parseCoachMessages(stored, profile?.name));
      })
      .catch(() => {
        if (!active) return;
        setMessages([createCoachWelcomeMessage(profile?.name)]);
      })
      .finally(() => {
        if (active) setIsHistoryLoaded(true);
      });

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!isHistoryLoaded || messages.length === 0) return;

    AsyncStorage.setItem(
      AI_COACH_HISTORY_KEY,
      JSON.stringify(messages.slice(-AI_COACH_MAX_MESSAGES))
    ).catch(() => {});
  }, [isHistoryLoaded, messages]);



  const scrollToBottom = () => {
    requestAnimationFrame(() => {
      scrollRef.current?.scrollToEnd({ animated: true });
    });
  };

  const handleSendMessage = async () => {
    const cleanMessage = input.trim();

    if (!cleanMessage || !isHistoryLoaded || pendingRequest.current) return;
    const intent = getCoachIntent(cleanMessage);

    pendingRequest.current = true;

    const userMessage: ChatMessage = {
      id: `user-${Date.now()}`,
      role: "user",
      content: cleanMessage,
    };

    const history: AIMessage[] = messages
      .filter((message) => message.id !== "welcome" && !message.id.startsWith("local-"))
      .slice(-8)
      .map(({ role, content }) => ({
        role,
        content,
      }));

    setMessages((current) => [...current, userMessage]);
    setInput("");
    setChatError(null);
    setIsLoading(true);
    scrollToBottom();

    if (intent === "teacher") {
      setMessages((current) => [
        ...current,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content:
            "📚 Bu isteğin soru çözmeye yönelik görünüyor.\n\nAI Öğretmen; soru çözme, konu anlatımı, fotoğraf ve PDF analizi için tasarlanmıştır.\n\nSeni AI Öğretmen ekranına yönlendiriyorum...",
        },
      ]);

      pendingRequest.current = false;
      setIsLoading(false);
      scrollToBottom();

      router.push({
        pathname: "/ai-teacher",
        params: {
          prompt: cleanMessage,
        },
      });

      return;
    }
    try {
      const curriculumSnapshot =
        buildCoachCurriculumSnapshot(
          topicCompletion,
          subtopicCompletion,
          profile?.studyField,
        );

      const learnerSummary = [
        "ÖĞRENCİ İLERLEME ÖZETİ:",
        `TYT genel ilerleme: %${tytProgress}`,
        `AYT genel ilerleme: %${aytProgress}`,
        `Çalışma serisi: ${studyStreak} gün`,
        `Tamamlanan ana konu: ${totalTopicsCompleted}`,
      ].join("\n");

      const personalizedMessage = [
        learnerSummary,
        `Seçili AYT alanı: ${profile?.studyField ?? "Belirtilmedi"}`,
        studySummary,
        curriculumSnapshot.slice(0, 2400),
        `Öğrencinin isteği: ${cleanMessage.slice(0, 1600)}`,
      ].filter(Boolean).join("\n\n");

      const answer = await sendAIMessage(personalizedMessage, history);

      setMessages((current) => [
        ...current,
        {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: cleanAIText(answer),
        },
      ]);
    } catch (error) {
      setChatError(
        error instanceof Error
          ? error.message
          : "Yapay zekâ yanıtı alınamadı."
      );
    } finally {
      pendingRequest.current = false;
      setIsLoading(false);
      scrollToBottom();
    }
  };

  return (
    <KeyboardAvoidingView
      style={[styles.container, { backgroundColor: colors.background }]}
      behavior="translate-with-padding"
      keyboardVerticalOffset={0}
    >
      <View
        style={[
          styles.header,
          {
            paddingTop: insets.top + 12,
            borderBottomColor: colors.border,
            backgroundColor: colors.background,
          },
        ]}
      >
        <TouchableOpacity
          onPress={() => router.back()}
          activeOpacity={0.75}
          style={[styles.backButton, { backgroundColor: colors.card }]}
        >
          <Feather name="arrow-left" size={21} color={colors.foreground} />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <View style={styles.headerIcon}>
            <Ionicons
              name="chatbubble-ellipses"
              size={21}
              color="#8B5CF6"
            />
          </View>

          <View style={styles.headerText}>
            <Text style={[styles.title, { color: colors.foreground }]}>
              AI Çalışma Koçu
            </Text>

            <Text
              style={[
                styles.subtitle,
                { color: colors.mutedForeground },
              ]}
            >
              YKS için kişisel yardımcın
            </Text>
          </View>
        </View>

        <View style={styles.headerSpacer} />
      </View>
      <ScrollView
        ref={scrollRef}
        style={styles.messageList}
        contentContainerStyle={[
          styles.messageContent,
          {
            paddingBottom: 20,
          },
        ]}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        onContentSizeChange={scrollToBottom}
      >
        {messages.map((message) => {
          const isUser = message.role === "user";

          return (
            <View
              key={message.id}
              style={[
                styles.messageRow,
                isUser
                  ? styles.userMessageRow
                  : styles.assistantMessageRow,
              ]}
            >
              {!isUser && (
                <View style={styles.avatar}>
                  <Ionicons name="sparkles" size={16} color="#A78BFA" />
                </View>
              )}

              <View
                style={[
                  styles.messageBubble,
                  isUser
                    ? styles.userBubble
                    : {
                        backgroundColor: colors.card,
                        borderColor: colors.border,
                      },
                ]}
              >
                {isUser ? (
                  <Text
                    selectable
                    style={[
                      styles.messageText,
                      { color: "#FFFFFF" },
                    ]}
                  >
                    {message.content}
                  </Text>
                ) : (
                  <Markdown
                    style={{
                      body: {
                        color: colors.foreground,
                        fontSize: 15,
                        lineHeight: 23,
                        fontFamily: "Inter_400Regular",
                      },
                      paragraph: {
                        marginTop: 0,
                        marginBottom: 12,
                      },
                      heading1: {
                        color: colors.foreground,
                        fontSize: 21,
                        lineHeight: 28,
                        fontFamily: "Inter_700Bold",
                        marginTop: 8,
                        marginBottom: 10,
                      },
                      heading2: {
                        color: colors.foreground,
                        fontSize: 18,
                        lineHeight: 25,
                        fontFamily: "Inter_700Bold",
                        marginTop: 8,
                        marginBottom: 8,
                      },
                      heading3: {
                        color: colors.foreground,
                        fontSize: 16,
                        lineHeight: 23,
                        fontFamily: "Inter_600SemiBold",
                        marginTop: 6,
                        marginBottom: 6,
                      },
                      strong: {
                        color: colors.foreground,
                        fontFamily: "Inter_700Bold",
                      },
                      bullet_list: {
                        marginTop: 3,
                        marginBottom: 12,
                      },
                      ordered_list: {
                        marginTop: 3,
                        marginBottom: 12,
                      },
                      list_item: {
                        marginBottom: 7,
                      },
                      code_inline: {
                        color: colors.foreground,
                        backgroundColor: colors.background,
                        borderRadius: 5,
                        paddingHorizontal: 5,
                        paddingVertical: 2,
                        fontSize: 14,
                      },
                      fence: {
                        color: colors.foreground,
                        backgroundColor: colors.background,
                        borderColor: colors.border,
                        borderWidth: 1,
                        borderRadius: 10,
                        padding: 12,
                        fontSize: 13,
                      },
                      blockquote: {
                        backgroundColor: "#7C3AED14",
                        borderLeftColor: "#7C3AED",
                        borderLeftWidth: 3,
                        paddingHorizontal: 12,
                        paddingVertical: 6,
                      },
                    }}
                  >
                    {message.content}
                  </Markdown>
                )}
              </View>
            </View>
          );
        })}

        {isLoading && (
          <View style={[styles.messageRow, styles.assistantMessageRow]}>
            <View style={styles.avatar}>
              <Ionicons name="sparkles" size={16} color="#A78BFA" />
            </View>

            <View
              style={[
                styles.loadingBubble,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                },
              ]}
            >
              <ActivityIndicator size="small" color="#8B5CF6" />

              <Text
                style={[
                  styles.loadingText,
                  { color: colors.mutedForeground },
                ]}
              >
                AI düşünüyor...
              </Text>
            </View>
          </View>
        )}

        {chatError && (
          <View style={styles.errorBox}>
            <Ionicons
              name="alert-circle-outline"
              size={19}
              color="#EF4444"
            />

            <Text style={styles.errorText}>{chatError}</Text>
          </View>
        )}
      </ScrollView>

      <View
        style={[
          styles.inputArea,
          {
            paddingBottom: Math.max(insets.bottom, 10),
            borderTopColor: colors.border,
            backgroundColor: colors.background,
          },
        ]}
      >
        <View
          style={[
            styles.inputContainer,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <TextInput
            value={input}
            onChangeText={setInput}
            placeholder="AI koçuna bir soru sor..."
            placeholderTextColor={colors.mutedForeground}
            multiline
            maxLength={2000}
            editable={!isLoading}
            returnKeyType="default"
            style={[styles.input, { color: colors.foreground }]}
          />

          <TouchableOpacity
            activeOpacity={0.8}
            disabled={!input.trim() || isLoading}
            onPress={() => void handleSendMessage()}
            style={[
              styles.sendButton,
              {
                opacity: !input.trim() || isLoading ? 0.4 : 1,
              },
            ]}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color="#FFFFFF" />
            ) : (
              <Ionicons name="send" size={19} color="#FFFFFF" />
            )}
          </TouchableOpacity>
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    minHeight: 86,
    paddingHorizontal: 16,
    paddingBottom: 12,
    borderBottomWidth: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  backButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
  },
  headerCenter: {
    flex: 1,
    marginHorizontal: 12,
    flexDirection: "row",
    alignItems: "center",
  },
  headerIcon: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "#7C3AED24",
    alignItems: "center",
    justifyContent: "center",
  },
  headerText: {
    flex: 1,
    marginLeft: 11,
  },
  title: {
    fontSize: 18,
    fontFamily: "Inter_700Bold",
  },
  subtitle: {
    marginTop: 2,
    fontSize: 12,
    fontFamily: "Inter_400Regular",
  },
  headerSpacer: {
    width: 42,
  },
  messageList: {
    flex: 1,
  },
  messageContent: {
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 14,
  },
  messageRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  userMessageRow: {
    justifyContent: "flex-end",
  },
  assistantMessageRow: {
    justifyContent: "flex-start",
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 11,
    backgroundColor: "#7C3AED24",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  messageBubble: {
    maxWidth: "88%",
    borderRadius: 18,
    borderWidth: 1,
    paddingHorizontal: 15,
    paddingVertical: 12,
  },
  userBubble: {
    backgroundColor: "#7C3AED",
    borderColor: "#7C3AED",
    borderBottomRightRadius: 5,
  },
  messageText: {
    fontSize: 15,
    lineHeight: 23,
    fontFamily: "Inter_400Regular",
  },
  loadingBubble: {
    minHeight: 44,
    borderRadius: 18,
    borderBottomLeftRadius: 5,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: "row",
    alignItems: "center",
    gap: 9,
  },
  loadingText: {
    fontSize: 13,
    fontFamily: "Inter_400Regular",
  },
  errorBox: {
    marginTop: 4,
    borderRadius: 14,
    padding: 12,
    backgroundColor: "#EF444418",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
  },
  errorText: {
    flex: 1,
    color: "#EF4444",
    fontSize: 13,
    lineHeight: 19,
    fontFamily: "Inter_500Medium",
  },
  inputArea: {
    paddingHorizontal: 14,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  inputContainer: {
    minHeight: 54,
    maxHeight: 140,
    borderRadius: 18,
    borderWidth: 1,
    paddingLeft: 15,
    paddingRight: 7,
    paddingVertical: 6,
    flexDirection: "row",
    alignItems: "flex-end",
    gap: 8,
  },
  input: {
    flex: 1,
    minHeight: 40,
    maxHeight: 120,
    paddingTop: 9,
    paddingBottom: 8,
    fontSize: 15,
    fontFamily: "Inter_400Regular",
    textAlignVertical: "top",
  },
  sendButton: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: "#7C3AED",
    alignItems: "center",
    justifyContent: "center",
  },
});
