"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  Check,
  Copy,
  ReceiptText,
  Timer,
  FileCheck2,
} from "lucide-react";
import { assetURL, type Locale } from "../../lib/base";
import { type Deal, money, proposal } from "../../lib/estimate";
import { type Review, reviewProject } from "../../lib/review";
import { FollowUpPanel } from "../terms";
import { Overlay } from "../dialog";
import { labels } from "./labels";
import {
  type Receipt,
  type Attempt,
  type Case,
  type Method,
  exercise,
  order,
  parseAmount,
  encodeReceipt,
  success,
} from "../../lib/pilot";

const showMoney = (amount: number, en: boolean) =>
  money(en ? amount * 100 : amount, en ? "USD" : "KRW");
type Keys = "frequency" | "outcome" | "choice" | "friction";

function Pick<T extends string>({
  title,
  options,
  value,
  choose,
  wide = false,
}: {
  title: string;
  options: Record<T, string>;
  value?: T;
  choose: (v: T) => void;
  wide?: boolean;
}) {
  return (
    <fieldset>
      <legend>{title}</legend>
      <div className={wide ? "study-options wide" : "study-options"}>
        {(Object.keys(options) as T[])
          .filter((k) => k !== "na")
          .map((k) => (
            <label key={k}>
              <input
                name={title}
                type="radio"
                checked={value === k}
                onChange={() => choose(k)}
              />
              <span>{options[k]}</span>
            </label>
          ))}
      </div>
    </fieldset>
  );
}

