import { solveSimpleLinearQuestion } from "./simpleLinearQuestion.js";
import { AsyncLocalStorage } from "node:async_hooks";
import type { RequestHandler } from "express";
import { env } from "../config/env.js";
import axios, { AxiosError } from "axios";
import { renderPdfQuestion } from "./pdfQuestion.js";
import https from "node:https";
import { SYSTEM_PROMPT } from "../prompts.js";

type ChatMessage = {
  role: "user" | "assistant";
  content: string;
};

export type NvidiaRequestOptions = {
  temperature?: number;
  topP?: number;
  maxTokens?: number;
  allowReasoningValidationFallback?: boolean;
  pdfPage?: number;
  systemInstructions?: string;
  requireImageExplanation?: boolean;
};

export type NvidiaAttachment = {
  kind: "image" | "pdf";
  mimeType: string;
  fileName: string;
  base64?: string;
};

type NvidiaTextContent = {
  type: "text";
  text: string;
};

type NvidiaImageContent = {
  type: "image_url";
  image_url: {
    url: string;
  };
};

type NvidiaResponse = {
  choices?: Array<{
    message?: {
      content?: string | null;
      reasoning_content?: string | null;
    };
    finish_reason?: string | null;
  }>;
  error?: {
    message?: string;
  };
};

const HOSTED_API = "https://integrate.api.nvidia.com/v1/chat/completions";
const NVIDIA_API_URL = env.NVIDIA_API_URL;
const NVIDIA_VISION_API_URL = env.NVIDIA_VISION_API_URL ?? NVIDIA_API_URL;
const TEXT_MODEL = "nvidia/nemotron-3.5-lightning-30b-a3b";
const VISION_MODEL = "nvidia/nemotron-3-nano-omni-30b-a3b-reasoning";

// Hosted deployments with the old environment still resolve to a supported model.
export const NVIDIA_TEXT_MODEL = NVIDIA_API_URL === HOSTED_API && env.NVIDIA_MODEL === "openai/gpt-oss-120b"
  ? TEXT_MODEL : env.NVIDIA_MODEL ?? TEXT_MODEL;

export const NVIDIA_VISION_MODEL = NVIDIA_VISION_API_URL === HOSTED_API &&
  ["nvidia/llama-3.1-nemotron-nano-vl-8b-v1", "nvidia/nemotron-nano-12b-v2-vl"].includes(env.NVIDIA_VISION_MODEL ?? "")
  ? VISION_MODEL : env.NVIDIA_VISION_MODEL ?? VISION_MODEL;

const REQUEST_TIMEOUT_MS = 60_000;
const requestSignals = new AsyncLocalStorage<AbortSignal>();

export const aiRequestDeadline: RequestHandler = (request, response, next) => {
  const disconnected = new AbortController();
  response.once("close", () => disconnected.abort());
  const timeout = request.path === "/" ? 55_000 : 95_000;
  requestSignals.run(AbortSignal.any([disconnected.signal, AbortSignal.timeout(timeout)]), next);
};

function extractValidationVerdict(
  reasoning: string,
): string | null {
  const normalized = reasoning
    .replace(/\r\n/g, "\n")
    .trim();

  const invalidMatches = [
    ...normalized.matchAll(/INVALID\s*:[^\n]*/gi),
  ];

  if (invalidMatches.length > 0) {
    return invalidMatches[invalidMatches.length - 1][0].trim();
  }

  const lines = normalized
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  for (let index = lines.length - 1; index >= 0; index--) {
    const line = lines[index].toUpperCase();

    if (line === "VALID") {
      return "VALID";
    }

    if (line.startsWith("INVALID")) {
      return lines[index];
    }
  }

  return null;
}

