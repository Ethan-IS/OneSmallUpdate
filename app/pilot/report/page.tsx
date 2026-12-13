"use client";

import { useState, useEffect, useMemo } from "react";
import { ReceiptText } from "lucide-react";
import { assetURL } from "../../../lib/base";
import { economics, offer, summarize } from "../../../lib/pilot";
import { labels } from "../labels";

function Rows({ items }: { items: [string, string | number][] }) {
  return (
    <dl className="study-list">
      {items.map(([key, value]) => (
        <div key={key}>
          <dt>{key}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function FieldReport() {
  const [en, language] = useState(true);
  const [codes, setCodes] = useState("");
  const [checked, confirm] = useState(false);
  const defaults = ["1", "12", "30", "4", "160"];
  const [costs, change] = useState(defaults);
  useEffect(
    () => language(new URLSearchParams(location.search).get("lang") !== "ko"),
    [],
  );
  useEffect(() => {
    document.documentElement.lang = en ? "en" : "ko";
  }, [en]);
  const data = useMemo(() => summarize(codes), [codes]);
  const words = labels(en);
  const valid = costs.every((x) => /^\d{1,6}(\.\d{1,2})?$/.test(x));
  const [fee, minute, hour, acquisition, fixed] = costs.map(Number);
  const calc = valid ? economics(fee, minute, hour, acquisition, fixed) : null;
  const all = (n: number) => (data.eligible ? n + " / " + data.eligible : "—");
  const dest = assetURL("pilot/?lang=" + (en ? "en" : "ko"));
  const distribution = (
    names: Record<string, string>,
    counts: Record<string, number>,
  ): [string, number][] =>
    Object.entries(names).map(([k, v]) => [v, counts[k] ?? 0]);
  return (
    <div className="study-shell" lang={en ? "en" : "ko"}>
      <header className="top">
        <a className="brand" href={dest}>
          <ReceiptText />
          One Small Update
        </a>
        <nav className="locale">
          <button onClick={() => language(true)} aria-pressed={en}>
            EN
          </button>
          <button onClick={() => language(false)} aria-pressed={!en}>
            KO
          </button>
        </nav>
      </header>
      <main className="study-main">
        <div className="study-progress">
          {en ? "Facilitator · local only" : "진행자용 · 이 기기에서만 계산"}
        </div>
        <h1>{en ? "What changed?" : "체험 결과와 사업성"}</h1>
        <p className="study-sub">
          {en
            ? "Only pasted responses count. No results are fetched or saved."
            : "직접 전달받은 응답만 집계합니다. 서버에서 불러오거나 저장하는 결과는 없습니다."}
        </p>
        <div className="study-grid">
          <section className="study-card">
            <h2>{en ? "Review responses" : "응답 검토"}</h2>
            <label>
              {en
                ? "Paste one OSU1 code per line. Leave out names and chat text."
                : "이름이나 대화 내용 없이 한 줄에 OSU1 응답 코드 하나를 붙여 넣으세요."}
              <textarea
                className="study-code"
                spellCheck={false}
                autoComplete="off"
                maxLength={180000}
                value={codes}
                onChange={(e) => {
                  confirm(false);
                  setCodes(e.target.value);
                }}
              />
            </label>
            <p role="status">
              {en ? "Returned" : "접수"} {data.returned} ·{" "}
              {en ? "Practice" : "연습"} {data.practice} ·{" "}
              {en ? "Duplicate" : "중복"} {data.duplicates} ·{" "}
              {en ? "Invalid" : "형식 오류"} {data.invalid}
            </p>
            <p>
              {en
                ? "Codes are editable. IDs filter repeat copies only. Check each sender privately and remove all repeat sessions, team members and automated tests."
                : "코드는 수정할 수 있으며 같은 세션의 복사본만 자동 제외합니다. 보낸 사람을 확인하고 재참여·팀원·자동 테스트 코드는 먼저 빼 주세요."}
            </p>
            <label className="study-check">
              <input
                type="checkbox"
                disabled={!data.returned}
                checked={checked}
                onChange={(e) => confirm(e.target.checked)}
              />
              {en
                ? "I checked that each entry is a separate external participant’s first response."
                : "서로 다른 외부 참여자의 첫 응답만 남겼습니다."}
            </label>
            <button
              className="study-link"
              onClick={() => {
                setCodes("");
                confirm(false);
              }}
            >
              {en ? "Clear all codes" : "응답 지우기"}
            </button>
            <a
              className="study-link"
              href={dest}
              target="_blank"
              rel="noreferrer"
            >
              {en ? "Open participant test" : "체험 페이지 열기"}
            </a>
          </section>
          <section className="study-paper">
            <div className="study-kicker">
              {en ? "Field results" : "실사용 과제 결과"}
            </div>
            {!checked ? (
              <>
                <h2>
                  {en
                    ? "Awaiting checked responses"
                    : "확인한 응답이 필요합니다"}
                </h2>
                <p>
                  {en
                    ? "The target group quoted fixed-fee work and had at least two extra requests in 90 days. Count skipped tasks as failures."
                    : "최근 90일 내 정액 외주에서 추가 요청을 2번 이상 받은 사람이 대상입니다. 건너뛴 과제도 분모에 포함합니다."}
                </p>
              </>
            ) : (
              <>
                <h2>
                  {en ? "Participants in scope" : "목표 고객에 해당"} ·{" "}
                  {data.eligible} / {data.returned}
                </h2>
                <Rows
                  items={[
                    [en ? "Fixed-fee work" : "정액 외주 경험", data.fixed],
                    [
                      en ? "No extra requests / one" : "추가 요청 없음 / 1회",
                      data.noChanges + " / " + data.once,
                    ],
                    [
                      en
                        ? "Manual · amount and approval"
                        : "직접 계산 · 금액과 승인 정답",
                      all(data.manualCorrect),
                    ],
                    [
                      en
                        ? "App · amount and approval"
                        : "앱 사용 · 금액과 승인 정답",
                      all(data.appCorrect),
                    ],
                    [
                      en
                        ? "App · correct within 3 min, tab visible"
                        : "앱 사용 · 3분 내 정답, 화면 이탈 없음",
                      all(data.onTime),
                    ],
                    [en ? "App · skipped" : "앱 과제 건너뜀", data.skips],
                    [
                      en
                        ? "App · approval missed or unsure"
                        : "앱 사용 · 승인 누락 또는 미확신",
                      data.unsafe,
                    ],
                    [
                      en ? "Matched correct pairs" : "양쪽 정답, 이탈 없음",
                      data.paired,
                    ],
                    [
                      en
                        ? "Median manual time minus app time"
                        : "직접 계산 시간에서 앱 시간을 뺀 값의 중앙값",
                      data.medianDelta === null
                        ? "—"
                        : data.medianDelta + (en ? " s" : "초"),
                    ],
                    [
                      en ? "Interested only" : "관심만 표시",
                      all(data.interest),
                    ],
                    [
                      en ? "Request a $19 discussion" : "19달러 상담 요청",
                      all(data.leads),
                    ],
                  ]}
                />
                <p>
                  {en
                    ? "No sales are measured. The comparison only covers respondents."
                    : "구매는 측정하지 않습니다. 결과는 응답한 참여자에게만 해당합니다."}
                </p>
                <details>
                  <summary>
                    {en ? "Review all choices" : "응답 분포 보기"}
                  </summary>
                  <h3>
                    {en
                      ? "Last incident · fixed-fee group"
                      : "정액 외주 참여자의 최근 경험"}
                  </h3>
                  <Rows items={distribution(words.outcome, data.outcomes)} />
                  <h3>{en ? "Target group only" : "목표 고객만 집계"}</h3>
                  <Rows items={distribution(words.friction, data.issues)} />
                  <Rows items={distribution(words.choice, data.choices)} />
                  <p>
                    {en ? "Order groups" : "과제 순서별 인원"} ·{" "}
                    {data.groups.join(" / ")}
                  </p>
                </details>
              </>
            )}
            <div className="study-barcode" aria-hidden="true" />
          </section>
        </div>
        <hr className="study-divider" />
        <div className="study-progress">
          {en ? "Hypothetical · USD" : "가정에 따른 계산 · 미국 달러"}
        </div>
        <div className="study-grid">
          <section className="study-card">
            <h2>
              {en ? "One-time setup · $19" : "맞춤 견적서 설정 1회 · 19달러"}
            </h2>
            <p>
              {en
                ? "No sales data. Change these assumed costs to stress-test the offer."
                : "실제 매출 자료가 없습니다. 아래 비용 가정을 바꿔 채산성을 비교하세요."}
            </p>
            <div className="study-numbers">
              {(en
                ? [
                    "Fee per order ($)",
                    "Setup time (min)",
                    "Labor per hour ($)",
                    "Acquisition per buyer ($)",
                    "Fixed cost per month ($)",
                  ]
                : [
                    "건당 결제 비용 ($)",
                    "작업 시간 (분)",
                    "시간당 인건비 ($)",
                    "고객 확보 비용 ($)",
                    "월 고정비 ($)",
                  ]
              ).map((name, i) => (
                <label key={name}>
                  {name}
                  <input
                    inputMode="decimal"
                    value={costs[i]}
                    onChange={(e) =>
                      change(
                        costs.map((s, j) => (j === i ? e.target.value : s)),
                      )
                    }
                  />
                </label>
              ))}
            </div>
            <button className="study-link" onClick={() => change(defaults)}>
              {en ? "Reset assumptions" : "초기 가정 복원"}
            </button>
          </section>
          <section className="study-paper" aria-live="polite">
            <div className="study-kicker">
              {en ? "Contribution before tax" : "세전 공헌이익"}
            </div>
            {calc ? (
              <>
                <div className="study-readout">
                  <b>{calc.contribution.toFixed(2)} USD</b>
                  {en ? "per sale" : " / 건"}
                </div>
                <p>
                  {en
                    ? "Price less assumed fees, delivery labor and acquisition cost."
                    : "가격에서 결제 비용, 작업 인건비, 고객 확보 비용을 뺀 금액입니다."}
                </p>
                <h2>
                  {calc.breakEven === null
                    ? en
                      ? "No positive contribution"
                      : "팔아도 남는 금액 없음"
                    : en
                      ? calc.breakEven + " sales / month to break even"
                      : "월 " + calc.breakEven + "건 판매 시 손익분기"}
                </h2>
                <p>
                  {en
                    ? "The buyer needs about 23 minutes of value at $50/hour to justify $" +
                      offer +
                      ". The two tasks do not establish that saving."
                    : "고객의 시간이 시간당 50달러라면 19달러에 해당하는 가치는 약 23분입니다. 이번 과제는 이런 절약 효과를 입증하지 않습니다."}
                </p>
              </>
            ) : (
              <p>
                {en
                  ? "Enter non-negative numbers up to two decimal places."
                  : "0 이상의 숫자를 소수점 둘째 자리까지 입력하세요."}
              </p>
            )}
            <div className="study-barcode" aria-hidden="true" />
          </section>
        </div>
      </main>
    </div>
  );
}
