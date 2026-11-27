import type { ErrorRequestHandler } from "express";

export const errorHandler: ErrorRequestHandler = (
  error,
  _request,
  response,
  _next
) => {
  if (response.destroyed) return;
  if (response.headersSent) {
    _next(error);
    return;
  }

  const status = error?.status === 413 ? 413 : error?.status === 400 ? 400 : error?.status === 422 ? 422 : error?.status === 504 ? 504 : error?.status === 429 ? 429 : 500;
  const messages = {
    400: "İstek okunamadı.",
    422: error.message,
    413: "Dosya yükleme sınırını aşıyor.",
    429: "Yapay zekâ hizmeti yoğun. Biraz sonra tekrar dene.",
    504: "Yanıt süresi doldu. Uzun bir isteği daha küçük parçalara bölerek tekrar deneyebilirsin.",
    500: "İşlem tamamlanamadı. Biraz sonra tekrar dene.",
  };
  console.error("İstek başarısız:", status, error?.code ?? error?.name ?? "unknown");
  response.status(status).json({ error: messages[status] });
};
