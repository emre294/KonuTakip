import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createRequire } from "node:module";
import { dirname, join, sep } from "node:path";

const require = createRequire(import.meta.url);
const pdfRoot = dirname(require.resolve("pdfjs-dist/package.json"));

export async function renderPdfQuestion(bytes: Buffer, pageNumber: number) {
  const task = getDocument({
    data: Uint8Array.from(bytes),
    isEvalSupported: false,
    maxImageSize: 16_000_000,
    stopAtErrors: true,
    standardFontDataUrl: join(pdfRoot, "standard_fonts") + sep,
    cMapUrl: join(pdfRoot, "cmaps") + sep,
    cMapPacked: true,
  });
  try {
    const pdf = await task.promise;
    if (pageNumber > pdf.numPages) {
      throw Object.assign(new Error(`PDF ${pdf.numPages} sayfa içeriyor. Geçerli bir sayfa numarası yaz.`), { status: 422 });
    }

    const page = await pdf.getPage(pageNumber);
    const original = page.getViewport({ scale: 1 });
    const scale = Math.min(3, 1800 / Math.max(original.width, original.height));
    const viewport = page.getViewport({ scale });
    const canvas = createCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
    const context = canvas.getContext("2d");
    await page.render({
      canvasContext: context as unknown as CanvasRenderingContext2D,
      viewport,
      background: "#fff",
    }).promise;
    const text = (await page.getTextContent()).items.map((item) =>
      "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
    ).join("").trim().slice(0, 6000);

    return { base64: canvas.toBuffer("image/jpeg", 88).toString("base64"), text, pages: pdf.numPages };
  } catch (error) {
    if ((error as { status?: number })?.status === 422) throw error;
    throw Object.assign(new Error("PDF okunamadı. Dosyanın sağlam ve parola korumasız olduğundan emin ol.", { cause: error }), { status: 422 });
  } finally {
    await task.destroy();
  }
}