function Task({
  id,
  locale,
  method,
  done,
}: {
  id: Case;
  locale: Locale;
  method: Method;
  done: (a: Attempt) => void;
}) {
  const en = locale === "en",
    app = method === "app";
  const example = exercise(id, locale);
  const [show, setShow] = useState(false);
  const [review, setReview] = useState<Review>();
  const [failed, setFailed] = useState(false);
  const [deal, setDeal] = useState<Deal>({ pricing: example.pricing });
  const [amount, setAmount] = useState("");
  const [approval, setApproval] = useState<"start" | "ask" | "unknown">();
  const started = useRef(0);
  const interrupted = useRef(false);
  useEffect(() => {
    started.current = performance.now();
    const hide = () => {
      if (document.hidden) interrupted.current = true;
    };
    document.addEventListener("visibilitychange", hide);
    const control = new AbortController();
    // Hold scope constant. The experiment measures reply review and arithmetic,
    // not model loading or discovery. Use the application's real rules path.
    if (app)
      void reviewProject(example.project, () => {}, control.signal, false)
        .then((r) => {
          if (!control.signal.aborted) setReview(r);
        })
        .catch(() => {
          if (!control.signal.aborted) setFailed(true);
        });
    return () => {
      control.abort();
      document.removeEventListener("visibilitychange", hide);
    };
  }, []);
  const quote = review && deal.reply ? proposal(review, deal) : null;
  const n = parseAmount(amount);
  const finish = (skip: boolean) =>
    done({
      skipped: skip,
      elapsed: Math.min(
        86400,
        Math.max(0, Math.round((performance.now() - started.current) / 1000)),
      ),
      amountOK:
        !skip &&
        n === example.answer &&
        (!app || quote?.total === example.answer * (en ? 100 : 1)),
      approvalOK: !skip && approval === "ask",
      interrupted: interrupted.current,
      applied: !!deal.reply,
    });
  const ready = !app || !!deal.reply;
  return (
    <>
      <h1>
        {app
          ? en
            ? "Review with the app"
            : "앱으로 검토하기"
          : en
            ? "Work it out yourself"
            : "직접 계산하기"}
      </h1>
      <p className="study-sub">
        {en
          ? "The client has chosen the extras. Each additional fee requires written approval."
          : "고객이 추가 작업을 골랐습니다. 추가 비용은 건별로 서면 합의하기로 했습니다."}
      </p>
      <div className="study-grid">
        <section className="study-paper">
          <div className="study-kicker">
            {id === "portal"
              ? en
                ? "Client portal"
                : "고객 포털"
              : en
                ? "Online store"
                : "온라인 스토어"}
          </div>
          <h2>{en ? "Proposed extras" : "추가 작업 제안"}</h2>
          <p>
            {showMoney(example.rate, en)} {en ? "per hour" : " / 시간"}
          </p>
          <ul>
            {example.items.map((label, i) => (
              <li key={label}>
                <span>{label}</span>
                <b>
                  {example.hours[i]}
                  {en ? "h" : "시간"}
                </b>
              </li>
            ))}
          </ul>
          <h3>{en ? "Client reply" : "고객 답변"}</h3>
          <blockquote>{example.text}</blockquote>
          {app && (
            <>
              <button
                type="button"
                className="primary"
                disabled={!review}
                onClick={() => setShow(true)}
              >
                {deal.reply
                  ? en
                    ? "Review again"
                    : "결정 다시 보기"
                  : en
                    ? "Review client reply"
                    : "고객 답변 검토"}
                <ArrowRight />
              </button>
              {failed && (
                <p role="alert">
                  {en
                    ? "Review unavailable. You can skip this task."
                    : "검토가 중단됐습니다. 이 과제는 건너뛸 수 있습니다."}
                </p>
              )}
              {quote && (
                <div className="study-total" role="status">
                  {en ? "Revised total" : "변경 견적"}
                  <strong>
                    {quote.ready ? money(quote.total!, quote.currency) : "—"}
                  </strong>
                </div>
              )}
            </>
          )}
        </section>
        <form
          className="study-card"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready && n !== null && approval) finish(false);
          }}
        >
          <h2>{en ? "Your decision" : "내 판단"}</h2>
          {!ready ? (
            <p>
              {en
                ? "Review the client reply and apply your choices before entering your answer."
                : "‘고객 답변 검토’를 열고 검토 결과를 반영한 뒤 답을 입력하세요."}
            </p>
          ) : (
            <>
              <label className="study-input">
                {en
                  ? "Total for the selected extras (USD)"
                  : "이번에 진행할 추가 작업 합계 (원)"}
                <input
                  inputMode="numeric"
                  autoComplete="off"
                  maxLength={16}
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder={en ? "Enter a number" : "숫자로 입력"}
                  aria-invalid={!!amount && n === null}
                />
              </label>
              {amount && n === null && (
                <p role="alert">
                  {en ? "Use whole dollars." : "금액을 원 단위로 입력하세요."}
                </p>
              )}
              <Pick
                wide
                title={
                  en ? "What would you do next?" : "다음에 어떻게 하시겠어요?"
                }
                options={{
                  start: en ? "Start the work now" : "바로 작업 시작",
                  ask: en
                    ? "Ask the client to approve the fee"
                    : "고객에게 금액 승인 요청",
                  unknown: en ? "I’m unsure" : "잘 모르겠음",
                }}
                value={approval}
                choose={setApproval}
              />
              <button className="primary" disabled={n === null || !approval}>
                {en ? "Lock in answer" : "답변 확정"}
                <ArrowRight />
              </button>
            </>
          )}
          <button
            className="study-link"
            type="button"
            onClick={() => finish(true)}
          >
            {en ? "I’m stuck · skip task" : "진행이 어려워 건너뛰기"}
          </button>
        </form>
      </div>
      {show && review && (
        <Overlay
          title={en ? "Review client reply" : "고객 답변 검토"}
          close={() => setShow(false)}
        >
          <FollowUpPanel
            original={review}
            locale={locale}
            project={example.project}
            startSample
            sample
            fixedExample={example.text}
            deal={deal}
            edits={{}}
            save={(d) => {
              setDeal(d);
              setShow(false);
              setAmount("");
              setApproval(undefined);
              requestAnimationFrame(() =>
                document
                  .querySelector<HTMLInputElement>(".study-input input")
                  ?.focus(),
              );
            }}
          />
        </Overlay>
      )}
    </>
  );
}

