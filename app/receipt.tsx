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
import { checkCount, type Phase, type Review } from "../lib/review";
import type { Panel } from "./dialog";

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
};
export function Receipt({ locale, review, phase, open }: Props) {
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
                <p>{scopeText}</p>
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
          </div>
        ) : (
          <div className="standby" role="status">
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
          </div>
        )}
        <div className="receipt-foot">
          <div className="barcode" aria-hidden="true" />
          <span>One Small Update</span>
        </div>
      </article>
      {review && !phase && (
        <p className="engine">
          {en ? "On device" : "기기 내 분석"} · {aiName}
        </p>
      )}
    </section>
  );
}
