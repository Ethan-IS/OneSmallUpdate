import { useState } from "react";
import { ArrowUpRight, Download } from "lucide-react";
import type { Locale } from "../lib/base";
import { duration, money, type Deal } from "../lib/estimate";
import type { Review, ReplyEdits } from "../lib/review";
import { comparison, decisionRecord } from "../lib/record";
import { kst } from "../lib/deadline";
import { saveBlob, type Panel } from "./dialog";

export function ReviewRecord({
  original,
  review,
  locale,
  deal,
  edits,
  open,
}: {
  original: Review;
  review: Review;
  locale: Locale;
  deal: Deal;
  edits: ReplyEdits;
  open: (panel: Panel) => void;
}) {
  const [state, setState] = useState<"idle" | "pending" | "done" | "error">(
    "idle",
  );
  const en = locale === "en";
  const { proposed, current, added, omitted, hoursOnHold } = comparison(
    original,
    review,
    edits,
    deal,
  );
  const model =
    review.engine === "gemini"
      ? "Gemini Nano"
      : review.engine === "multi"
        ? "Multilingual MiniLM"
        : "MiniLM";
  const files = review.files;
  const matched = files.items.filter((i) => i.status === "match");
  const timestamp = review.timing.earliest;
  const priced = (value: number | null) =>
    value === null ? "—" : money(value, current.currency);
  async function download() {
    setState("pending");
    try {
      const record = await decisionRecord(original, review, edits, deal);
      saveBlob(
        new Blob([JSON.stringify(record, null, 2)], {
          type: "application/json",
        }),
        "review-record.json",
      );
      setState("done");
    } catch {
      setState("error");
    }
  }
  return (
    <div className="proof">
      <h3>{en ? "What did the model catch?" : "모델이 찾은 요청"}</h3>
      {review.engine === "rules" ? (
        <p>
          {en
            ? "This review used rules only. There is no model result to compare."
            : "이번 검토에는 규칙만 사용해 비교할 모델 결과가 없습니다."}
        </p>
      ) : (
        <>
          <div className="proof-counts">
            <div>
              <span>{en ? "Rules only" : "규칙만 사용"}</span>
              <b>{review.rulesScope.length}</b>
            </div>
            <div>
              <span>
                {en ? "With " : ""}
                {model}
              </span>
              <b>{review.scope.length}</b>
            </div>
          </div>
          {added.length > 0 && (
            <>
              <small>
                {en
                  ? "Only flagged with the model"
                  : "모델을 켰을 때만 찾은 문장"}
              </small>
              {added.map((i) => (
                <blockquote key={i.quote}>{i.quote}</blockquote>
              ))}
            </>
          )}
          {omitted.length > 0 && (
            <>
              <small>
                {en ? "Flagged by rules only" : "규칙으로만 찾은 문장"}
              </small>
              {omitted.map((i) => (
                <blockquote key={i.quote}>{i.quote}</blockquote>
              ))}
            </>
          )}
          <p className="muted">
            {added.length || omitted.length
              ? en
                ? "Both passes used the same input. Check these differences before quoting."
                : "같은 입력을 두 방식으로 검토했습니다. 견적을 내기 전 차이가 난 문장을 확인하세요."
              : en
                ? "Both passes flagged the same lines. Review the original message for anything missed."
                : "두 방식이 같은 문장을 골랐습니다. 놓친 내용이 없는지 원문을 확인하세요."}
          </p>
        </>
      )}
      <div className="proof-nav">
        <button onClick={() => open("scope")}>
          {en ? "Inspect source lines" : "원문 대조"}
          <ArrowUpRight />
        </button>
      </div>
      {deal.pricing && (
        <section>
          <h3>
            {deal.pricing.sample
              ? en
                ? "Sample estimate"
                : "예시 견적"
              : en
                ? "Estimated extras"
                : "추가 견적"}
          </h3>
          <p className="proof-value">
            {deal.reply ? priced(proposed.total) + " → " : ""}
            {priced(current.total)}
          </p>
          {hoursOnHold !== null && (
            <p>
              {en
                ? duration(hoursOnHold, locale) + " of work placed on hold."
                : "보류된 작업은 " + duration(hoursOnHold, locale) + "입니다."}
            </p>
          )}
          {deal.reply &&
            current.rows.map((row) => (
              <div key={row.item.quote} className="proof-row">
                <span>{row.item.title}</span>
                <strong>
                  {row.decision === "keep"
                    ? en
                      ? "Proceed"
                      : "진행"
                    : row.decision === "defer"
                      ? en
                        ? "On hold"
                        : "보류"
                      : en
                        ? "Ask first"
                        : "확인 필요"}
                </strong>
              </div>
            ))}
          <small>
            {en
              ? "Fees still require client approval."
              : "비용은 고객의 별도 승인이 필요합니다."}
          </small>
        </section>
      )}
      <section>
        <h3>{en ? "Calendar check" : "일정 확인"}</h3>
        <p className="proof-value">
          {timestamp === null
            ? en
              ? "Reminder blocked"
              : "일정 보류"
            : kst(timestamp, locale)}
        </p>
        {original.timing !== review.timing && (
          <small>
            {en
              ? "Updated from the client’s reply"
              : "고객 답변을 반영한 마감입니다."}
          </small>
        )}
        <button onClick={() => open("deadline")}>
          {en ? "Compare dates" : "마감 원문 확인"}
          <ArrowUpRight />
        </button>
      </section>
      <section>
        <h3>{en ? "Delivery check" : "제출 검증"}</h3>
        {files.ready ? (
          matched.map((item) => (
            <p className="proof-value" key={item.file.id}>
              {item.file.file.name} → {item.outputName}
            </p>
          ))
        ) : (
          <p className="caution">
            {en ? "Delivery ZIP blocked" : "제출 ZIP 보류"}
          </p>
        )}
        <button onClick={() => open("files")}>
          {en ? "Inspect files" : "파일 대조"}
          <ArrowUpRight />
        </button>
      </section>
      <p className="muted">
        {en
          ? "Private record with source quotes, decisions and SHA-256 hashes of eligible PDFs. Keep it separate from the delivery ZIP."
          : "근거 문장, 검토 결과와 제출 PDF의 SHA-256 해시를 저장합니다. 개인용 기록이므로 제출 ZIP과 따로 보관하세요."}
      </p>
      <button
        className="primary"
        disabled={state === "pending"}
        onClick={download}
      >
        <Download />
        {en ? "Save review record" : "검토 기록 저장"}
      </button>
      <p className="feedback" role="status">
        {state === "done"
          ? "review-record.json"
          : state === "error"
            ? en
              ? "Could not save. Please retry."
              : "저장 실패. 다시 시도해 주세요."
            : ""}
      </p>
    </div>
  );
}
