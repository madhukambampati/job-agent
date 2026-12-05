import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";

export async function extractText(file: File): Promise<{ text: string; pages: number }> {
  if (file.size > 5 * 1024 * 1024) throw new Error("Choose a résumé that is 5 MB or smaller.");
  const name = file.name.toLowerCase();
  if (name.endsWith(".doc")) throw new Error("Please re-save as .docx or PDF.");
  if (name.endsWith(".pdf")) {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
    const loadingTask = pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) });
    const pdf = await loadingTask.promise;
    const parts: string[] = [];
    const empty: number[] = [];
    for (let i = 1; i <= pdf.numPages; i++) {
      const content = await (await pdf.getPage(i)).getTextContent();
      const line = content.items.map((it) => ("str" in it ? it.str + (it.hasEOL ? "\n" : " ") : "")).join("");
      if (!line.trim()) empty.push(i);
      parts.push(`[Page ${i}]\n${line}`);
    }
    const pages = pdf.numPages;
    await loadingTask.destroy();
    if (empty.length) throw new Error(`Page ${empty.join(", ")} has no readable text. Run OCR or upload a text-based PDF.`);
    const text = clean(parts.join("\n\n"));
    if (text.length / pages < 100) throw new Error("This PDF looks scanned (no text layer). Upload a text-based PDF or DOCX.");
    return { text: limitText(text), pages };
  }
  if (name.endsWith(".docx")) {
    const mammoth = (await import("mammoth")).default;
    const { value } = await mammoth.extractRawText({ arrayBuffer: await file.arrayBuffer() });
    if (!value.trim()) throw new Error("This Word document has no readable text.");
    return { text: limitText(clean(value)), pages: 0 };
  }
  if (name.endsWith(".txt")) {
    const text = await file.text();
    if (!text.trim()) throw new Error("This text file is empty.");
    return { text: limitText(clean(text)), pages: 0 };
  }
  throw new Error("Unsupported file. Upload a PDF, Word (.docx) or .txt file.");
}

function clean(t: string) {
  return t
    .replace(/(\w)-\n(\w)/g, "$1$2")
    .replace(/Page \d+ of \d+/gi, "")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function limitText(text: string) {
  if (text.length > 100_000) throw new Error("This résumé has too much text. Upload a shorter version (up to 100,000 characters).");
  return text;
}
