"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  CircleHelp,
  Files,
  FileText,
  Plus,
  ReceiptText,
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
import { reviewProject, type Phase, type Review } from "../lib/review";
import { Guide, Evidence, Overlay, type Panel } from "./dialog";
import { phaseName, Receipt } from "./receipt";

const initial: Project = {
  original: examples.en.original,
  update: examples.en.update,
  files: [],
};
const empty: Project = { original: "", update: "", files: [] };
function issueLabel(file: Attachment, en: boolean) {
  if (!file.issue)
    return (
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
      ? "No text found. Try a searchable PDF."
      : "추출할 텍스트가 없습니다. 텍스트 PDF를 넣으세요.",
  }[file.issue];
}

export default function App() {
  const [locale, setLocale] = useState<Locale>("en");
  const [project, setProject] = useState<Project>(initial);
  const [review, setReview] = useState<Review | null>(null);
  const [phase, setPhase] = useState<Phase | null>("files");
  const [panel, setPanel] = useState<Panel | null>(null);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  const [demo, setDemo] = useState(true);
  const active = useRef<AbortController | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const en = locale === "en";
  const titles = {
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
    setProject(next);
    setDemo(false);
  }
  async function analyze(
    input: Project,
    signal: AbortSignal,
    shiftFocus: boolean,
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
      const report = await reviewProject(
        input,
        (p) => {
          if (!signal.aborted) setPhase(p);
        },
        signal,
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
  async function loadExample(lang: Locale, shiftFocus: boolean) {
    const signal = begin();
    const sample = examples[lang];
    const input: Project = {
      original: sample.original,
      update: sample.update,
      files: [],
    };
    setDemo(true);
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
      await analyze(withFiles, signal, shiftFocus);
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
    void loadExample("en", false);
    return () => active.current?.abort();
  }, []);
  function switchLanguage(next: Locale) {
    if (next === locale) return;
    document.documentElement.lang = next;
    setLocale(next);
    setError("");
    if (demo) void loadExample(next, false);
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
    setDemo(false);
    setPhase("files");
    setReview(null);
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
                        ? "Drop text PDFs here or browse · Up to 5 files"
                        : "텍스트 PDF를 놓거나 클릭하여 추가 · 최대 5개"}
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
            </div>
            {error && (
              <p className="caution" role="alert">
                {error}
              </p>
            )}
            <button className="primary" type="submit" disabled={!!phase}>
              {phase
                ? phaseName(phase, en)
                : en
                  ? "Review changes"
                  : "변경 사항 검토"}{" "}
              {!phase && <ArrowRight />}
            </button>
          </form>
          <Receipt
            locale={locale}
            review={review}
            phase={phase}
            open={setPanel}
          />
        </div>
      </main>
      {panel && (
        <Overlay title={titles[panel]} close={() => setPanel(null)}>
          {panel === "help" ? (
            <Guide locale={locale} />
          ) : (
            review && <Evidence locale={locale} review={review} panel={panel} />
          )}
        </Overlay>
      )}
    </>
  );
}
