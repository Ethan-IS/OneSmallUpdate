import {
  ArrowDown,
  ArrowUpRight,
  Asterisk,
  Box,
  CalendarDays,
  File,
  LoaderCircle,
} from "lucide-react";
import type { Locale } from "../lib/base";
import { kst, timeGap } from "../lib/deadline";
import {
  checkCount,
  type ReplyEdits,
  type Phase,
  type Review,
} from "../lib/review";
import { comparison } from "../lib/record";
import type { Panel } from "./dialog";
import { money, duration, type Deal, type Proposal } from "../lib/estimate";

export function phaseName(phase: Phase, en: boolean) {
  return {
    files: en ? "Reading PDFs…" : "PDF 읽는 중…",
    gemini: en ? "Reviewing the request…" : "요청 검토 중…",
    mini: en ? "Running MiniLM locally…" : "기기에서 MiniLM 실행 중…",
    multi: en ? "Loading multilingual AI…" : "다국어 AI 불러오는 중…",
    checking: en ? "Checking the evidence…" : "근거 확인 중…",
  }[phase];
}
type Props = {
  locale: Locale;
  review: Review | null;
  phase: Phase | null;
  open: (panel: Panel) => void;
  deal: Deal;
  edits: ReplyEdits;
  estimate: Proposal | null;
  quick: () => void;
};
export function Receipt({
  locale,
  review,
  phase,
  open,
  deal,
  estimate,
  edits,
  quick,
}: Props) {
  const en = locale === "en";
  const count = review ? checkCount(review) : 0;
  const { timing, scope, files } = review || {};
  const picked =
    files?.items.filter((item) => item.status === "match").length ?? 0;
  const excluded =
    files?.items.filter((item) => item.status !== "match").length ?? 0;
  const fileText = !files?.requirements.length
    ? en
      ? "Form codes needed"
      : "양식 코드 필요"
    : files.missing.length
      ? (en ? "Missing " : "누락 ") + files.missing.join(", ")
      : files.ambiguous.length
        ? en
          ? "Check duplicate copies"
          : "중복 양식 확인"
        : !files.ready
          ? en
            ? "Check unreadable files"
            : "읽을 수 없는 파일 확인"
          : (en ? picked + " ready" : "포함 " + picked + "개") +
            (excluded
              ? en
                ? " · " + excluded + " excluded"
                : " · 제외 " + excluded + "개"
              : "");
  const scopeText = !scope?.length
    ? en
      ? "No clear change found"
      : "명확한 변경 없음"
    : scope.length > 1
      ? en
        ? scope.length + " requests to review"
        : "변경 요청 " + scope.length + "건"
      : scope[0].title;
  const confirmed =
    estimate?.rows.filter((r) => r.decision === "keep").length ?? 0;
  const paused =
    estimate?.rows.filter((r) => r.decision === "defer").length ?? 0;
  const pending = (estimate?.rows.length ?? 0) - confirmed - paused;
  const detailed =
    estimate?.ready && estimate.total !== null && estimate.hours !== null;
  const label = detailed
    ? en
      ? "Edit estimate"
      : "견적 수정"
    : en
      ? "Add estimate"
      : "견적 추가";
  const changes =
    review && deal.reply ? comparison(review, review, edits, deal) : null;
  const engine = review?.engine;
  const aiName =
    engine === "gemini"
      ? "Gemini Nano"
      : engine === "mini"
        ? "MiniLM"
        : engine === "multi"
          ? "Multilingual MiniLM"
          : en
            ? "Rules only"
            : "규칙 기반 검토";
  return (
    <section
      className="receipt-board"
      aria-label={en ? "Review results" : "검토 결과"}
      aria-busy={!!phase}
      id="results"
      tabIndex={-1}
    >
      <article className="receipt">
        <div className="receipt-head">
          <Asterisk strokeWidth={2.5} />
          {en ? "Change receipt" : "변경 영수증"}
        </div>
        {review && !phase && timing && files ? (
          <div className="receipt-content">
            <div className="tally">
              <strong>{count}</strong>
              <span>
                {en
                  ? count === 1
                    ? "thing to check"
                    : "things to check"
                  : "가지 확인 사항"}
              </span>
            </div>
            <section className="receipt-line">
              <Box />
              <div>
                <h3>{en ? "Scope" : "작업 범위"}</h3>
                <p>
                  {deal.reply
                    ? en
                      ? confirmed +
                        " proceed · " +
                        paused +
                        " on hold" +
                        (pending ? " · " + pending + " open" : "")
                      : "진행 " +
                        confirmed +
                        " · 보류 " +
                        paused +
                        (pending ? " · 확인 " + pending : "")
                    : scopeText}
                </p>
                <button onClick={() => open("scope")}>
                  {en ? "View reply" : "회신 확인"}
                  <ArrowUpRight />
                </button>
              </div>
            </section>
            <section className="receipt-line">
              <CalendarDays />
              <div>
                <h3>
                  {en ? "Deadline" : "마감"}
                  {timing.difference > 0 && (
                    <span className="flag">
                      {timeGap(timing.difference, locale)}
                      {en ? " apart" : " 차이"}
                    </span>
                  )}
                </h3>
                <p>
                  {timing.earliest !== null
                    ? kst(timing.earliest, locale)
                    : en
                      ? "Confirm date and zone"
                      : "날짜와 시간대 확인 필요"}
                </p>
                <button onClick={() => open("deadline")}>
                  {timing.earliest !== null
                    ? en
                      ? "Get calendar"
                      : "일정 받기"
                    : en
                      ? "Check details"
                      : "근거 확인"}
                  <ArrowUpRight />
                </button>
              </div>
            </section>
            <section className="receipt-line">
              <File />
              <div>
                <h3>{en ? "Files" : "제출 파일"}</h3>
                <p>{fileText}</p>
                <button onClick={() => open("files")}>
                  {files.ready
                    ? en
                      ? "Download ZIP"
                      : "ZIP 다운로드"
                    : en
                      ? "Review files"
                      : "요건 확인"}
                  <ArrowDown />
                </button>
              </div>
            </section>
            <section className="receipt-cost">
              {detailed && (
                <div className="amount-row">
                  <div>
                    <span>
                      {deal.pricing?.sample
                        ? en
                          ? "Sample estimate"
                          : "예시 견적"
                        : en
                          ? "Estimate"
                          : "추가 견적"}{" "}
                      · {duration(estimate.hours!, locale)}
                    </span>
                    <div className="revised-price" aria-live="polite">
                      {changes?.proposed.ready &&
                        changes.proposed.total !== estimate.total && (
                          <s>
                            {money(changes.proposed.total!, estimate.currency)}
                          </s>
                        )}
                      <strong>
                        {money(estimate.total!, estimate.currency)}
                      </strong>
                    </div>
                    {changes?.hoursOnHold && (
                      <small>
                        {duration(changes.hoursOnHold, locale)}
                        {en ? " on hold" : " 보류"}
                      </small>
                    )}
                  </div>
                  <b className="rubber" key={estimate.total}>
                    {deal.reply
                      ? en
                        ? "REVISED"
                        : "견적 수정"
                      : en
                        ? "NOT SO SMALL"
                        : "살짝…이요?"}
                  </b>
                </div>
              )}
              {!detailed && deal.pricing && (
                <small>
                  {estimate?.included.length
                    ? en
                      ? "Check hours and rate"
                      : "단가와 시간 확인 필요"
                    : en
                      ? "No extras selected"
                      : "견적에 포함된 요청 없음"}
                </small>
              )}
              <div className="cost-actions">
                {estimate?.rows.some((r) => r.eligible) && (
                  <button onClick={() => open("estimate")}>
                    {label}
                    <ArrowUpRight />
                  </button>
                )}
                <button onClick={() => open("follow")}>
                  {en ? "Client reply" : "고객 답변"}
                  <ArrowUpRight />
                </button>
              </div>
            </section>
          </div>
        ) : (
          <div className="standby" role="status">
            {phase && detailed && deal.pricing?.sample && (
              <div className="early-price">
                {en
                  ? "Sample estimate · Rules preview"
                  : "예시 견적 · 규칙 기반 미리보기"}
                <b>
                  {duration(estimate.hours!, locale)} ·{" "}
                  {money(estimate.total!, estimate.currency)}
                </b>
                {en
                  ? "Checking for other requests…"
                  : "다른 요청도 확인하고 있어요."}
              </div>
            )}
            {phase ? <LoaderCircle className="spin" /> : <Box />}
            <strong>
              {phase
                ? phaseName(phase, en)
                : en
                  ? "Ready for review"
                  : "검토 준비"}
            </strong>
            <p>
              {phase
                ? en
                  ? "Your documents stay on this device."
                  : "문서는 기기 안에서 처리됩니다."
                : en
                  ? "Review your inputs to get a reply, a deadline reminder and a file check."
                  : "검토를 실행하면 회신, 마감 일정, 파일 검증 결과가 표시됩니다."}
            </p>
            {phase && ["mini", "multi", "gemini"].includes(phase) && (
              <button className="quick" onClick={quick}>
                {en
                  ? "Continue with rules only"
                  : "모델을 기다리지 않고 규칙으로 검토"}
              </button>
            )}
          </div>
        )}
        <div className="receipt-foot">
          <div className="barcode" aria-hidden="true" />
          <span>One Small Update</span>
        </div>
      </article>
      {review && !phase && (
        <div className="engine-line">
          <span className="engine">
            {en ? "On device" : "기기 내 분석"} · {aiName}
          </span>
          <button type="button" onClick={() => open("record")}>
            {en ? "Review evidence" : "판단 근거"} <ArrowUpRight />
          </button>
        </div>
      )}
    </section>
  );
}
