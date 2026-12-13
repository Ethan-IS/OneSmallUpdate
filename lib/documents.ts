import { assetURL, MAX_FILE_MB, type Attachment } from "./base";

type Requirement = {
  code: string;
  version: string;
  evidence: string;
  source: "original" | "update" | "reply";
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
  /(?<![A-Za-z0-9-])(?!(?:UTC|GMT)-)([A-Z]{1,12}[-_]\d{1,6}[A-Z]?)(?![A-Za-z0-9-])(?:[ \t]*(?:rev(?:ision)?\.?|ver(?:sion)?\.?|v|개정)\s*[:.#-]?\s*(\d+(?:\.\d+)*)(?![A-Za-z0-9_-]|\.\d))?/gi;
export const mentionsForm = (text: string) => new RegExp(formID).test(text);

export const withoutFormIDs = (text: string) => text.replace(formID, " ");

function readCode(
  match: RegExpMatchArray,
  evidence: string,
  source: Requirement["source"],
): Requirement {
  return {
    code: match[1].toUpperCase().replace("_", "-"),
    version: match[2] || "",
    source,
    evidence,
  };
}

// Only discard the superseded side of an explicit same-form replacement.
// Adjacent versions joined by "or" still need a human decision.
function references(text: string, source: Requirement["source"]) {
  const refs: Requirement[] = [];
  for (const row of text.normalize("NFKC").split(/\n+|(?<=[.!?])\s+/)) {
    const evidence = row.trim().replace(/\s+/g, " ");
    const matches = [...evidence.matchAll(formID)];
    const codes = matches.map((m) => readCode(m, evidence, source));
    const superseded = new Set<number>();
    for (let i = 1; i < matches.length; i++) {
      if (codes[i - 1].code !== codes[i].code) continue;
      const previous = matches[i - 1];
      const between = evidence
        .slice(previous.index + previous[0].length, matches[i].index)
        .trim();
      const before = evidence.slice(0, previous.index);
      if (
        /^(?:→|->|대신|말고|에서|을 대신해|를 대신해)$/i.test(between) ||
        (/^with$/i.test(between) && /\breplace\s*$/i.test(before)) ||
        (/^to$/i.test(between) &&
          /\b(?:from|change|update|switch)\s*$/i.test(before))
      )
        superseded.add(i - 1);
      if (/^(?:instead of|replaces|rather than)$/i.test(between))
        superseded.add(i);
    }
    codes.forEach((code, i) => {
      if (!superseded.has(i)) refs.push(code);
    });
  }
  return refs;
}

const identityField =
  /^(?:(?:form|document|doc)(?:\s*(?:code|id|number|no\.?))?|(?:양식|서식|문서)(?:\s*(?:코드|번호|ID))?)\s*[:#-]?\s*$/i;
const obsolete =
  /(?:^|[-–—|[(]\s*|^(?:status|상태)\s*[:=-]\s*)(?:superseded|obsolete|void|폐기본?|구양식)[)\]]?$/i;

// A reference in the body is not the PDF's identity. Prefer labelled fields
// and otherwise accept standalone form headings. Never infer from the filename.
export function documentIdentity(text: string) {
  const fields: Requirement[] = [];
  const headings: Requirement[] = [];
  let retired = "";
  for (const raw of text.normalize("NFKC").split(/\n+/)) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (obsolete.test(line)) retired = line;
    const matches = [...line.matchAll(formID)];
    if (!matches.length) continue;
    const first = matches[0];
    const prefix = line.slice(0, first.index).trim();
    const suffix = line.slice(first.index + first[0].length).trim();
    const labelled = identityField.test(prefix);
    if (!labelled && (prefix || (suffix && !/^[-–—|[(]/.test(suffix))))
      continue;
    const group = labelled ? fields : headings;
    for (const match of matches) group.push(readCode(match, line, "original"));
  }
  return { refs: fields.length ? fields : headings, retired };
}

// Multilingual OCR sometimes turns the letters of a form ID into digits.
// Require a labelled field, same line, matching number and identical revision.
// Never change a valid ID or infer one from the requested list.
export function scanCodeCandidates(text: string, english?: string) {
  const lines = text.trim().split(/\n/);
  const second = english?.trim().split(/\n/);
  const suggestions: { before: string; after: string }[] = [];
  let retry = false;
  if (second && second.length !== lines.length)
    return { text, retry, suggestions };
  const corrected = lines.map((line, i) => {
    const candidate =
      /([A-Z0-9]{1,12})[-_](\d{1,6}[A-Z]?)\s*v\s*(\d+(?:\.\d+)*)\s*$/i.exec(
        line,
      );
    if (
      !candidate ||
      !/\d/.test(candidate[1]) ||
      !identityField.test(line.slice(0, candidate.index).trim())
    )
      return line;
    retry = true;
    if (!second) return line;
    const matches = [...second[i].matchAll(formID)];
    if (matches.length !== 1) return line;
    const match = matches[0];
    if (
      match[1].length !== candidate[1].length + 1 + candidate[2].length ||
      !match[1]
        .toUpperCase()
        .replace("_", "-")
        .endsWith("-" + candidate[2].toUpperCase()) ||
      match[2] !== candidate[3]
    )
      return line;
    const after = match[1].toUpperCase().replace("_", "-") + " v" + match[2];
    suggestions.push({ before: candidate[0].trim(), after });
    return line.slice(0, candidate.index) + after;
  });
  return { text: corrected.join("\n"), retry, suggestions };
}

export function inspectFiles(
  original: string,
  update: string,
  files: Attachment[],
  reply: string | readonly string[] = "",
): FileCheck {
  const required = new Map<string, Requirement>();
  const conflicting = new Set<string>();
  // Compare versions within each message. A later explicit version can
  // resolve an earlier conflict without relaxing unrelated requirements.
  const replies = typeof reply === "string" ? [reply] : reply;
  for (const group of [
    references(original, "original"),
    references(update, "update"),
    ...replies.map((message) => references(message, "reply")),
  ]) {
    const seen = new Set<string>();
    for (const ref of group) {
      const sameMessage = seen.has(ref.code);
      const prior = required.get(ref.code);
      if (
        (ref.source === "reply" &&
          /\?|？|\b(?:maybe|if|unless|might|possibly)\b|혹시|미정|검토/i.test(
            ref.evidence,
          )) ||
        /\b(?:no longer required|omit|disregard|(?:do not|don’t|don't|never) (?:use|submit|include)|not required)\b|제출\s*불필요|제외해|(?:사용|제출)하지\s*마/i.test(
          ref.evidence,
        )
      ) {
        conflicting.add(ref.code);
        seen.add(ref.code);
        continue;
      }
      if (ref.version) {
        if (!sameMessage) conflicting.delete(ref.code);
        seen.add(ref.code);
      }
      if (
        prior &&
        sameMessage &&
        prior.version &&
        ref.version &&
        prior.version !== ref.version
      ) {
        conflicting.add(ref.code);
      }
      if (!prior || ref.version) required.set(ref.code, ref);
    }
  }
  const requirements = [...required.values()];
  const candidates = new Map<string, InspectedFile[]>();
  const items = files.map<InspectedFile>((file) => {
    if (file.issue) return { file, status: "invalid", evidence: "" };
    const { refs, retired } = documentIdentity(file.text);
    const relevant = refs.filter((r) => required.has(r.code));
    const evidence = [
      ...new Set([retired, ...refs.map((r) => r.evidence)].filter(Boolean)),
    ]
      .slice(0, 4)
      .join(" · ");
    if (!relevant.length) return { file, status: "unverified", evidence };
    if (retired) return { file, status: "outdated", evidence };
    const unique = [...new Set(refs.map(labelFor))];
    if (unique.length > 1) {
      relevant.forEach((r) => conflicting.add(r.code));
      return { file, status: "ambiguous", evidence };
    }
    const ref = relevant[0];
    const wanted = required.get(ref.code)!;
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