function Results({ data }: { data: Receipt }) {
  const en = data.locale === "en";
  const [copied, setCopied] = useState(false);
  const [manual, setManual] = useState(false);
  const code = encodeReceipt(data);
  const input = useRef<HTMLTextAreaElement>(null);
  const dictionary = labels(en);
  return (
    <>
      <h1>{en ? "Two quotes, checked." : "두 견적을 확인했어요."}</h1>
      <p className="study-sub">
        {en
          ? "The client chose the work. Ask for written approval of the fee before starting."
          : "진행할 범위가 정해져도 비용은 착수 전에 서면으로 확인해야 합니다."}
      </p>
      <div className="study-grid">
        <section className="study-paper">
          <div className="study-kicker">
            {en ? "Session receipt" : "체험 영수증"}
          </div>
          {order(data.group).map(({ id, method }, i) => {
            const a = data.attempts[i];
            const right = exercise(id, data.locale);
            return (
              <div className="study-score" key={id}>
                <h2>
                  {method === "self"
                    ? en
                      ? "Manual"
                      : "직접 계산"
                    : en
                      ? "With the app"
                      : "앱으로 검토"}{" "}
                  · {a.elapsed}
                  {en ? "s" : "초"}
                </h2>
                <p>
                  {right.selected.map((k) => right.hours[k]).join(" + ")}
                  {en ? " hours" : "시간"} ·{" "}
                  <strong>{showMoney(right.answer, en)}</strong>
                </p>
                <p>
                  {a.skipped
                    ? en
                      ? "Skipped"
                      : "건너뜀"
                    : success(a)
                      ? en
                        ? "Amount and action correct"
                        : "금액과 다음 행동 모두 정답"
                      : [
                          !a.amountOK &&
                            (en ? "Check the amount" : "금액 확인 필요"),
                          !a.approvalOK &&
                            (en ? "Check approval" : "승인 확인 필요"),
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                </p>
                {a.interrupted && (
                  <small>
                    {en ? "Tab hidden during task" : "도중에 화면을 벗어남"}
                  </small>
                )}
              </div>
            );
          })}
          <div className="study-barcode" aria-hidden="true" />
        </section>
        <section className="study-card">
          <h2>
            {data.mode === "practice"
              ? en
                ? "Practice only"
                : "연습 결과"
              : en
                ? "Share only if you choose"
                : "원할 때만 공유하세요"}
          </h2>
          <p>
            {en
              ? "Nothing was submitted. Your code contains a random session ID, language, mode, task order, times, tab changes, results and these choices."
              : "전송된 응답은 없습니다. 코드에는 임의 세션 번호, 언어, 참여 유형, 과제 순서·시간·화면 이탈 여부·판정과 아래 선택 항목이 들어갑니다."}
          </p>
          <ul className="study-answers">
            {(["frequency", "outcome", "friction", "choice"] as const).map(
              (k) => (
                <li key={k}>
                  {(dictionary[k] as Record<string, string>)[data[k]]}
                </li>
              ),
            )}
          </ul>
          {data.mode === "invited" ? (
            <>
              <p>
                {en
                  ? "To share, copy the code and send it privately to the person who invited you. Only they can follow up in that conversation."
                  : "공유하려면 코드를 복사해 초대한 사람에게 비공개 대화로 보내세요. 상담 요청도 코드를 전달해야 초대자가 확인할 수 있습니다."}
              </p>
              <button
                className="primary"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(code);
                    setCopied(true);
                  } catch {
                    setManual(true);
                    input.current?.select();
                  }
                }}
              >
                {copied ? <Check /> : <Copy />}
                {copied
                  ? en
                    ? "Copied · not sent"
                    : "복사됨 · 미전송"
                  : en
                    ? "Copy my response"
                    : "내 응답 복사"}
              </button>
              {manual && (
                <p role="alert">
                  {en
                    ? "Select and copy the code below."
                    : "아래 코드를 직접 복사해 주세요."}
                </p>
              )}
              <textarea
                aria-label={en ? "Response code" : "응답 코드"}
                className="study-code"
                ref={input}
                readOnly
                value={code}
                onFocus={(e) => e.target.select()}
              />
            </>
          ) : (
            <p>
              {en
                ? "Practice sessions are excluded from the study."
                : "연습 결과는 체험자 집계에서 제외합니다."}
            </p>
          )}
          <a
            className="study-link"
            href={assetURL("?demo=quote&lang=" + data.locale)}
          >
            {en ? "Open full demo" : "전체 데모 열기"}
          </a>
        </section>
      </div>
    </>
  );
}

