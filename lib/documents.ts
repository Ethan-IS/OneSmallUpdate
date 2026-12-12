import { assetURL, MAX_FILE_MB, type Attachment } from "./base";

type Requirement = {
  code: string;
  version: string;
  evidence: string;
  source: "original" | "update";
};
type FileStatus = "match" | "outdated" | "unverified" | "ambiguous" | "invalid";
export type InspectedFile = {
  file: Attachment;
  status: FileStatus;
  evidence: string;
  outputName?: string;
};
export type FileCheck = {
  requirements: Requirement[];
  items: InspectedFile[];
  missing: string[];
  ambiguous: string[];
  ready: boolean;
};

export async function readPDF(file: File): Promise<Attachment> {
  const entry: Attachment = {
    id: crypto.randomUUID(),
    file,
    text: "",
    pages: 0,
  };
  if (file.size > MAX_FILE_MB * 1024 * 1024)
    return { ...entry, issue: "large" };
  if (!/\.pdf$/i.test(file.name) || !file.size)
    return { ...entry, issue: "invalid" };
  try {
    const pdfjs = await import("pdfjs-dist");
    pdfjs.GlobalWorkerOptions.workerSrc = assetURL(
      "runtime/pdf.worker.min.mjs",
    );
    const task = pdfjs.getDocument({
      data: new Uint8Array(await file.arrayBuffer()),
      cMapUrl: assetURL("runtime/cmaps/"),
      cMapPacked: true,
      useSystemFonts: true,
      stopAtErrors: true,
    });
    try {
      const pdf = await task.promise;
      entry.pages = pdf.numPages;
      if (pdf.numPages > 40) return { ...entry, issue: "large" };
      for (let index = 1; index <= pdf.numPages; index++) {
        const page = await pdf.getPage(index);
        const items = await page.getTextContent();
        const text = items.items
          .map((item) =>
            "str" in item ? item.str + (item.hasEOL ? "\n" : " ") : "",
          )
          .join("");
        entry.text += text.trim() + "\n";
        if (entry.text.length > 180000)
          return { ...entry, text: "", issue: "large" };
        page.cleanup();
      }
      if (!entry.text.trim()) entry.issue = "unreadable";
    } finally {
      await task.destroy();
    }
    return entry;
  } catch (err) {
    return {
      ...entry,
      text: "",
      issue:
        err instanceof Error && err.name === "PasswordException"
          ? "locked"
          : "invalid",
    };
  }
}

export const labelFor = (r: Pick<Requirement, "code" | "version">) =>
  r.code + (r.version ? " v" + r.version : "");

// A short identifier is more reliable than a filename. Only structured form codes qualify.
const formID =
  /(?<![A-Za-z0-9-])([A-Z]{1,12}[-_]\d{1,6}[A-Z]?)(?![A-Za-z0-9-])(?:[ \t]*(?:rev(?:ision)?\.?|ver(?:sion)?\.?|v|개정)\s*[:.#-]?\s*(\d+(?:\.\d+)*))?/gi;
export const mentionsForm = (text: string) => new RegExp(formID).test(text);

function references(text: string, source: Requirement["source"]) {
  const refs: Requirement[] = [];
  for (const row of text.normalize("NFKC").split(/\n+|(?<=[.!?])\s+/)) {
    for (const match of row.matchAll(formID)) {
      refs.push({
        code: match[1].toUpperCase().replace("_", "-"),
        version: match[2] || "",
        source,
        evidence: row.trim().replace(/\s+/g, " "),
      });
    }
  }
  return refs;
}

export function inspectFiles(
  original: string,
  update: string,
  files: Attachment[],
): FileCheck {
  const required = new Map<string, Requirement>();
  const conflicting = new Set<string>();
  for (const ref of [
    ...references(original, "original"),
    ...references(update, "update"),
  ]) {
    const prior = required.get(ref.code);
    if (
      /\b(?:no longer required|omit|disregard|do not submit)\b|제출\s*불필요|제외해/i.test(
        ref.evidence,
      )
    ) {
      conflicting.add(ref.code);
      continue;
    }
    if (
      prior &&
      prior.source === ref.source &&
      prior.version &&
      ref.version &&
      prior.version !== ref.version
    ) {
      conflicting.add(ref.code);
    }
    if (!prior || ref.version) required.set(ref.code, ref);
  }
  const requirements = [...required.values()];
  const candidates = new Map<string, InspectedFile[]>();
  const items = files.map<InspectedFile>((file) => {
    if (file.issue) return { file, status: "invalid", evidence: "" };
    const refs = references(file.text, "original");
    const relevant = refs.filter((r) => required.has(r.code));
    const evidence = [
      ...new Set((relevant.length ? relevant : refs).map((r) => r.evidence)),
    ]
      .slice(0, 4)
      .join(" · ");
    if (!relevant.length) return { file, status: "unverified", evidence };
    const unique = [...new Set(relevant.map(labelFor))];
    if (unique.length > 1) {
      relevant.forEach((r) => conflicting.add(r.code));
      return { file, status: "ambiguous", evidence };
    }
    const ref = relevant[0];
    const wanted = required.get(ref.code)!;
    if (
      /(?:^|\n)\s*(?:SUPERSEDED|OBSOLETE|VOID|폐기본|구양식)\s*(?:\n|$)/i.test(
        file.text,
      )
    )
      return { file, status: "outdated", evidence };
    if (wanted.version && ref.version !== wanted.version) {
      return {
        file,
        status: ref.version ? "outdated" : "unverified",
        evidence,
      };
    }
    const item: InspectedFile = {
      file,
      status: "match",
      evidence,
      outputName: labelFor(ref).replace(" ", "_") + ".pdf",
    };
    const group = candidates.get(ref.code) ?? [];
    group.push(item);
    candidates.set(ref.code, group);
    return item;
  });
  for (const [code, group] of candidates) {
    if (group.length > 1 || conflicting.has(code)) {
      conflicting.add(code);
      group.forEach((item) => {
        item.status = "ambiguous";
        delete item.outputName;
      });
    }
  }
  const missing = requirements
    .filter((r) => !candidates.has(r.code) && !conflicting.has(r.code))
    .map(labelFor);
  return {
    requirements,
    items,
    missing,
    ambiguous: [...conflicting],
    ready:
      !!requirements.length &&
      missing.length === 0 &&
      conflicting.size === 0 &&
      items.every((i) => i.status !== "invalid"),
  };
}

export async function makeArchive(check: FileCheck) {
  if (!check.ready)
    throw new Error("Resolve the document checks before export");
  const { default: JSZip } = await import("jszip");
  const zip = new JSZip();
  for (const item of check.items) {
    if (item.status === "match" && item.outputName) {
      zip.file(item.outputName, await item.file.file.arrayBuffer());
    }
  }
  return zip.generateAsync({ type: "blob", compression: "DEFLATE" });
}
