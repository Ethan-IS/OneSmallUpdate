import { useState, useEffect, useRef } from "react";
import { Check, ArrowRight, Download, RotateCcw } from "lucide-react";
import type { Locale, Project } from "../lib/base";
import { kst } from "../lib/deadline";
import { mentionsForm, labelFor } from "../lib/documents";
import {
  applyReply,
  mergeReply,
  replyHistory,
  suggestReply,
  reviewResponse,
  unlinkedLines,
  replyTiming,
} from "../lib/followup";
import {
  lineItems,
  emptyPricing,
  money,
  duration,
  parseHours,
  parseRate,
  estimateText,
  proposal,
  quoteExample,
  type Deal,
  type Decision,
  type Pricing,
  type FollowUp,
  type Proposal,
} from "../lib/estimate";
import type { Review, ReplyEdits } from "../lib/review";
import { saveBlob } from "./dialog";

type Props = {
  locale: Locale;
  original: Review;
  deal: Deal;
  edits: ReplyEdits;
  save: (value: Deal, showReply?: boolean) => void;
};
const stateText = (en: boolean) => ({
  keep: en ? "Proceed" : "진행",
  defer: en ? "On hold" : "보류",
  pending: en ? "Ask first" : "확인 필요",
});

function Total({
  p,
  locale,
  previous,
}: {
  p: Proposal;
  locale: Locale;
  previous?: Proposal;
}) {
  const en = locale === "en";
  const unresolved =
    !p.included.length &&
    p.rows.some((row) => row.eligible && row.decision === "pending");
  return (
    <div className="sum" aria-live="polite">
      <div>
        <strong>{en ? "Estimated extras" : "추가 견적"}</strong>
        <small>
          {p.ready
            ? duration(p.hours!, locale) +
              " × " +
              money(p.rate!, p.currency) +
              (en ? "/h" : "/시간")
            : p.included.length
              ? en
                ? "Enter a valid rate and hours"
                : "단가와 시간을 모두 입력하세요"
              : unresolved
                ? en
                  ? "Confirm scope before pricing"
                  : "작업 범위 확인 전 견적 보류"
                : en
                  ? "No work selected"
                  : "견적에 포함된 작업 없음"}
        </small>
      </div>
      <div className="sum-amount">
        {!unresolved &&
          previous?.ready &&
          previous.currency === p.currency &&
          previous.total !== p.total && (
            <s>{money(previous.total!, p.currency)}</s>
          )}
        <strong>
          {p.ready
            ? money(p.total!, p.currency)
            : !unresolved && !p.included.length && previous?.ready
              ? money(0, p.currency)
              : "—"}
        </strong>
      </div>
    </div>
  );
}

