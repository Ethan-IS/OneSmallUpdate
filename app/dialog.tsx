import { useEffect, useRef, useState, type ReactNode } from "react";
import { Check, Copy, Download, X } from "lucide-react";
import { assetURL, type Locale } from "../lib/base";
import { type Deal, proposal } from "../lib/estimate";
import { calendar, kst } from "../lib/deadline";
import { labelFor, makeArchive } from "../lib/documents";
import { responseDraft, type Review, type ReplyEdits } from "../lib/review";

export type Panel =
  | "help"
  | "scope"
  | "deadline"
  | "files"
  | "estimate"
  | "follow"
  | "sampleFollow"
  | "ocr"
  | "record";
export function saveBlob(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

export function Overlay({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    const last = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialog.showModal();
    return () => {
      dialog.close();
      document.body.style.overflow = overflow;
      if (last instanceof HTMLElement) last.focus({ preventScroll: true });
    };
  }, []);
  return (
    <dialog
      className="modal"
      ref={ref}
      aria-labelledby="modal-title"
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(event) => {
        if (event.target === ref.current) close();
      }}
    >
      <div className="dialog-inner">
        <div className="modal-top">
          <h2 id="modal-title">{title}</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="Close / 닫기"
            onClick={close}
          >
            <X />
          </button>
        </div>
        <div className="modal-content">{children}</div>
      </div>
    </dialog>
  );
}

export function Guide({ locale }: { locale: Locale }) {
  const en = locale === "en";
  return (
    <div className="guide">
      <p>
        {en
          ? "Give the original brief and the latest message to a review agent that runs in this browser. Start with the example or paste your own text."
          : "기존 의뢰서와 새 요청을 넣으면 브라우저에서 변경 사항을 검토합니다. 예시를 불러오거나 직접 입력해 보세요."}
      </p>
      <h3>{en ? "Find the change" : "추가 요청 확인"}</h3>
      <p>
        {en
          ? "The scope review pairs potential new requests with lines from the original. Check the quotes before copying. Open Review evidence to compare the rules and model on your own message. Editing the inputs or replacing attachments resets the draft."
          : "새로운 요청으로 보이는 문장을 기존 범위와 대조합니다. 판단 근거에서 규칙과 모델의 결과를 대조한 뒤 회신을 복사하세요. 입력이나 첨부 파일을 바꾸면 초안이 초기화됩니다."}
      </p>
      <h3>{en ? "Estimate and follow up" : "추가 견적과 고객 답변"}</h3>
      <p>
        {en
          ? "Enter your hours and rate to add a proposed price. Paste the client's reply and check which requests can proceed. Applying the review recalculates the estimate and can replace a deadline or form edition. No email is sent."
          : "작업별 시간과 단가를 입력하면 회신에 견적을 넣을 수 있습니다. 고객 답변을 붙여 넣고 진행할 항목을 확인하면 견적과 마감, 양식 요건을 갱신합니다. 메일은 발송하지 않습니다."}
      </p>
      <h3>{en ? "Check both clocks" : "서로 다른 마감 확인"}</h3>
      <p>
        {en
          ? "Include a year, time and zone, such as Dec 18, 2026 at 16:00 UTC. The calendar file uses the earlier time for a confirmation event, with an alert one hour before."
          : "2026년 12월 19일 01:00 KST처럼 연도와 시간대를 적으세요. 마감이 다르면 빠른 시각에 확인 일정을 잡고 한 시간 전에 알림을 설정합니다."}
      </p>
      <h3>{en ? "Pack the right edition" : "올바른 양식 선택"}</h3>
      <p>
        {en
          ? "List required form IDs and versions in your text, for example OPS-14 v2. Use PDFs with a labelled form code or a standalone ID heading. The latest explicit revision for each ID takes priority. Add up to 5 PDFs, each up to 10 MB and 40 pages. For image-only scans, run OCR and check the extracted text before using it. Check the matched codes before downloading."
          : "요청문에 OPS-14 v2 같은 서류 번호와 버전을 적으세요. PDF에 양식 번호가 항목이나 독립된 제목으로 표시되어야 합니다. 같은 번호는 새 요청의 버전을 우선합니다. 스캔본은 OCR로 읽고 추출한 내용을 직접 확인하세요. PDF를 최대 5개까지 추가하고, 일치한 코드를 확인한 뒤 다운로드하세요. 파일당 최대 10MB, 40쪽입니다."}
      </p>
      <h3>{en ? "Try a field test" : "견적 체험"}</h3>
      <p>
        <a
          style={{ color: "var(--blue)", textDecoration: "underline" }}
          href={assetURL("pilot/?lang=" + locale)}
          target="_blank"
          rel="noreferrer"
        >
          {en
            ? "Compare manual and assisted quotes in a new tab"
            : "새 탭에서 직접 계산과 앱 견적 비교하기"}
        </a>
      </p>
      <h3>{en ? "On this device" : "기기 안에서 처리"}</h3>
      <p>
        {en
          ? "Briefs and files stay in this tab. When available, Chrome’s Gemini Nano reviews English requests. Otherwise the app loads MiniLM on demand (about 37 MB for English, 150 MB for multilingual text including runtime). If both are unavailable, the receipt identifies the rules-only review."
          : "문서와 파일은 이 탭에서 처리합니다. 가능한 경우 영문 요청에 Chrome의 Gemini Nano를 사용하며, 다른 환경에서는 MiniLM을 불러옵니다. 첫 다운로드는 실행 파일을 포함해 영어 약 37MB, 다국어 약 150MB입니다. 모델을 불러올 수 없으면 규칙으로 분석한 상태를 표시합니다."}
      </p>
    </div>
  );
}

