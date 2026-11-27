export function getCoachIntent(message: string): "teacher" | "coach" {
  const text = message.normalize("NFC").toLocaleLowerCase("tr-TR").trim().replace(/[.!?]+$/, "");
  const academicTask = /(?:^|\s)(?:bu |şu )?(?:\d+\.?\s*)?soru(?:yu|ları|sunu|m[uı])\s+(?:çöz|açıkla|anlat)|(?:soru|test|mini deneme)\s+(?:üret|hazırla|oluştur|yaz)|(?:^|\s)(?:kaçtır|bulunuz)(?:$|\s)|(?:\d|[xyz])\s*=\s*(?:\d|[xyz])/u;
  const studyTask = /(?:^|\s)(?:çalışma plan|program|strateji|netler|tekrar|gelişim|deneme sonucu|nasıl çalış|nasıl çözebilirim)/u;
  return academicTask.test(text) && !studyTask.test(text) ? "teacher" : "coach";
}