export default function Study() {
  const [lang, setLang] = useState<Locale>("en");
  const en = lang === "en";
  const [stage, setStage] = useState<
    "intro" | "background" | "ready" | "task" | "feedback" | "done"
  >("intro");
  const [setup, start] = useState<Pick<Receipt, "group" | "mode" | "id">>();
  const [answers, setAnswers] = useState<Partial<Pick<Receipt, Keys>>>({});
  const [attempts, setAttempts] = useState<Attempt[]>([]);
  const dict = labels(en);
  useEffect(() => {
    setLang(
      new URLSearchParams(location.search).get("lang") === "ko" ? "ko" : "en",
    );
  }, []);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  useEffect(() => {
    window.scrollTo(0, 0);
    document
      .querySelector<HTMLElement>(".study-main")
      ?.focus({ preventScroll: true });
  }, [stage]);
  const go = (mode: Receipt["mode"]) => {
    start({
      mode,
      id: crypto.randomUUID().replace(/-/g, "").slice(0, 16),
      group: crypto.getRandomValues(new Uint8Array(1))[0] % 4,
    });
    setStage("background");
  };
  const needsOutcome =
    answers.frequency === "once" || answers.frequency === "often";
  return (
    <div className="study-shell" lang={lang}>
      <header className="top">
        <a className="brand" href={assetURL("?demo=quote&lang=" + lang)}>
          <ReceiptText />
          One Small Update
        </a>
        {stage === "intro" ? (
          <nav className="locale">
            {(["en", "ko"] as const).map((k) => (
              <button
                key={k}
                aria-pressed={k === lang}
                onClick={() => setLang(k)}
              >
                {k.toUpperCase()}
              </button>
            ))}
          </nav>
        ) : (
          <button
            className="study-link"
            onClick={() => {
              setAnswers({});
              setAttempts([]);
              start(undefined);
              setStage("intro");
            }}
          >
            {en ? "Clear & exit" : "지우고 종료"}
          </button>
        )}
      </header>
      <main className="study-main" tabIndex={-1}>
        <div className="study-progress">
          {en ? "Field test" : "사용성 테스트"} ·{" "}
          {setup?.mode === "practice" ? (en ? "Practice · " : "연습 · ") : ""}
          {stage === "task" || stage === "ready"
            ? (en ? "Task " : "과제 ") + (attempts.length + 1) + " / 2"
            : stage === "intro"
              ? en
                ? "EN + KO"
                : "한국어 · 영어"
              : stage === "background"
                ? en
                  ? "Before you start"
                  : "참여 정보"
                : stage === "feedback"
                  ? en
                    ? "Your take"
                    : "사용 의견"
                  : en
                    ? "Results"
                    : "결과"}
        </div>
        {stage === "intro" && (
          <div className="study-grid splash">
            <section>
              <h1>
                {en ? (
                  <>
                    How small is a <em>small update?</em>
                  </>
                ) : (
                  <>
                    ‘살짝 수정’
                    <br />
                    <em>얼마일까요?</em>
                  </>
                )}
              </h1>
              <p className="study-sub">
                {en
                  ? "Check two fictional client replies. Price one on your own and one with One Small Update."
                  : "가상 고객의 답변 두 건을 보고 추가 견적을 내 보세요. 한 번은 직접, 한 번은 앱을 이용합니다."}
              </p>
              <p className="study-info">
                <Timer />
                {en ? "About 3 minutes" : "약 3분"}
                <FileCheck2 />
                {en ? "No client files" : "고객 자료 불필요"}
              </p>
              <button className="primary" onClick={() => go("invited")}>
                {en ? "I was invited · start" : "초대받아 참여하기"}
                <ArrowRight />
              </button>
              <button className="study-link" onClick={() => go("practice")}>
                {en ? "Just practice" : "혼자 연습하기"}
              </button>
            </section>
            <aside className="study-blue">
              <div className="study-paper">
                <div className="study-kicker">
                  {en ? "Before you begin" : "시작하기 전에"}
                </div>
                <h2>
                  {en ? "Your answers stay here." : "응답은 이 탭에만 남아요."}
                </h2>
                <p>
                  {en
                    ? "For adults who quote client work. This voluntary test checks accuracy, time, and interest in an optional service."
                    : "외주 견적을 내는 성인을 위한 자율 체험입니다. 견적 정확도와 시간, 선택 서비스에 대한 관심을 살펴봅니다."}
                </p>
                <p>
                  {en
                    ? "No login or automatic upload. A task timer starts after you press Start task. You can skip or exit. Refreshing clears your answers."
                    : "로그인이나 자동 전송은 없습니다. 과제 시작 버튼을 누르면 시간이 측정됩니다. 건너뛰거나 나갈 수 있고 새로고침하면 응답이 사라집니다."}
                </p>
                <p>
                  {en
                    ? "Review the result before sharing it privately. The inviter can see who sent it. No name or client text is requested."
                    : "마지막에 확인한 결과만 직접 공유할 수 있습니다. 이름과 고객 원문은 받지 않지만 초대자는 대화에서 발신자를 알 수 있습니다."}
                </p>
                <div aria-hidden="true" className="study-barcode" />
              </div>
            </aside>
          </div>
        )}
        {stage === "background" && (
          <div className="study-card solo">
            <h1>{en ? "Your last 90 days" : "최근 90일을 떠올려 보세요"}</h1>
            <Pick
              title={
                en
                  ? "On fixed-fee client jobs, how often did someone ask for work beyond the agreement?"
                  : "정액 외주에서 합의한 범위를 넘는 요청을 몇 번 받으셨나요?"
              }
              options={dict.frequency}
              value={answers.frequency}
              choose={(frequency) => setAnswers({ frequency })}
            />
            {needsOutcome && (
              <Pick
                title={
                  en
                    ? "What happened on the latest request?"
                    : "가장 최근 요청은 어떻게 처리하셨나요?"
                }
                options={dict.outcome}
                value={answers.outcome}
                choose={(outcome) => setAnswers({ ...answers, outcome })}
              />
            )}
            <button
              className="primary"
              disabled={
                !answers.frequency ||
                (needsOutcome && (!answers.outcome || answers.outcome === "na"))
              }
              onClick={() => setStage("ready")}
            >
              {en ? "Continue" : "계속"}
              <ArrowRight />
            </button>
          </div>
        )}
        {stage === "ready" && setup && (
          <div className="study-card solo">
            <h1>{en ? "Ready for the next quote?" : "견적을 내 볼까요?"}</h1>
            <p>
              {order(setup.group)[attempts.length].method === "self"
                ? en
                  ? "Calculate the revised amount yourself. Switching tabs excludes your time from the comparison."
                  : "이번에는 직접 계산합니다. 중간에 탭을 벗어나면 시간 비교에서 제외됩니다."
                : en
                  ? "Open the reply review, check each recommendation and apply your choices."
                  : "이번에는 앱에서 고객 답변을 검토하고 항목별 결정을 반영하세요."}
            </p>
            <p>
              {en
                ? "Enter the total and choose the next step. Results appear after both tasks."
                : "추가 작업의 합계와 다음 행동을 선택하세요. 두 과제를 마치면 결과를 알려드립니다."}
            </p>
            <button className="primary" onClick={() => setStage("task")}>
              {en ? "Start task" : "과제 시작"}
              <ArrowRight />
            </button>
          </div>
        )}
        {stage === "task" && setup && (
          <Task
            locale={lang}
            {...order(setup.group)[attempts.length]}
            done={(a) => {
              setAttempts([...attempts, a]);
              setStage(attempts.length === 0 ? "ready" : "feedback");
            }}
          />
        )}
        {stage === "feedback" && (
          <div className="study-card solo">
            <h1>{en ? "Would you use it?" : "다시 쓸 것 같나요?"}</h1>
            <Pick
              title={
                en ? "Where did you get stuck?" : "어떤 부분이 가장 어려웠나요?"
              }
              options={dict.friction}
              value={answers.friction}
              choose={(friction) => setAnswers({ ...answers, friction })}
            />
            <p>
              {en
                ? "Review and PDF export are free today. We are considering a one-time $19 setup for a reusable PDF with your branding and default rate. This service is not available yet. There is no payment or reservation."
                : "현재 검토와 PDF 저장은 무료입니다. 로고와 기본 단가를 반영한 재사용 견적 양식을 1회 19달러에 설정해 드리는 서비스를 검토 중입니다. 아직 출시 전이며 예약이나 결제는 없습니다."}
            </p>
            <Pick
              wide
              title={
                en ? "Which would you choose?" : "어느 쪽을 선택하시겠어요?"
              }
              options={dict.choice}
              value={answers.choice}
              choose={(choice) => setAnswers({ ...answers, choice })}
            />
            <button
              className="primary"
              disabled={!answers.friction || !answers.choice}
              onClick={() => setStage("done")}
            >
              {en ? "See my results" : "결과 보기"}
              <ArrowRight />
            </button>
          </div>
        )}
        {stage === "done" &&
          setup &&
          answers.frequency &&
          answers.choice &&
          answers.friction && (
            <Results
              data={{
                version: 1,
                locale: lang,
                ...setup,
                frequency: answers.frequency,
                outcome: answers.outcome ?? "na",
                choice: answers.choice,
                friction: answers.friction,
                attempts: [attempts[0], attempts[1]],
              }}
            />
          )}
      </main>
    </div>
  );
}
