import assert from "node:assert/strict";
import { test } from "node:test";
import axios from "axios";
import { getCoachIntent } from "../../utils/ai/coachIntent.ts";

process.env.NVIDIA_API_KEY ||= "local-test-unused";
const { askNvidia, aiRequestDeadline } = await import("../src/services/nvidiaService.ts");

test("Coach keeps study methods and exam analysis in the coach", () => {
  for (const message of ["Bu testte soruları daha hızlı nasıl çözebilirim?", "Deneme sonucu 65 net, nasıl çalışmalıyım?", "Günde kaç soru çözmeliyim?", "40 dakikalık çalışma planı hazırla"]) {
    assert.equal(getCoachIntent(message), "coach", message);
  }
});

test("Coach routes academic answers and question generation to the teacher", () => {
  for (const message of ["Bu soruyu çöz", "3x + 5 = 20 ise x kaçtır?", "Türkçeden test hazırla", "Bu sorumu açıkla"]) {
    assert.equal(getCoachIntent(message), "teacher", message);
  }
});

test("Study summary requests use the online coach route", () => {
  for (const message of ["Çalışma özetimi göster!", "Deneme ortalamamı göster", "Tekrarı gelen sorularımı göster", "Bugünkü hedefimi göster"]) {
    assert.equal(getCoachIntent(message), "coach", message);
  }
});

test("NVIDIA retains the media and makes at most one completion retry", async (t) => {
  const requests = [];
  t.mock.method(axios, "post", async (_url, body) => {
    requests.push(body);
    return { data: { choices: [{ finish_reason: "length", message: { content: "Yarım yanıt" } }] } };
  });
  await assert.rejects(askNvidia("Fotoğraftaki soruyu çöz.", [], [
    { kind: "image", mimeType: "image/jpeg", fileName: "test.jpg", base64: "/9j/" },
  ], { systemInstructions: "Görsel öğretmen", maxTokens: 4096 }), /token sınırında/);
  assert.equal(requests.length, 2);
  assert.equal(requests[0].messages[0].content, "Görsel öğretmen");
  assert.strictEqual(requests[0].messages.at(-1).content, requests[1].messages.at(-1).content);
  assert.equal(requests[1].max_tokens, 8192);
});

test("NVIDIA skips provider work when the client connection closes", async (t) => {
  const request = t.mock.method(axios, "post", async () => {
    throw new Error("Provider should not be called");
  });
  let disconnect;
  const response = { once: (event, listener) => {
    assert.equal(event, "close");
    disconnect = listener;
  } };
  await new Promise((resolve, reject) => aiRequestDeadline({ path: "/" }, response, () => {
    disconnect();
    assert.rejects(askNvidia("Bugün ne çalışmalıyım?"), { status: 504 }).then(resolve, reject);
  }));
  assert.equal(request.mock.callCount(), 0);
});

test("Vision gives an explanation after an answer-only first attempt", async (t) => {
  const draft = "C) 5";
  const transcription = "3x + 5 = 20 ise x kaçtır? A) 2 B) 3 C) 5";
  const requests = [];
  t.mock.method(axios, "post", async (_url, body) => {
    requests.push(body);
    return { data: { choices: [{ finish_reason: "stop", message: { content: requests.length === 1 ? draft : transcription } }] } };
  });
  const attachment = { kind: "image", mimeType: "image/jpeg", fileName: "test.jpg", base64: "/9j/" };
  assert.match(await askNvidia("Oku ve çöz.", [], [attachment], { requireImageExplanation: true }), /Kontrol:.*C\) 5/s);
  assert.equal(requests.length, 2);
  assert.equal(requests[1].messages.at(-1).content.filter((part) => part.type === "image_url").length, 1);
});

test("Simple linear questions return exact arithmetic without claiming a wrong option", async () => {
  const { solveSimpleLinearQuestion } = await import("../src/services/simpleLinearQuestion.ts");
  const result = solveSimpleLinearQuestion("Bu soruyu çöz: 3x + 5 = 20 ise x kaçtır? A) 2 B) 3 C) 5 D) 8.");
  assert.match(result, /x = 5/);
  assert.match(result, /C\) 5/);
  assert.match(solveSimpleLinearQuestion("-2x − 3 = 4 ise x kaçtır?"), /x = -7\/2/);
  assert.equal(solveSimpleLinearQuestion("3x + a = 20 ise x kaçtır?"), null);
  assert.equal(solveSimpleLinearQuestion("0x + 2 = 2 ise x kaçtır?"), null);
  assert.equal(solveSimpleLinearQuestion("3x + 2 = 8 ve y = 2 ise x kaçtır?"), null);
});

test("Generated linear questions match every option and solution", async () => {
  const { generateLinearQuiz, solveSimpleLinearQuestion } = await import("../src/services/simpleLinearQuestion.ts");
  const quiz = generateLinearQuiz(5);
  const questions = quiz.split("## Cevap Anahtarı")[0].split(/### \d+\. Soru\s*/u).slice(1);
  assert.equal(questions.length, 5);
  for (const question of questions) {
    const solution = solveSimpleLinearQuestion(question);
    assert.match(solution, /Doğru cevap: [A-E]\) \d+/);
    const label = solution.match(/[A-E]\) \d+(?=\*\*$)/)[0];
    assert.ok(quiz.split("## Çözümler")[1].includes("Cevap: " + label));
  }
});

test("Vision preserves a provisional answer if transcription fails", async (t) => {
  let calls = 0;
  t.mock.method(axios, "post", async () => {
    if (++calls > 1) throw new Error("Simulated OCR failure");
    return { data: { choices: [{ finish_reason: "stop", message: { content: "C) 5" } }] } };
  });
  const attachment = { kind: "image", mimeType: "image/jpeg", fileName: "test.jpg", base64: "/9j/" };
  const result = await askNvidia("Fotoğraftaki soruyu çöz.", [], [attachment], { requireImageExplanation: true });
  assert.match(result, /^C\) 5/);
  assert.match(result, /adımlı açıklama doğrulanamadı/);
  assert.equal(calls, 2);
});

test("Greetings use the online coach route", () => {
  assert.equal(getCoachIntent("Merhaba!"), "coach");
  assert.equal(getCoachIntent("Günaydın"), "coach");
  assert.equal(getCoachIntent("Merhaba, çalışma planı hazırla"), "coach");
});
