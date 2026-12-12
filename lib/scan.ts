import { scanCodeCandidates } from "./documents";
import { assetURL, type Attachment } from "./base";

// Explicitly opt in to OCR. A scan is never eligible for export until confirmed in the UI.
export async function recognizeScan(
  doc: Attachment,
  signal: AbortSignal,
  onPage: (page: number) => void,
) {
  if (doc.issue !== "unreadable" || doc.pages < 1 || doc.pages > 40)
    throw new Error("Invalid scan");
  const [pdfjs, ocr] = await Promise.all([
    import("pdfjs-dist"),
    import("tesseract.js"),
  ]);
  signal.throwIfAborted();
  const root = new URL(assetURL("runtime/ocr/"), location.origin).href;
  const worker = await ocr.createWorker(["eng", "kor"], ocr.OEM.LSTM_ONLY, {
    workerPath: root + "worker.min.js",
    corePath: root,
    langPath: root,
    workerBlobURL: false,
    cacheMethod: "none",
    errorHandler: () => {},
  });
  let stopped = false;
  const stop = () => {
    if (!stopped) {
      stopped = true;
      void worker.terminate();
    }
  };
  signal.addEventListener("abort", stop, { once: true });
  try {
    signal.throwIfAborted();
    pdfjs.GlobalWorkerOptions.workerSrc = assetURL(
      "runtime/pdf.worker.min.mjs",
    );
    const task = pdfjs.getDocument({
      data: new Uint8Array(await doc.file.arrayBuffer()),
      stopAtErrors: true,
    });
    try {
      const pdf = await task.promise;
      let text = "";
      const suggestions: { before: string; after: string }[] = [];
      for (let index = 1; index <= pdf.numPages; index++) {
        signal.throwIfAborted();
        onPage(index);
        const page = await pdf.getPage(index);
        const base = page.getViewport({ scale: 1 });
        const viewport = page.getViewport({
          scale: Math.min(3, 2100 / Math.max(base.width, base.height)),
        });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        try {
          await page.render({ canvas, viewport }).promise;
          signal.throwIfAborted();
          const { data } = await worker.recognize(canvas);
          let pageText = data.text.trim();
          if (scanCodeCandidates(pageText).retry) {
            signal.throwIfAborted();
            await worker.reinitialize("eng");
            const english = await worker.recognize(canvas);
            const recovered = scanCodeCandidates(pageText, english.data.text);
            pageText = recovered.text;
            suggestions.push(...recovered.suggestions);
            if (index < pdf.numPages) await worker.reinitialize("eng+kor");
          }
          text += pageText + "\n";
          if (text.length > 180000) throw new Error("OCR text too long");
        } finally {
          canvas.width = 0;
          canvas.height = 0;
          page.cleanup();
        }
      }
      if (!text.trim()) throw new Error("Blank OCR result");
      return { text: text.trim(), suggestions };
    } finally {
      await task.destroy();
    }
  } finally {
    signal.removeEventListener("abort", stop);
    stop();
  }
}
