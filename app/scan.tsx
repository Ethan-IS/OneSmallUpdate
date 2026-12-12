import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { type Attachment, type Locale } from "../lib/base";
import { documentIdentity, labelFor } from "../lib/documents";
import { recognizeScan } from "../lib/scan";

export function ScanPanel({
  doc,
  locale,
  onConfirm,
}: {
  doc: Attachment;
  locale: Locale;
  onConfirm: (entry: Attachment) => void;
}) {
  const en = locale === "en";
  const [page, setPage] = useState(0);
  const [text, setText] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<
    { before: string; after: string }[]
  >([]);
  const [checked, setChecked] = useState(false);
  const [failed, setFailed] = useState(false);
  const [url, setUrl] = useState("");
  const [blocked, setBlocked] = useState(false);
  useEffect(() => {
    const source = URL.createObjectURL(doc.file);
    setUrl(source);
    const controller = new AbortController();
    recognizeScan(doc, controller.signal, setPage)
      .then(({ text: value, suggestions }) => {
        if (!controller.signal.aborted) {
          setBlocked(!!documentIdentity(value).retired);
          setSuggestions(suggestions);
          setText(value);
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true);
      });
    return () => {
      controller.abort();
      URL.revokeObjectURL(source);
    };
  }, [doc]);
  const result = documentIdentity(text ?? "");
  const labels = [...new Set(result.refs.map(labelFor))];
  const valid = labels.length === 1 && !result.retired && !blocked;
  return (
    <>
      <p>
        <b>{doc.file.name}</b> ·{" "}
        <a
          className="scan-link"
          href={url}
          target="_blank"
          rel="noopener noreferrer"
        >
          {en ? "View original" : "원본 보기"}
        </a>
      </p>
      {failed ? (
        <p role="alert" className="caution">
          {en
            ? "No readable scan. Try a clearer, searchable copy."
            : "인식하지 못했습니다. 더 선명한 파일이나 텍스트 PDF를 넣어 주세요."}
        </p>
      ) : text === null ? (
        <p role="status">
          {page
            ? (en ? "Reading page " : "인식 중 ") + page + " / " + doc.pages
            : en
              ? "Loading OCR on device…"
              : "기기에서 OCR 준비 중…"}
        </p>
      ) : (
        <>
          <p className="muted">
            {en
              ? "Compare the code, revision and status with the original. Correct OCR errors here. The original PDF stays intact."
              : "원본과 대조해 양식 번호, 버전, 폐기 표시를 확인하고 인식 오류를 고치세요. 원본 PDF는 그대로 유지됩니다."}
          </p>
          {suggestions.length > 0 && (
            <p className="caution">
              {en
                ? "English OCR suggests a correction. Check it against the original."
                : "영문 OCR로 다시 읽은 후보입니다. 원본과 대조하세요."}
              {suggestions.map(({ before, after }, i) => (
                <strong key={i} className="block">
                  {before} → {after}
                </strong>
              ))}
            </p>
          )}
          <label className="draft-label" htmlFor="ocr-text">
            {en ? "Extracted text" : "인식된 텍스트"}
          </label>
          <textarea
            id="ocr-text"
            maxLength={180000}
            rows={8}
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setChecked(false);
            }}
          />
          {valid ? (
            <label className="apply-evidence">
              <input
                type="checkbox"
                checked={checked}
                onChange={(e) => setChecked(e.target.checked)}
              />
              {en
                ? "I checked the original form and edition"
                : "원본과 양식 번호 및 버전을 대조했습니다"}{" "}
              · {labels[0]}
            </label>
          ) : (
            <p className="caution">
              {blocked || result.retired
                ? en
                  ? "Retired copy detected. Replace it."
                  : "폐기 문서가 감지됐습니다. 교체해 주세요."
                : en
                  ? "Check the letters, number and edition against the form header."
                  : "원본 머리말과 대조해 양식 코드의 영문, 숫자와 버전을 확인하세요."}
            </p>
          )}
          <button
            disabled={!checked || !valid}
            className="primary"
            onClick={() =>
              onConfirm({ ...doc, issue: undefined, text, ocr: true })
            }
          >
            <Check />
            {en ? "Use verified text" : "확인한 텍스트 사용"}
          </button>
        </>
      )}
    </>
  );
}
