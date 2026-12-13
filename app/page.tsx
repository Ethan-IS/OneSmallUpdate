"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CircleHelp,
  Files,
  FileText,
  Plus,
  ReceiptText,
  Calculator,
  MessageSquareText,
  Trash2,
  X,
} from "lucide-react";
import {
  assetURL,
  examples,
  MAX_FILES,
  type Attachment,
  type Locale,
  type Project,
} from "../lib/base";
import { readPDF } from "../lib/documents";
import {
  reviewProject,
  type Phase,
  type Review,
  type ReplyEdits,
} from "../lib/review";
import { Guide, Evidence, Overlay, type Panel } from "./dialog";
import { phaseName, Receipt } from "./receipt";
import { EstimatePanel, FollowUpPanel, EstimateDownload } from "./terms";
import { ReviewRecord } from "./record";
import { ScanPanel } from "./scan";
import { applyReply } from "../lib/followup";
import {
  proposal,
  quoteExample,
  samplePricing,
  type Deal,
} from "../lib/estimate";

type Sample = "brief" | "quote" | "indirect";
const indirect = {
  en: "It would be great if this worked offline. Use OPS-14 v2. Portal deadline Dec 18, 2026 at 16:00 UTC.",
  ko: "지하철에서 신호가 끊겨도 댓글을 쓸 수 있을까요? 양식은 OPS-14 v2를 써주세요. 마감은 2026년 12월 19일 01:00 KST입니다.",
};

const initial: Project = {
  original: examples.en.original,
  update: examples.en.update,
  files: [],
};
const empty: Project = { original: "", update: "", files: [] };
function issueLabel(file: Attachment, en: boolean) {
  if (!file.issue)
    return (
      (file.ocr ? (en ? "OCR checked · " : "OCR 확인 · ") : "") +
      (file.file.size / 1024).toFixed(1) +
      " KB · " +
      (en
        ? file.pages + (file.pages === 1 ? " page" : " pages")
        : file.pages + "쪽")
    );
  return {
    invalid: en
      ? "Unreadable PDF. Replace this file."
      : "손상되거나 잘못된 PDF입니다.",
    large: en
      ? "Limit 10 MB, 40 pages or 180k characters."
      : "10MB, 40쪽, 18만 자 이내의 문서를 넣으세요.",
    locked: en
      ? "Password protected. Use an unlocked copy."
      : "암호가 설정되어 있습니다. 잠금 해제 후 추가하세요.",
    unreadable: en
      ? "Scan detected. Check the form with OCR."
      : "스캔 문서입니다. OCR로 확인하세요.",
  }[file.issue];
}

