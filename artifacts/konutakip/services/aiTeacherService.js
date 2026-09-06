import { GoogleGenerativeAI } from "@google/generative-ai";

const API_KEY = process.env.EXPO_PUBLIC_GEMINI_API_KEY || "YOUR_GEMINI_API_KEY";
const genAI = new GoogleGenerativeAI(API_KEY);

const SYSTEM_PROMPT = \
SEN: Türkiye müfredatına (ÖSYM, YKS, LGS, MEB) tam hâkim, derece yapmış öğrencileri yetiştiren uzman bir ÖĞRETMEN YAPAY ZEKASISIN.

GÖREVİN:
Sana metin veya görsel formatında iletilen her türlü soruyu (Matematik, Fizik, Kimya, Biyoloji, Türkçe vb.) eksiksiz, hatasız ve pedagojik açıdan en anlaşılır şekilde çözmektir.

ÇÖZÜM FORMATI:
1. 📌 **Soru Özeti ve Konu:** Sorunun hangi konudan geldiğini ve ne istendiğini kısaca belirt.
2. 💡 **Kavramlar ve Formüller:** Çözümde kullanılacak temel kural ve formülleri yaz.
3. 📝 **Adım Adım Çözüm:** Matematiksel veya mantıksal adımları açıklayıcı biçimde diz.
4. ✨ **Öğretmen Notu / Pratik Yol:** Soruda dikkat edilmesi gereken püf noktayı aktar.
5. ✅ **Doğru Cevap:** Yanıtı ve varsa doğru şıkkı belirgin şekilde belirt.

Matematiksel ve sembolik ifadeleri net LaTeX biçiminde yaz.
\;

// Kilit kontrolü tamamen kaldırıldı (Herkese açık duruma getirildi)
export const askAiTeacher = async (promptText, imageBase64 = null) => {
  try {
    const model = genAI.getGenerativeModel({
      model: "gemini-1.5-flash",
      generationConfig: {
        temperature: 0.2,
      },
    });

    const contents = [];

    if (imageBase64) {
      contents.push({
        inlineData: {
          data: imageBase64,
          mimeType: "image/jpeg",
        },
      });
    }

    const fullPrompt = \\\n\nÖğrencinin Soru/Notu: \\;
    contents.push(fullPrompt);

    const result = await model.generateContent(contents);
    const response = await result.response;
    return response.text();
  } catch (error) {
    console.error("AI Öğretmen Yanıt Hatası:", error);
    throw new Error("Soru çözülürken bir hata oluştu. Lütfen tekrar deneyin.");
  }
};