function normalizeModelAnswer(value: string): string {
  return value
    .replace(/^\uFEFF/, "")
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/^\n+/, "")
    .replace(/\n+$/, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const nvidiaHttpsAgent = new https.Agent({
  family: 4,
  keepAlive: true,
});

async function buildUserContent(
  message: string,
  attachments: NvidiaAttachment[],
  pdfPage: number,
): Promise<string | Array<NvidiaTextContent | NvidiaImageContent>> {
  const attachment = attachments[0];
  if (!attachment?.base64) return message;

  const document = attachment.kind === "pdf"
    ? await renderPdfQuestion(Buffer.from(attachment.base64, "base64"), pdfPage)
    : null;

  const source = document
    ? `Kaynak: PDF, sayfa ${pdfPage}/${document.pages}. Cevapta sayfayı belirt.` +
      (document.text ? `\nSayfadan çıkarılan metin (sorunun içeriği):\n${document.text}` : "")
    : "Kaynak: Kullanıcının soru fotoğrafı.";

  return [
    { type: "text", text: `${message}\n\n${source}` },
    { type: "image_url", image_url: {
      url: `data:${document ? "image/jpeg" : attachment.mimeType};base64,${document?.base64 ?? attachment.base64}`,
    } },
  ];
}

export async function askNvidia(
  message: string,
  history: ChatMessage[] = [],
  attachments: NvidiaAttachment[] = [],
  options: NvidiaRequestOptions = {},
): Promise<string> {
  const signal = requestSignals.getStore();
  throwIfCancelled(signal);
  const userContent = await buildUserContent(message, attachments, options.pdfPage ?? 1);
  return requestNvidia(userContent, history, attachments.length > 0, options, signal);
}

function throwIfCancelled(signal?: AbortSignal) {
  if (signal?.aborted) {
    throw Object.assign(new Error("AI yanıt süresi doldu."), { status: 504 });
  }
}

async function requestNvidia(
  userContent: string | Array<NvidiaTextContent | NvidiaImageContent>,
  history: ChatMessage[],
  hasImage: boolean,
  options: NvidiaRequestOptions,
  signal?: AbortSignal,
  canRetry = true,
): Promise<string> {
  throwIfCancelled(signal);
  const apiKey = env.NVIDIA_API_KEY.trim();

  if (!apiKey) {
    throw new Error("NVIDIA_API_KEY tanımlı değil.");
  }

  const model = hasImage
    ? NVIDIA_VISION_MODEL
    : NVIDIA_TEXT_MODEL;

  try {
    const response = await axios.post<NvidiaResponse>(
      hasImage ? NVIDIA_VISION_API_URL : NVIDIA_API_URL,
      {
        model,
        messages: [
          {
            role: "system",
            content: options.systemInstructions ?? SYSTEM_PROMPT,
          },
          ...history.slice(-8),
          {
            role: "user",
            content: userContent,
          },
        ],
        temperature: options.temperature ?? 0.55,
        top_p: options.topP ?? 0.9,
        max_tokens: options.maxTokens ?? 4096,
        stream: false,
      },
      {
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        timeout: REQUEST_TIMEOUT_MS,
        signal,
        proxy: false,
        httpsAgent: nvidiaHttpsAgent,
        maxBodyLength: 25 * 1024 * 1024,
      },
    );

    const choice = response.data.choices?.[0];
    const rawAnswer = choice?.message?.content;

    const answer =
      typeof rawAnswer === "string"
        ? normalizeModelAnswer(rawAnswer)
        : "";

    if (answer && choice?.finish_reason !== "length") {
      const withoutFormatting = answer.replace(/[\s*#`_]/gu, "");
      const asksForExplanation = options.requireImageExplanation && Array.isArray(userContent);
      const missingExplanation = asksForExplanation && withoutFormatting.length < 40;
      if (!missingExplanation) return answer;

      if (canRetry && Array.isArray(userContent)) {
        try {
          const media = userContent.filter((part) => part.type === "image_url");
          const transcription = await requestNvidia([
            { type: "text", text: "Görseldeki sorunun metnini, formüllerini ve seçeneklerini aynen yaz." },
            ...media,
            { type: "text", text: "Yalnızca görselin transkripsiyonunu istiyorum. Soruyu çözme. Görünen tüm seçenekleri yaz. Okunmayan yeri [okunmuyor] diye belirt." },
          ], [], true, {
            systemInstructions: "Bir görüntüden soru metni çıkar. Soru ve seçenekleri aynen yaz. Yanıt verme.",
            maxTokens: 1024,
            temperature: 0.05,
          }, signal, false);

          if (transcription.replace(/\s/gu, "").length >= 20 && transcription !== answer) {
            const exact = solveSimpleLinearQuestion(transcription);
            if (exact) return exact;
            const instruction = userContent.filter((part) => part.type === "text").map((part) => part.text).join("\n");
            return requestNvidia(
              `${instruction}\n\nGörüntüden okunan soru verisi:\n${transcription}\n\nBu veriyi çöz. Görseldeki formül, birim veya seçenek okunmadıysa tahmin yürütme.`,
              [], false, { maxTokens: 1800, temperature: 0.15 }, signal, false,
            );
          }
        } catch {
          throwIfCancelled(signal);
        }
      }
      return `${answer}\n\nGörselden adımlı açıklama doğrulanamadı. Sorunun metnini de yazarsan çözümü adım adım kontrol edebilirim.`;
    }

    if (
      canRetry && choice?.finish_reason === "length" &&
      (options.maxTokens ?? 4096) < 8192
    ) {
      return requestNvidia(
        userContent,
        history,
        hasImage,
        {
          ...options,
          temperature: Math.min(
            options.temperature ?? 0.25,
            0.25,
          ),
          topP: Math.min(
            options.topP ?? 0.75,
            0.75,
          ),
          maxTokens: 8192,
        },
        signal,
        false,
      );
    }

    if (
      answer &&
      choice?.finish_reason === "length"
    ) {
      throw new Error(
        "NVIDIA cevabı token sınırında yarım kaldı ve tamamlanamadı.",
      );
    }

    const reasoning =
      typeof choice?.message?.reasoning_content === "string"
        ? choice.message.reasoning_content.trim()
        : "";

    if (
      options.allowReasoningValidationFallback &&
      reasoning
    ) {
      const verdict = extractValidationVerdict(reasoning);

      if (verdict) {
        return verdict;
      }
    }

    if (canRetry && !hasImage && (options.maxTokens ?? 4096) < 4096) {
      return requestNvidia(
        userContent,
        history,
        hasImage,
        {
          ...options,
          temperature: Math.min(options.temperature ?? 0.3, 0.3),
          topP: Math.min(options.topP ?? 0.8, 0.8),
          maxTokens: 4096,
        },
        signal,
        false,
      );
    }

    throw new Error(
      reasoning
        ? "NVIDIA düşünme çıktısı üretti ancak nihai cevap metni boş kaldı."
        : "NVIDIA yanıt üretti ancak cevap metni boş geldi.",
    );
  } catch (error) {
    throwIfCancelled(signal);
    if (axios.isAxiosError(error)) {
      const axiosError = error as AxiosError<NvidiaResponse>;

      if (axiosError.code === "ECONNABORTED") {
        throw Object.assign(new Error("AI yanıt süresi doldu."), { status: 504 });
      }

      const status = axiosError.response?.status;
      if (status === 429) {
        throw Object.assign(new Error("AI sağlayıcısı şu anda yoğun."), { status: 429 });
      }
      const apiMessage =
        axiosError.response?.data?.error?.message ??
        axiosError.message;

      throw new Error(
        status
          ? `NVIDIA API isteği başarısız oldu. HTTP ${status}: ${apiMessage}`
          : `NVIDIA API bağlantı hatası: ${apiMessage}`,
      );
    }

    throw error;
  }
}