export default function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [project, setProject] = useState<Project>(initial);
  const [baseReview, setReview] = useState<Review | null>(null);
  const [deals, setDeals] = useState<Partial<Record<Locale | "own", Deal>>>({});
  const [scenario, setScenario] = useState<Sample>("brief");
  const quoted = scenario === "quote";
  const [scan, setScan] = useState<Attachment | null>(null);
  const [drafts, setDrafts] = useState<Partial<Record<Locale, ReplyEdits>>>({});
  const [phase, setPhase] = useState<Phase | null>("files");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const [demo, setDemo] = useState(true);
  const active = useRef<AbortController | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const en = locale === "en";
  const key = demo ? locale : "own";
  const deal = deals[key] ?? {};
  const edits = drafts[locale] ?? {};
  const review = baseReview
    ? applyReply(baseReview, project, deal.reply)
    : null;
  const estimate = review ? proposal(review, deal, edits) : null;
  function save(value: Deal, showReply = false) {
    setDeals({ ...deals, [key]: value });
    setPanel(showReply ? "scope" : null);
  }
  const titles = {
    sampleFollow: en ? "Review client reply" : "고객 답변 검토",
    record: en ? "Review evidence" : "판단 근거",
    estimate: en ? "Estimate extras" : "추가 작업 견적",
    follow: en ? "Review client reply" : "고객 답변 검토",
    ocr: en ? "Verify a scan" : "스캔 문서 확인",
    help: en ? "How it works" : "사용 방법",
    scope: en ? "Scope & reply" : "작업 범위와 회신",
    deadline: en ? "Deadline check" : "마감 확인",
    files: en ? "Delivery files" : "제출 파일",
  };
  function stop() {
    active.current?.abort();
    active.current = null;
    setPhase(null);
  }
  function begin() {
    active.current?.abort();
    active.current = new AbortController();
    setError("");
    return active.current.signal;
  }
  function edit(next: Project) {
    stop();
    setError("");
    setReview(null);
    setDrafts({});
    setDeals(
      next.original === project.original && next.update === project.update
        ? { own: deal }
        : {},
    );
    setProject(next);
    setDemo(false);
  }
  async function analyze(
    input: Project,
    signal: AbortSignal,
    shiftFocus: boolean,
    quick = false,
    pricePreview = false,
  ) {
    if (!input.original.trim() || !input.update.trim()) {
      setError(
        en
          ? "Fill in both the original brief and the client update."
          : "기존 의뢰서와 추가 요청을 모두 입력해 주세요.",
      );
      setPhase(null);
      return;
    }
    setReview(null);
    try {
      if (pricePreview && !quick) {
        const early = await reviewProject(input, () => {}, signal, false);
        signal.throwIfAborted();
        setReview(early);
      }
      const report = await reviewProject(
        input,
        (p) => {
          if (!signal.aborted) setPhase(p);
        },
        signal,
        !quick,
      );
      signal.throwIfAborted();
      setReview(report);
      if (shiftFocus && window.matchMedia("(max-width: 850px)").matches) {
        requestAnimationFrame(() =>
          document.getElementById("results")?.focus(),
        );
      }
    } catch {
      if (!signal.aborted)
        setError(
          en
            ? "Review interrupted. Check the text and try again."
            : "검토 중 오류가 발생했습니다. 입력을 확인하고 다시 시도하세요.",
        );
    } finally {
      if (!signal.aborted) setPhase(null);
    }
  }
  async function loadExample(
    lang: Locale,
    shiftFocus: boolean,
    example: Sample = "brief",
  ) {
    const signal = begin();
    const sample = examples[lang];
    const withEstimate = example === "quote";
    // Start fetching the known sample's encoder while PDF.js reads its files.
    // Leave English to the built-in model when the browser offers that API.
    if (lang === "ko" || !("LanguageModel" in globalThis)) {
      void import("../lib/localModel")
        .then(({ prepareModel }) =>
          signal.aborted
            ? undefined
            : prepareModel(lang === "ko" ? "multi" : "en"),
        )
        .catch(() => {}); // reviewProject labels fallback and handles retries.
    }
    const input: Project = {
      original: sample.original,
      update: withEstimate
        ? [...quoteExample[lang].asks, quoteExample[lang].update].join(" ")
        : example === "indirect"
          ? indirect[lang]
          : sample.update,
      files: [],
    };
    setDemo(true);
    const reset = !demo || lang === locale || scenario !== example;
    setScenario(example);
    if (reset) setDrafts({});
    setDeals((current) => {
      const book = reset ? {} : current;
      return withEstimate && !book[lang]
        ? { ...book, [lang]: { pricing: samplePricing(lang) } }
        : book;
    });
    setReview(null);
    setProject(input);
    setPhase("files");
    try {
      const files = await Promise.all(
        examples.en.names.map(async (name, i) => {
          const response = await fetch(assetURL("examples/" + name), {
            signal,
          });
          if (!response.ok) throw new Error("Sample unavailable");
          const file = new File([await response.blob()], sample.names[i], {
            type: "application/pdf",
          });
          return readPDF(file);
        }),
      );
      signal.throwIfAborted();
      const withFiles = { ...input, files };
      setProject(withFiles);
      await analyze(withFiles, signal, shiftFocus, false, withEstimate);
    } catch {
      if (!signal.aborted) {
        setPhase(null);
        setError(
          lang === "en"
            ? "Example files could not load. Try again or add your own."
            : "예시 파일을 다시 불러오거나 직접 추가해 주세요.",
        );
      }
    }
  }
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const chosen = params.get("demo");
    const lang = params.get("lang") === "ko" ? "ko" : "en";
    setLocale(lang);
    document.documentElement.lang = lang;
    void loadExample(
      lang,
      chosen === "quote" || chosen === "indirect",
      chosen === "quote" || chosen === "indirect" ? chosen : "brief",
    );
    return () => active.current?.abort();
  }, []);
  function switchLanguage(next: Locale) {
    if (next === locale) return;
    document.documentElement.lang = next;
    setLocale(next);
    setError("");
    if (demo) void loadExample(next, false, scenario);
  }
  async function addFiles(list: FileList | null) {
    if (!list?.length || phase === "files") return;
    if (project.files.length + list.length > MAX_FILES) {
      setError(
        en
          ? "You can review up to 5 PDFs. Remove a file to add another."
          : "PDF는 5개까지 검토할 수 있습니다. 파일을 제거한 뒤 추가하세요.",
      );
      return;
    }
    const incoming = Array.from(list);
    if (incoming.some((f) => !/\.pdf$/i.test(f.name))) {
      setError(en ? "Add PDF files only." : "PDF 파일을 넣어 주세요.");
      return;
    }
    const signal = begin();
    setDeals({ own: deal });
    setDemo(false);
    setPhase("files");
    setReview(null);
    setDrafts({});
    const files = await Promise.all(incoming.map(readPDF));
    if (!signal.aborted) {
      setProject((p) => ({ ...p, files: [...p.files, ...files] }));
      setPhase(null);
    }
  }
  return (
    <>
      <header className="top">
        <div className="brand">
          <ReceiptText aria-hidden="true" />
          One Small Update
        </div>
        <nav
          className="flex items-center"
          aria-label={en ? "Controls" : "설정"}
        >
          <button
            className="help"
            onClick={() => setPanel("help")}
            aria-label={titles.help}
          >
            <CircleHelp />
            <span>{titles.help}</span>
          </button>
          <div className="locale">
            <button
              lang="en"
              aria-pressed={en}
              onClick={() => switchLanguage("en")}
            >
              EN
            </button>
            <span>/</span>
            <button
              lang="ko"
              aria-pressed={!en}
              onClick={() => switchLanguage("ko")}
            >
              KO
            </button>
          </div>
        </nav>
      </header>
      <main lang={locale}>
        <div className="intro">
          <h1>
            {en ? (
              <>
                Just a <em>small update.</em>
              </>
            ) : (
              <>
                첨부만 <em>살짝 바꿨어요.</em>
              </>
            )}
          </h1>
          <p>
            {en
              ? "Catch scope creep, deadline conflicts, and outdated files before you deliver."
              : "추가된 일, 엇갈린 마감, 오래된 양식을 제출 전에 확인하세요."}
          </p>
        </div>
        <div className="workspace">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!phase) void analyze(project, begin(), true);
            }}
          >
            <div className="form-top">
              <h2>{en ? "Project inputs" : "의뢰 내용"}</h2>
              <div className="actions">
                <button type="button" onClick={() => loadExample(locale, true)}>
                  <Files />
                  {en ? "Load example" : "예시 불러오기"}
                </button>
                <button type="button" onClick={() => edit(empty)}>
                  <Trash2 />
                  {en ? "Clear" : "비우기"}
                </button>
              </div>
            </div>
            {(["original", "update"] as const).map((key) => (
              <div className="field" key={key}>
                <label htmlFor={key}>
                  {key === "original"
                    ? en
                      ? "Original brief"
                      : "기존 의뢰서"
                    : en
                      ? "Client update"
                      : "추가 요청"}
                </label>
                <textarea
                  id={key}
                  value={project[key]}
                  maxLength={12000}
                  disabled={phase === "files"}
                  placeholder={
                    key === "original"
                      ? en
                        ? "Paste the agreed scope, deadline, and form IDs…"
                        : "기존 작업 범위, 마감, 제출 양식 코드를 넣으세요."
                      : en
                        ? "Paste the latest message or revised brief…"
                        : "새로 받은 메일이나 정정 공고를 넣으세요."
                  }
                  onChange={(e) => edit({ ...project, [key]: e.target.value })}
                />
              </div>
            ))}
            <div
              className="field attachments"
              onDragOver={(e) => {
                e.preventDefault();
                setDrag(true);
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDrag(false);
                void addFiles(e.dataTransfer.files);
              }}
            >
              <span className="field-name">
                {en ? "Attachments" : "첨부파일"}
              </span>
              <input
                type="file"
                hidden
                ref={picker}
                multiple
                accept=".pdf,application/pdf"
                aria-label={en ? "Choose PDFs" : "PDF 선택"}
                onChange={(e) => {
                  void addFiles(e.currentTarget.files);
                  e.currentTarget.value = "";
                }}
              />
              <div className={"file-list" + (drag ? " dragging" : "")}>
                {project.files.length === 0 && (
                  <button
                    type="button"
                    className="drop"
                    onClick={() => picker.current?.click()}
                    disabled={phase === "files"}
                  >
                    <FileText />
                    {phase === "files"
                      ? phaseName("files", en)
                      : en
                        ? "Drop PDFs here or browse · Up to 5 files"
                        : "PDF를 놓거나 클릭하여 추가 · 최대 5개"}
                  </button>
                )}
                {project.files.map((doc) => (
                  <div className="file-row" key={doc.id}>
                    <span className="pdf-icon" aria-hidden="true">
                      PDF
                    </span>
                    <div className="file-details">
                      <strong title={doc.file.name}>{doc.file.name}</strong>
                      <span className={doc.issue ? "caution" : ""}>
                        {issueLabel(doc, en)}
                      </span>
                    </div>
                    {doc.issue === "unreadable" && (
                      <button
                        type="button"
                        className="ocr-open"
                        onClick={() => {
                          setScan(doc);
                          setPanel("ocr");
                        }}
                      >
                        OCR
                      </button>
                    )}
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={(en ? "Remove " : "제거 ") + doc.file.name}
                      onClick={() =>
                        edit({
                          ...project,
                          files: project.files.filter((f) => f.id !== doc.id),
                        })
                      }
                    >
                      <X />
                    </button>
                  </div>
                ))}
              </div>
              <div className="file-actions">
                {!!project.files.length && (
                  <button
                    type="button"
                    className="add"
                    disabled={
                      phase === "files" || project.files.length >= MAX_FILES
                    }
                    onClick={() => picker.current?.click()}
                  >
                    <Plus />
                    {en ? "Add PDFs" : "PDF 추가"}
                  </button>
                )}
                {demo && (
                  <button
                    className="try-quote"
                    type="button"
                    disabled={!!phase}
                    onClick={() =>
                      loadExample(locale, true, quoted ? "indirect" : "quote")
                    }
                  >
                    {quoted ? <MessageSquareText /> : <Calculator />}
                    {quoted
                      ? en
                        ? "Try an indirect request"
                        : "간접 요청 예시"
                      : en
                        ? "Try a $900 update"
                        : "90만 원 견적 예시"}
                  </button>
                )}
              </div>
            </div>
            {error && (
              <p className="caution" role="alert">
                {error}
              </p>
            )}
            {demo && quoted && !phase && estimate?.ready ? (
              deal.reply ? (
                <EstimateDownload
                  locale={locale}
                  p={estimate}
                  sample={!!deal.pricing?.sample}
                  prominent
                />
              ) : (
                <button
                  className="primary"
                  type="button"
                  onClick={() => setPanel("sampleFollow")}
                >
                  {en ? "Try the client’s reply" : "고객 답변으로 다시 계산"}{" "}
                  <ArrowRight />
                </button>
              )
            ) : (
              <button className="primary" type="submit" disabled={!!phase}>
                {phase
                  ? phaseName(phase, en)
                  : en
                    ? "Review changes"
                    : "변경 사항 검토"}{" "}
                {!phase && <ArrowRight />}
              </button>
            )}
          </form>
          <Receipt
            locale={locale}
            review={review}
            phase={phase}
            open={setPanel}
            estimate={estimate}
            edits={edits}
            deal={deal}
            quick={() => void analyze(project, begin(), true, true)}
          />
        </div>
      </main>
      {panel && (
        <Overlay key={panel} title={titles[panel]} close={() => setPanel(null)}>
          {panel === "help" ? (
            <Guide locale={locale} />
          ) : panel === "record" && baseReview && review ? (
            <ReviewRecord
              original={baseReview}
              review={review}
              locale={locale}
              deal={deal}
              edits={edits}
              open={setPanel}
            />
          ) : panel === "ocr" && scan ? (
            <ScanPanel
              doc={scan}
              locale={locale}
              onConfirm={(verified) => {
                edit({
                  ...project,
                  files: project.files.map((x) =>
                    x.id === verified.id ? verified : x,
                  ),
                });
                setScan(null);
                setPanel(null);
              }}
            />
          ) : panel === "estimate" && baseReview ? (
            <EstimatePanel
              locale={locale}
              original={baseReview}
              edits={edits}
              deal={deal}
              save={save}
            />
          ) : (panel === "follow" || panel === "sampleFollow") && baseReview ? (
            <FollowUpPanel
              locale={locale}
              original={baseReview}
              edits={edits}
              deal={deal}
              save={save}
              project={project}
              sample={demo && quoted}
              startSample={panel === "sampleFollow"}
            />
          ) : (
            review && (
              <Evidence
                deal={deal}
                open={setPanel}
                locale={locale}
                review={review}
                panel={panel}
                edits={drafts[locale] ?? {}}
                onEdit={(value) =>
                  setDrafts((previous) => ({ ...previous, [locale]: value }))
                }
              />
            )
          )}
        </Overlay>
      )}
    </>
  );
}