export function Evidence({
  panel,
  review,
  locale,
  edits,
  onEdit,
  deal,
  open,
}: {
  deal: Deal;
  open: (panel: Panel) => void;
  edits: ReplyEdits;
  onEdit: (edits: ReplyEdits) => void;
  panel: Exclude<Panel, "help">;
  review: Review;
  locale: Locale;
}) {
  const en = locale === "en";
  const [feedback, setFeedback] = useState("");
  const [busy, setBusy] = useState(false);
  const excluded = edits.excluded ?? [];
  const added = edits.added ?? [];
  const initialDraft = responseDraft(review, locale, edits, deal);
  const outdated =
    !!edits.basedOn &&
    edits.basedOn !== initialDraft &&
    edits.text !== undefined &&
    edits.text !== initialDraft;
  const estimate = proposal(review, deal, edits);
  const draft = edits.text ?? initialDraft;
  const manual = draft !== initialDraft;
  const { scope, timing, files } = review;
  const replyField = useRef<HTMLTextAreaElement>(null);
  function choose(quote: string, flagged: boolean) {
    const list = flagged ? excluded : added;
    const next = list.includes(quote)
      ? list.filter((item) => item !== quote)
      : [...list, quote];
    onEdit(flagged ? { added, excluded: next } : { added: next, excluded });
    setFeedback("");
  }
  const origin = (source: "original" | "update" | "reply") =>
    source === "original"
      ? en
        ? "Original brief"
        : "기존 의뢰서"
      : source === "reply"
        ? en
          ? "Client reply"
          : "고객 답변"
        : en
          ? "Client update"
          : "추가 요청";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(draft);
      setFeedback(en ? "Copied" : "복사 완료");
    } catch {
      replyField.current?.select();
      setFeedback(
        en
          ? "Text selected. Use your device’s Copy command."
          : "내용을 선택했습니다. 기기의 복사 기능을 사용하세요.",
      );
    }
  };
  const downloadZip = async () => {
    setBusy(true);
    try {
      saveBlob(await makeArchive(files), "delivery.zip");
      setFeedback(en ? "ZIP prepared" : "ZIP 준비 완료");
    } catch {
      setFeedback(
        en
          ? "Could not package these files. Please retry."
          : "ZIP을 만들지 못했습니다. 다시 시도하세요.",
      );
    } finally {
      setBusy(false);
    }
  };
  if (panel === "scope")
    return (
      <>
        <p className="muted">
          {manual && (scope.length > 0 || review.otherLines.length > 0)
            ? en
              ? "Your edits are kept here. Restore the draft to change which requests it includes."
              : "수정한 회신을 유지하고 있습니다. 항목을 다시 선택하려면 초안을 되돌리세요."
            : en
              ? "Review the source lines and choose what to include in your reply."
              : "근거가 된 원문을 보고 회신에 넣을 내용만 선택하세요."}
        </p>
        {scope.length === 0 && (
          <p>
            {en
              ? "No clear scope change found."
              : "명확한 추가 작업을 찾지 못했습니다."}
          </p>
        )}
        {scope.map((item, i) => (
          <div key={item.quote} className="evidence">
            <div className="scope-choice">
              <b>
                {item.kind === "remove"
                  ? en
                    ? "Removal requested"
                    : "삭제 요청"
                  : item.kind === "verify"
                    ? en
                      ? "Check scope"
                      : "범위 확인"
                    : en
                      ? "Requested change"
                      : "변경 요청"}
              </b>
              <label>
                <input
                  type="checkbox"
                  checked={!excluded.includes(item.quote)}
                  disabled={manual}
                  aria-describedby={"request-" + i}
                  onChange={() => choose(item.quote, true)}
                />
                {en ? "Include in reply" : "회신에 포함"}
              </label>
            </div>
            {item.semantic && (
              <small>
                {en
                  ? (review.engine === "gemini" ? "Gemini Nano" : "MiniLM") +
                    " flagged a possible request from the wording. Confirm the intent with your client."
                  : (review.engine === "gemini" ? "Gemini Nano" : "MiniLM") +
                    "이 문맥에서 제안으로 읽히는 부분을 찾았습니다. 실제 요청인지 고객에게 확인하세요."}
              </small>
            )}
            {item.basis && (
              <>
                <small>{origin("original")}</small>
                <blockquote>{item.basis}</blockquote>
              </>
            )}
            <small>{origin("update")}</small>
            <blockquote id={"request-" + i}>{item.quote}</blockquote>
          </div>
        ))}
        {review.otherLines.length > 0 && (
          <details
            className="other-lines"
            open={!scope.length || added.length > 0}
          >
            <summary>
              {en ? "Other lines to review" : "직접 확인할 다른 문장"} ·{" "}
              {review.otherLines.length}
            </summary>
            <p className="muted">
              {en
                ? "These lines were not flagged. Select any you want to ask about."
                : "자동으로 선택되지 않은 문장입니다. 체크하면 회신에 확인 질문으로 들어갑니다."}
            </p>
            {review.otherLines.map((line) => (
              <label key={line}>
                <input
                  type="checkbox"
                  disabled={manual}
                  checked={added.includes(line)}
                  onChange={() => choose(line, false)}
                />
                <span>{line}</span>
              </label>
            ))}
          </details>
        )}
        {review.truncated && (
          <p className="caution">
            {en
              ? "Comparison is limited to 32 brief lines and 24 request candidates. Up to 48 update lines are available for manual review. Split longer text."
              : "기존 범위 32문장과 요청 후보 24문장까지 비교합니다. 원문은 최대 48개까지 선택할 수 있습니다. 긴 메시지는 나눠서 검토하세요."}
          </p>
        )}
        {estimate.rows.some((row) => row.eligible) && (
          <div className="reply-top">
            <button onClick={() => open("estimate")}>
              {deal.pricing
                ? en
                  ? "Edit estimate"
                  : "견적 수정"
                : en
                  ? "Add estimate"
                  : "견적 추가"}
            </button>
            <button onClick={() => open("follow")}>
              {en ? "Review client reply" : "고객 답변 검토"}
            </button>
          </div>
        )}
        {outdated && (
          <p className="caution" role="alert">
            {en
              ? "The review changed. Your edits are preserved. Restore the updated draft or confirm your own text before copying."
              : "검토 내용이 바뀌어 수정한 회신을 보관했습니다. 최신 초안을 불러오거나 직접 수정한 내용을 확인한 뒤 복사하세요."}
          </p>
        )}
        <label className="draft-label" htmlFor="reply">
          {en ? "Reply draft" : "회신 초안"}
        </label>
        <textarea
          id="reply"
          ref={replyField}
          value={draft}
          onChange={(e) => {
            onEdit({
              excluded,
              added,
              text: e.target.value,
              basedOn: edits.basedOn ?? initialDraft,
            });
            setFeedback("");
          }}
          rows={8}
        />
        {outdated && (
          <button
            className="reset-draft"
            onClick={() => onEdit({ ...edits, basedOn: initialDraft })}
          >
            {en ? "Keep my text" : "내가 작성한 문구 유지"}
          </button>
        )}
        {manual && (
          <button
            className="reset-draft"
            type="button"
            onClick={() => {
              onEdit({ excluded, added });
              setFeedback("");
            }}
          >
            {outdated
              ? en
                ? "Load updated draft"
                : "최신 초안 불러오기"
              : en
                ? "Restore original draft"
                : "원래 초안으로 되돌리기"}
          </button>
        )}
        <button
          className="primary"
          disabled={!draft.trim() || outdated}
          onClick={copy}
        >
          {feedback === (en ? "Copied" : "복사 완료") ? <Check /> : <Copy />}
          {en ? "Copy reply" : "회신 복사"}
        </button>
        <p className="feedback" role="status">
          {feedback}
        </p>
      </>
    );
  if (panel === "deadline")
    return (
      <>
        {timing.dates.map((d, i) => (
          <div className="evidence" key={i}>
            <b>{origin(d.source)}</b>
            <blockquote>{d.quote}</blockquote>
            <span className="code">
              {d.time === null
                ? en
                  ? "Check date and time zone"
                  : "날짜와 시간대 확인 필요"
                : kst(d.time, locale)}
            </span>
          </div>
        ))}
        {timing.earliest === null ? (
          <p className="caution">
            {en
              ? "Provide a deadline with a year, time and zone in the inputs. Try “Due Dec 18, 2026 at 16:00 UTC.”"
              : "입력에 연도와 시간대까지 적어 주세요. 예) 2026년 12월 19일 01:00 KST 마감"}
          </p>
        ) : (
          <>
            <p>
              {timing.difference
                ? en
                  ? "The times conflict. The reminder uses the earlier time so you can confirm with your client."
                  : "마감이 서로 다릅니다. 고객에게 확인할 수 있도록 빠른 시각에 일정을 만듭니다."
                : en
                  ? "The reminder uses the verified time shown above."
                  : "확인된 시각에 일정을 만듭니다."}
            </p>
            <p className="muted">
              {en
                ? "Includes an alert one hour before the event."
                : "일정 1시간 전 알림이 포함됩니다."}
            </p>
            <button
              className="primary"
              onClick={() =>
                saveBlob(
                  new Blob([calendar(timing, locale)], {
                    type: "text/calendar;charset=utf-8",
                  }),
                  "confirm-deadline.ics",
                )
              }
            >
              <Download />
              {en ? "Download calendar (.ics)" : "일정 다운로드 (.ics)"}
            </button>
          </>
        )}
      </>
    );
  const status = {
    match: en ? "Included" : "포함",
    outdated: en ? "Different edition" : "다른 버전",
    invalid: en ? "Unreadable" : "확인 불가",
    unverified: en ? "Unverified" : "확인 필요",
    ambiguous: en ? "Multiple matches" : "후보 중복",
  };
  return (
    <>
      {!files.requirements.length && (
        <p className="caution">
          {en
            ? "List the required form codes in the brief or update, e.g. OPS-14 v2."
            : "의뢰서나 추가 요청에 필요한 양식 번호를 적으세요. 예) OPS-14 v2"}
        </p>
      )}
      {files.requirements.map((r) => (
        <div className="evidence" key={r.code}>
          <b>{labelFor(r)}</b> · {origin(r.source)}
          <blockquote>{r.evidence}</blockquote>
        </div>
      ))}
      {files.missing.length > 0 && (
        <p className="caution">
          {en ? "Add the missing files" : "필수 파일을 추가하세요"} ·{" "}
          {files.missing.join(", ")}
        </p>
      )}
      {files.ambiguous.length > 0 && (
        <p className="caution">
          {en
            ? "Resolve competing copies or requirements"
            : "중복된 파일이나 양식을 확인하세요"}{" "}
          · {files.ambiguous.join(", ")}
        </p>
      )}
      {files.items.map((item) => (
        <div key={item.file.id} className="file-check">
          <div>
            <b>{item.file.file.name}</b>
            <span className={item.status === "match" ? "verified" : "caution"}>
              {status[item.status]}
            </span>
          </div>
          {item.evidence && <blockquote>{item.evidence}</blockquote>}
          {item.outputName && <span className="code">→ {item.outputName}</span>}
        </div>
      ))}
      <p className="muted">
        {en
          ? "Only PDFs with a unique matching form code and edition go in the ZIP. Check signatures and field contents separately."
          : "번호와 버전이 하나로 확인된 PDF만 담습니다. 서명과 기재 내용은 직접 확인해 주세요."}
      </p>
      <button
        className="primary"
        disabled={!files.ready || busy}
        onClick={downloadZip}
      >
        <Download />
        {en ? "Download ZIP" : "ZIP 다운로드"}
      </button>
      <p className="feedback" role="status">
        {feedback}
      </p>
    </>
  );
}