export function EstimateDownload({
  p,
  locale,
  sample,
  prominent = false,
}: {
  p: Proposal;
  locale: Locale;
  sample: boolean;
  prominent?: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const en = locale === "en";
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  async function download() {
    setFailed(false);
    setBusy(true);
    try {
      const { estimatePDF } = await import("../lib/estimatePdf");
      const pdf = await estimatePDF(p, locale, sample);
      if (active.current)
        saveBlob(pdf, sample ? "sample-estimate.pdf" : "estimate.pdf");
    } catch {
      if (active.current) setFailed(true);
    } finally {
      if (active.current) setBusy(false);
    }
  }
  return (
    <>
      <button
        type="button"
        className={prominent ? "primary" : undefined}
        onClick={download}
        disabled={!p.ready || busy}
      >
        <Download />
        {busy
          ? en
            ? "Preparing PDF…"
            : "PDF 만드는 중…"
          : prominent
            ? en
              ? "Download revised PDF"
              : "수정 견적서 PDF 받기"
            : en
              ? "Download PDF"
              : "PDF 받기"}
      </button>
      {failed && (
        <p className="caution" role="alert">
          {en
            ? "PDF unavailable. Check unsupported characters or download the text version in Edit estimate."
            : "PDF를 생성할 수 없습니다. 지원하지 않는 문자가 있는지 확인하거나 견적 편집에서 텍스트로 받으세요."}
        </p>
      )}
    </>
  );
}

export function EstimatePanel({ locale, original, edits, deal, save }: Props) {
  const en = locale === "en";
  const [pricing, set] = useState<Pricing>(
    () => deal.pricing ?? emptyPricing(locale),
  );
  const p = proposal(original, { ...deal, pricing }, edits);
  const old = proposal(original, deal, edits);
  const invalidRate =
    !!pricing.rate && !parseRate(pricing.rate, pricing.currency);
  const amend = (change: Partial<Pricing>) => set({ ...pricing, ...change });
  return (
    <>
      <p className="muted">
        {pricing.sample
          ? en
            ? "Example hours and rate. Check each line before using the estimate."
            : "예시 단가와 시간입니다. 견적에 넣기 전에 각 항목을 확인하세요."
          : en
            ? "Enter your hourly rate and extra hours. Only checked reply items appear here."
            : "시간당 단가와 추가로 드는 시간을 입력하세요. 회신에 선택한 항목만 표시합니다."}
      </p>
      <div className="rate-fields">
        <label>
          {en ? "Currency" : "통화"}
          <select
            value={pricing.currency}
            onChange={(e) =>
              amend({
                currency: e.target.value as Pricing["currency"],
                rate: "",
              })
            }
          >
            <option value="USD">USD ($)</option>
            <option value="KRW">KRW (₩)</option>
          </select>
        </label>
        <label>
          {en ? "Hourly rate" : "시간당 단가"}
          <input
            inputMode="decimal"
            placeholder={pricing.currency === "USD" ? "50" : "50000"}
            maxLength={15}
            aria-invalid={invalidRate}
            value={pricing.rate}
            onChange={(e) => amend({ rate: e.target.value })}
          />
        </label>
      </div>
      {invalidRate && (
        <p className="caution">
          {pricing.currency === "KRW"
            ? en
              ? "Enter whole won from 1 to 999,999,999."
              : "1원부터 999,999,999원까지 정수로 입력하세요."
            : en
              ? "Enter $0.01–$999,999 with up to two decimal places."
              : "0.01~999,999달러를 소수 둘째 자리까지 입력하세요."}
        </p>
      )}
      {p.rows.map(({ item, decision, active, eligible, cost }) => {
        const raw = pricing.hours.get(item.quote) ?? "";
        const enabled = eligible && (!deal.reply || decision === "keep");
        const invalid = enabled && !!raw && (!parseHours(raw) || cost === 0);
        return (
          <div className="cost-row" key={item.quote}>
            <div>
              <b>{item.title}</b>
              <small>
                {!eligible
                  ? en
                    ? "Removal · excluded"
                    : "삭제 항목 · 견적 제외"
                  : deal.reply
                    ? stateText(en)[decision]
                    : item.kind === "verify"
                      ? en
                        ? "Optional · enter hours to propose"
                        : "선택 사항 · 시간을 입력하면 견적에 포함"
                      : en
                        ? "Additional work"
                        : "추가 작업"}
              </small>
            </div>
            {enabled && (
              <label>
                <span className="sr-only">{item.title} · </span>
                <input
                  aria-label={(en ? "Hours for " : "작업 시간 ") + item.title}
                  inputMode="decimal"
                  maxLength={7}
                  aria-invalid={invalid}
                  placeholder="0"
                  value={raw}
                  onChange={(e) =>
                    amend({
                      hours: new Map(pricing.hours).set(
                        item.quote,
                        e.target.value,
                      ),
                    })
                  }
                />
                {en ? "h" : "시간"}
              </label>
            )}
            <strong>
              {active && cost !== null && cost > 0
                ? money(cost, pricing.currency)
                : "—"}
            </strong>
            {invalid && (
              <small className="caution">
                {en
                  ? "Use 0.01–9,999 hours and a nonzero line total."
                  : "0.01~9,999시간 이내로 입력하고 금액이 0이 아닌지 확인하세요."}
              </small>
            )}
          </div>
        );
      })}
      <Total p={p} previous={old} locale={locale} />
      <p className="muted">
        {deal.reply
          ? en
            ? "Only work marked Proceed is included. The client still needs to approve the price."
            : "진행 항목만 합산합니다. 금액은 고객의 별도 승인이 필요합니다."
          : en
            ? "An estimate for approval. Nothing is billed or sent."
            : "승인을 요청할 견적입니다. 자동 청구하거나 발송하지 않습니다."}
      </p>
      <button
        className="primary"
        disabled={!p.ready}
        onClick={() => save({ ...deal, pricing }, true)}
      >
        {en ? "Use in reply" : "회신에 반영"} <ArrowRight />
      </button>
      <div className="minor-actions">
        <EstimateDownload p={p} locale={locale} sample={!!pricing.sample} />
        <button
          disabled={!p.ready}
          onClick={() => {
            const body =
              (pricing.sample ? (en ? "SAMPLE\n" : "예시\n") : "") +
              estimateText(p, locale);
            saveBlob(
              new Blob(["\ufeff", body], { type: "text/plain;charset=utf-8" }),
              "estimate.txt",
            );
          }}
        >
          <Download />
          {en ? "Text (.txt)" : "텍스트 받기"}
        </button>
        {deal.pricing && (
          <button onClick={() => save({ ...deal, pricing: undefined })}>
            <RotateCcw />
            {en ? "Remove estimate" : "견적 지우기"}
          </button>
        )}
      </div>
    </>
  );
}

export function FollowUpPanel({
  locale,
  original,
  deal,
  edits,
  save,
  project,
  sample,
  startSample,
  fixedExample,
}: Props & {
  project: Project;
  sample: boolean;
  startSample: boolean;
  fixedExample?: string;
}) {
  const en = locale === "en";
  const [text, setText] = useState(
    startSample ? (fixedExample ?? quoteExample[locale].reply) : "",
  );
  const [next, preview] = useState<FollowUp | undefined>(() =>
    startSample ? suggestReply(lineItems(original, edits), text) : undefined,
  );
  const previousMessages = replyHistory(deal.reply);
  const previous = proposal(original, deal, edits);
  const revised = proposal(original, { ...deal, reply: next }, edits);
  const timing = next && replyTiming(next.text);
  const result = next && applyReply(original, project, next);
  const [busy, setBusy] = useState(false);
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);
  const unmatched = next ? unlinkedLines(next) : [];
  async function analyze(message: string) {
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setText(message);
    setBusy(true);
    preview(undefined);
    try {
      const proposed = await reviewResponse(
        lineItems(original, edits),
        message,
        original.engine,
        controller.signal,
      );
      if (!controller.signal.aborted) preview(mergeReply(deal.reply, proposed));
    } catch (err) {
      if (!controller.signal.aborted) throw err;
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }
  return (
    <>
      {deal.reply && (
        <div className="history">
          <details>
            <summary>
              {en ? "Previous replies" : "이전 답변"} ·{" "}
              {previousMessages.length}
            </summary>
            <button
              type="button"
              onClick={() => {
                active.current?.abort();
                setBusy(false);
                setText(deal.reply!.text);
                preview(deal.reply);
              }}
            >
              {en ? "Edit last review" : "마지막 검토 수정"}
            </button>
            {previousMessages.map((message, index) => (
              <p key={index}>
                {index + 1}. {message.text}
              </p>
            ))}
          </details>
          <button
            onClick={() => save({ ...deal, reply: deal.reply?.previous })}
          >
            <RotateCcw />
            {en ? "Undo reply review" : "답변 반영 취소"}
          </button>
        </div>
      )}
      <div className="reply-top">
        <label className="draft-label" htmlFor="follow">
          {en ? "Client’s latest message" : "고객의 최신 답변"}
        </label>
        {sample && !startSample && (
          <button onClick={() => analyze(quoteExample[locale].reply)}>
            {en ? "Try sample reply" : "예시 답변 넣기"}
          </button>
        )}
      </div>
      <textarea
        id="follow"
        readOnly={!!fixedExample}
        value={text}
        rows={3}
        maxLength={4000}
        placeholder={
          en
            ? "Paste the client's reply to your proposed changes…"
            : "고객이 보낸 답변을 붙여 넣으세요."
        }
        onChange={(e) => {
          active.current?.abort();
          setBusy(false);
          setText(e.target.value);
          preview(undefined);
        }}
      />
      {!next && (
        <button
          disabled={!text.trim() || busy}
          className="primary"
          onClick={() => analyze(text)}
        >
          {busy
            ? en
              ? "Matching requests…"
              : "요청 대조 중…"
            : en
              ? "Review reply"
              : "답변 분석"}
          <ArrowRight />
        </button>
      )}
      {next && result && timing && (
        <>
          <p className="muted">
            {en
              ? "Check each choice. Only “Proceed” affects the price."
              : "각 항목을 확인하세요. ‘진행’만 견적에 포함됩니다."}
          </p>
          {revised.rows.map(({ item, decision }) => {
            const match = next.decisions.get(item.quote);
            return (
              <div className="decision-row" key={item.quote}>
                <div>
                  <b>{item.title}</b>
                  {match?.carried && (
                    <small className="prior">
                      {en ? "From earlier reply" : "이전 답변 유지"}
                    </small>
                  )}
                  {match?.semantic && (
                    <small className="code">
                      {en
                        ? "Possible match · MiniLM"
                        : "관련 요청 후보 · MiniLM"}
                    </small>
                  )}
                  <small>
                    {match?.evidence ||
                      (match?.carried
                        ? en
                          ? "Your earlier selection"
                          : "이전 검토에서 직접 선택"
                        : null) ||
                      (en
                        ? "No clear match. Choose manually."
                        : "명확한 근거가 없습니다. 직접 선택하세요.")}
                  </small>
                </div>
                <select
                  aria-label={(en ? "Decision for " : "결정 ") + item.title}
                  value={decision}
                  onChange={(e) => {
                    const decisions = new Map(next.decisions);
                    decisions.set(item.quote, {
                      semantic: match?.semantic,
                      evidence: match?.evidence ?? "",
                      decision: e.target.value as Decision,
                    });
                    preview({ ...next, decisions });
                  }}
                >
                  {(["keep", "defer", "pending"] as const).map((key) => (
                    <option key={key} value={key}>
                      {stateText(en)[key]}
                    </option>
                  ))}
                </select>
              </div>
            );
          })}
          {unmatched.length > 0 && (
            <details className="other-lines" open>
              <summary>
                {en ? "Unmatched lines" : "연결되지 않은 답변"} ·{" "}
                {unmatched.length}
              </summary>
              <p className="muted">
                {en
                  ? "Check these separately before confirming. New requests are not priced automatically."
                  : "새 요청이 추가됐는지 확인하세요. 이 문장들은 비용에 포함되지 않습니다."}
              </p>
              {unmatched.map((line, i) => (
                <blockquote key={i}>{line}</blockquote>
              ))}
            </details>
          )}
          {timing.dates.length > 0 && (
            <label className="apply-evidence">
              <input
                type="checkbox"
                checked={next.useDeadline}
                onChange={(e) =>
                  preview({ ...next, useDeadline: e.target.checked })
                }
              />
              <span>
                {en ? "Replace earlier deadlines" : "기존 마감 대신 답변 적용"}{" "}
                ·{" "}
                {timing.earliest === null
                  ? en
                    ? "Pause calendar until clarified"
                    : "확인 전 일정 보류"
                  : kst(timing.earliest, locale)}
                <small>{timing.dates.map((d) => d.quote).join(" ")}</small>
              </span>
            </label>
          )}
          {mentionsForm(next.text) && (
            <label className="apply-evidence">
              <input
                type="checkbox"
                checked={next.useForms}
                onChange={(e) =>
                  preview({ ...next, useForms: e.target.checked })
                }
              />
              <span>
                {en ? "Recheck PDF requirements" : "양식 요건 다시 확인"} ·{" "}
                {result.files.requirements.map(labelFor).join(", ")}
                <small>
                  {result.files.ready
                    ? en
                      ? "Matching files ready"
                      : "제출 파일 확인됨"
                    : en
                      ? "ZIP blocked. Check the file list."
                      : "ZIP 보류 · 제출 파일을 확인하세요."}
                </small>
              </span>
            </label>
          )}
          <div className="follow-footer">
            {deal.pricing && (
              <Total p={revised} previous={previous} locale={locale} />
            )}
            <button
              className="primary"
              onClick={() => save({ ...deal, reply: next })}
            >
              <Check />
              {en ? "Apply decisions" : "검토 결과 반영"}
            </button>
            <small>
              {en
                ? "You still need the client’s approval for the price."
                : "추가 금액은 별도로 고객의 승인을 받아야 합니다."}
            </small>
          </div>
        </>
      )}
    </>
  );
}
