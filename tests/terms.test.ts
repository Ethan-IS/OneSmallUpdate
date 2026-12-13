import test from "node:test";
import assert from "node:assert/strict";
import { examples, type Locale, type Project } from "../lib/base";
import { calendar } from "../lib/deadline";
import { inspectFiles, scanCodeCandidates } from "../lib/documents";
import {
  emptyPricing,
  estimateText,
  money,
  parseHours,
  parseRate,
  proposal,
  quoteExample,
  samplePricing,
} from "../lib/estimate";
import {
  applyReply,
  suggestReply,
  mergeReply,
  replyHistory,
} from "../lib/followup";
import { reviewProject, responseDraft } from "../lib/review";

async function scenario(locale: Locale = "en", update?: string) {
  const sample = quoteExample[locale];
  const project: Project = {
    original: examples[locale].original,
    update: update ?? [...sample.asks, sample.update].join(" "),
    files: [],
  };
  const report = await reviewProject(
    project,
    () => {},
    new AbortController().signal,
    false,
  );
  return { report, project, pricing: samplePricing(locale), sample };
}

test("new estimates start empty and validate currency and hour precision", () => {
  assert.equal(emptyPricing("ko").rate, "");
  assert.equal(emptyPricing("en").hours.size, 0);
  for (const bad of [
    "",
    "0",
    "-2",
    "1e3",
    "3.456",
    "1,5",
    "NaN",
    "Infinity",
    "1000000000",
  ]) {
    assert.equal(parseHours(bad), null, bad);
    assert.equal(parseRate(bad, "USD"), null, bad);
  }
  assert.equal(parseRate("1.5", "KRW"), null);
  assert.equal(parseHours("0.25"), 25);
  assert.equal(parseRate("12.34", "USD"), 1234);
});

test("line totals round once in minor units, and one unpriced request prevents a partial quote", async () => {
  const { report } = await scenario(
    "en",
    "Add a search filter. Add a calendar.",
  );
  const pricing = emptyPricing("en");
  pricing.rate = "42.25";
  pricing.hours.set(report.scope[0].quote, "1.5");
  assert.equal(proposal(report, { pricing }).total, null);
  assert.equal(estimateText(proposal(report, { pricing }), "en"), "");
  pricing.hours.set(report.scope[1].quote, "1.5");
  const all = proposal(report, { pricing });
  assert.equal(all.total, 12676);
  const one = proposal(
    report,
    { pricing },
    { excluded: [report.scope[1].quote] },
  );
  assert.equal(one.total, 6338);
  assert.equal(money(one.total!, "USD"), "$63.38");
  assert.doesNotMatch(estimateText(one, "en"), /Calendar/);
});

for (const locale of ["en", "ko"] as const) {
  test(
    locale +
      " sample keeps one line, removes two fees, and asks for price approval",
    async () => {
      const { report, project, sample, pricing } = await scenario(locale);
      const previous = proposal(report, { pricing });
      assert.equal(previous.total, locale === "en" ? 90000 : 900000);
      assert.equal(previous.hours, 1800);
      const reply = suggestReply(report.scope, sample.reply);
      assert.deepEqual(
        [...reply.decisions.values()].map((d) => d.decision),
        ["keep", "defer", "defer"],
      );
      for (const value of reply.decisions.values())
        assert.ok(sample.reply.includes(value.evidence));
      const updated = applyReply(report, project, reply);
      const next = proposal(updated, { pricing, reply });
      assert.equal(next.total, locale === "en" ? 20000 : 200000);
      assert.equal(next.hours, 400);
      assert.equal(updated.timing.difference, 0);
      assert.match(
        calendar(updated.timing, locale),
        /DTSTART:20261218T160000Z/,
      );
      const draft = responseDraft(updated, locale, {}, { pricing, reply });
      assert.match(draft, /confirm the additional fee|추가 비용에 동의/);
      assert.doesNotMatch(
        draft,
        /\$900|900,000|conflicting delivery|마감 시각이 서로/,
      );
      assert.equal(report.timing.difference, 3600000);
      assert.equal(applyReply(report, project), report);
    },
  );
}
test("conditional, contradictory or ambiguous messages do not approve work", async () => {
  const { report, pricing } = await scenario();
  for (const message of [
    "If the budget is approved, go ahead with CSV.",
    "CSV is approved subject to budget.",
    "Could we approve the CSV?",
    "Don't proceed with CSV.",
    "Approve CSV. Skip CSV.",
    "Approve CSV and mobile layout.",
    "Looks good.",
  ]) {
    const reply = suggestReply(report.scope, message);
    assert.equal(proposal(report, { pricing, reply }).total, null, message);
  }
  const ko = await scenario("ko");
  for (const message of [
    "예산이 승인되면 CSV를 진행해 주세요.",
    "가능하면 CSV만 진행해 주세요.",
    "CSV 진행하지 마세요.",
  ]) {
    const reply = suggestReply(ko.report.scope, message);
    assert.equal(
      proposal(ko.report, { pricing: ko.pricing, reply }).total,
      null,
      message,
    );
  }
});
test("a clear request can defer the remaining items, while unspecified items stay open", async () => {
  const { report } = await scenario("ko");
  const decisions = (message: string) =>
    [...suggestReply(report.scope, message).decisions.values()].map(
      (x) => x.decision,
    );
  assert.deepEqual(decisions("CSV만 진행하고 나머지는 보류해 주세요."), [
    "keep",
    "defer",
    "defer",
  ]);
  assert.deepEqual(decisions("CSV만 진행해 주세요."), [
    "keep",
    "pending",
    "pending",
  ]);
});
test("a follow-up can supersede an old calendar or block it without mutating the initial result", async () => {
  const { report, project } = await scenario();
  for (const text of [
    "Please deliver tomorrow.",
    "Deadline Jan 9, 2027 at 16:00 UTC?",
    "Deadline Jan 9, 2027 at 16:00 UTC or Jan 10, 2027 at 16:00 UTC.",
  ]) {
    const reply = suggestReply(report.scope, text);
    assert.throws(() =>
      calendar(applyReply(report, project, reply).timing, "en"),
    );
    assert.equal(
      applyReply(report, project, { ...reply, useDeadline: false }).timing,
      report.timing,
    );
  }
  const latest = suggestReply(
    report.scope,
    "Final deadline Jan 9, 2027 at 15:00 UTC.",
  );
  const result = applyReply(report, project, latest);
  assert.match(calendar(result.timing, "en"), /DTSTART:20270109T150000Z/);
  assert.equal(result.timing.dates[0].source, "reply");
});

test("negated, conflicting or missing replacement forms block export", () => {
  const docs = [
    {
      id: "1",
      file: new File(["one"], "one.pdf"),
      text: "Form ID OPS-14 v2",
      pages: 1,
    },
  ];
  const check = (reply: string) =>
    inspectFiles("Use OPS-14 v1.", "Use OPS-14 v2.", docs, reply);
  assert.equal(check("").ready, true);
  for (const message of [
    "Use OPS-14 v3.",
    "Do not use OPS-14 v2.",
    "Use OPS-14 v2 or OPS-14 v3.",
    "Use OPS-14 v2?",
  ]) {
    assert.equal(check(message).ready, false, message);
  }
  assert.equal(check("Use OPS-14 v3.").requirements[0].source, "reply");
});

test("removals and tentative items never silently become billable", async () => {
  const { report } = await scenario(
    "en",
    "Please remove comments. We would love to receive alerts.",
  );
  const pricing = emptyPricing("en");
  pricing.rate = "45";
  pricing.hours.set(report.scope[0].quote, "5");
  assert.equal(proposal(report, { pricing }).total, null);
  assert.ok(!responseDraft(report, "en", {}, { pricing }).includes("$"));
});

test("second OCR pass recovers a digit-like prefix only on the same labelled line, number and revision", () => {
  const scan = "인수인계서\n양식 번호 005-14 v2\n납품 확인";
  const english = "Handoff\nQFAl HS OPS-14 v2\nDelivery";
  const result = scanCodeCandidates(scan, english);
  assert.equal(result.text, "인수인계서\n양식 번호 OPS-14 v2\n납품 확인");
  assert.deepEqual(result.suggestions, [
    { before: "005-14 v2", after: "OPS-14 v2" },
  ]);
  for (const alternate of [
    english.replace("14", "15"),
    english.replace("v2", "v1"),
    english.replace("OPS", "AB"),
    "OPS-14 v2",
    english.replace("QFAl", "ABC-14 v2"),
  ]) {
    assert.equal(scanCodeCandidates(scan, alternate).text, scan);
  }
  assert.equal(
    scanCodeCandidates(scan.replace("005", "INV"), english).suggestions.length,
    0,
  );
  assert.equal(
    scanCodeCandidates(scan.replace("양식 번호", "참조"), english).suggestions
      .length,
    0,
  );
});

test("refusals and approval prerequisites cannot create priced work", async () => {
  const { report, pricing } = await scenario("ko");
  for (const [message, expected] of [
    ["CSV는 진행 안 합니다.", "defer"],
    ["CSV는 이번에는 진행하지 마세요.", "defer"],
    ["CSV는 승인 대기 중입니다.", "pending"],
    ["CSV는 결재가 나야 진행할 수 있어요.", "pending"],
    ["승인 후에 CSV 진행 부탁드립니다.", "pending"],
    ["CSV 진행 여부를 알려주세요.", "pending"],
    ["CSV는 승인 요청 중입니다.", "pending"],
    ["CSV 승인 안 났습니다.", "pending"],
    ["CSV 견적 관련 자료 좀 보내주세요.", "pending"],
    ["Proceed with CSV once finance signs off.", "pending"],
    ["CSV is awaiting approval to proceed.", "pending"],
  ]) {
    const reply = suggestReply(report.scope, message);
    assert.equal(
      reply.decisions.get(report.scope[0].quote)?.decision,
      expected,
      message,
    );
    assert.equal(proposal(report, { pricing, reply }).total, null, message);
    assert.doesNotMatch(
      responseDraft(report, "ko", {}, { pricing, reply }),
      /₩|시간당/,
      message,
    );
  }
});

test("both needs two clear referents, and explicit names restrict its reach", async () => {
  const { report } = await scenario("ko");
  for (const message of ["둘 다 진행해 주세요.", "Please approve both."]) {
    for (const n of [1, 2, 3]) {
      const result = suggestReply(report.scope.slice(0, n), message);
      assert.ok(
        [...result.decisions.values()].every(
          (d) => d.decision === (n === 2 ? "keep" : "pending"),
        ),
        message + " " + n,
      );
    }
  }
  const named = suggestReply(report.scope, "CSV랑 모바일 둘 다 진행해 주세요.");
  assert.deepEqual(
    [...named.decisions.values()].map((d) => d.decision),
    ["keep", "pending", "keep"],
  );
  const all = suggestReply(report.scope, "전부 진행해 주세요.");
  assert.ok([...all.decisions.values()].every((d) => d.decision === "keep"));
});

test("opposing actions in a compound reply stay attached to their own clauses", async () => {
  const { report, pricing } = await scenario("ko");
  const message = "CSV는 진행하고 모바일은 보류해 주세요.";
  const reply = suggestReply(report.scope, message);
  assert.deepEqual(
    [...reply.decisions.values()].map((d) => d.decision),
    ["keep", "pending", "defer"],
  );
  assert.equal(proposal(report, { pricing, reply }).total, 200000);
  for (const d of reply.decisions.values())
    assert.ok(message.includes(d.evidence));
  const conditional = suggestReply(
    report.scope,
    "승인받은 후 CSV는 진행하고 모바일은 보류해 주세요.",
  );
  assert.equal(proposal(report, { pricing, reply: conditional }).total, null);
});

test("an explicitly unresolved deadline supersedes a previously usable reminder", async () => {
  const { report, project } = await scenario("ko");
  for (const message of [
    "마감은 추후 다시 알려드릴게요.",
    "납기는 아직 미확정입니다.",
    "Deadline to be confirmed.",
    "The deadline is still pending.",
  ]) {
    const updated = applyReply(
      report,
      project,
      suggestReply(report.scope, message),
    );
    assert.equal(updated.timing.earliest, null, message);
    assert.throws(() => calendar(updated.timing, "ko"));
    assert.match(responseDraft(updated, "ko"), /최종 납기일/);
  }
  for (const message of [
    "마감은 그대로입니다.",
    "견적은 추후 다시 알려드릴게요.",
    "작업 승인 대기 중입니다.",
  ]) {
    assert.equal(
      applyReply(report, project, suggestReply(report.scope, message)).timing
        .earliest,
      report.timing.earliest,
      message,
    );
  }
});

test("separate deadline and document messages retain reviewed price and undo one at a time", async () => {
  const { report, project, sample, pricing } = await scenario();
  const first = suggestReply(report.scope, sample.reply);
  const next = (prior: typeof first, text: string) =>
    mergeReply(prior, suggestReply(report.scope, text));
  const second = next(first, "The new deadline is Jan 15, 2027 at 16:00 UTC.");
  const third = next(second, "Use OPS-14 v3.");
  const fourth = next(third, "Please use OPS-14 v4.");
  for (const reply of [second, third, fourth]) {
    const review = applyReply(report, project, reply);
    assert.match(calendar(review.timing, "en"), /DTSTART:20270115T160000Z/);
    assert.equal(proposal(review, { pricing, reply }).total, 20000);
    assert.equal(reply.decisions.get(sample.asks[0])?.carried, true);
    assert.equal(
      reply.decisions.get(sample.asks[0])?.evidence,
      "Go ahead with the CSV export.",
    );
  }
  const current = applyReply(report, project, fourth).files;
  assert.ok(current.missing.includes("OPS-14 v4"));
  assert.deepEqual(current.ambiguous, []);
  assert.ok(
    applyReply(report, project, fourth.previous).files.missing.includes(
      "OPS-14 v3",
    ),
  );
  assert.ok(
    applyReply(report, project, {
      ...fourth,
      useForms: false,
    }).files.missing.includes("OPS-14 v3"),
  );
  assert.equal(next(fourth, fourth.text), fourth);
  assert.deepEqual(replyHistory(fourth), [first, second, third, fourth]);
  assert.deepEqual(
    applyReply(report, project, { ...second, useDeadline: false }).timing,
    applyReply(report, project, first).timing,
  );
});

test("ambiguous and mixed revisions cannot carry a previously approved charge", async () => {
  for (const language of ["en", "ko"] as const) {
    const { report, sample, pricing } = await scenario(language);
    const prior = suggestReply(report.scope, sample.reply);
    const messages =
      language === "en"
        ? [
            "Hold everything.",
            "If approved, go ahead with CSV.",
            "Do not proceed with CSV, deadline Jan 6, 2027 at 10:00 UTC.",
            "Use OPS-14 v3 and stop the export.",
            "Use OPS-14 v3?",
            "Can we revisit the price?",
            "Deadline is tomorrow. Hold CSV.",
          ]
        : [
            "CSV 보류. 마감은 2027년 1월 6일 15:00 KST입니다.",
            "마감은 2027년 1월 6일 15:00 KST이고 CSV는 취소합니다.",
            "승인 대기 중입니다.",
            "일단 전부 보류해 주세요.",
          ];
    for (const text of messages) {
      const reply = mergeReply(prior, suggestReply(report.scope, text));
      assert.equal(proposal(report, { pricing, reply }).total, null, text);
    }
    if (language === "ko") {
      const reply = mergeReply(
        prior,
        suggestReply(report.scope, "마감은 2027년 1월 6일 15:00 KST입니다."),
      );
      assert.equal(proposal(report, { pricing, reply }).total, 200000);
    }
  }
});

test("a later explicit form resolves that code only, never a conflicting pair in the same message", () => {
  const updates = [
    "Use OPS-14 v3 or OPS-14 v4. Use QA-07 v2 or QA-07 v1.",
    "Use OPS-14 v5.",
  ];
  const check = inspectFiles("", "", [], updates);
  assert.deepEqual(check.ambiguous, ["QA-07"]);
  assert.ok(check.missing.includes("OPS-14 v5"));
  const withHeader = inspectFiles(
    "Use OPS-14 v1.",
    "",
    [],
    ["For OPS-14, use OPS-14 v2."],
  );
  assert.deepEqual(withHeader.ambiguous, []);
  assert.ok(withHeader.missing.includes("OPS-14 v2"));
});

test("notification trigger is not a second project deadline or a billable guarantee", async () => {
  for (const line of [
    "It would be brilliant if the system sent a reminder the night before.",
    "Our software should remind users a day before the meeting.",
    "마감 하루 전에 담당자에게 알림이 가면 좋겠어요.",
  ]) {
    const { report } = await scenario(
      "en",
      line + " Deadline Dec 15, 2026 at 16:00 UTC.",
    );
    assert.equal(report.scope.length, 1, line);
    assert.equal(report.scope[0].kind, "verify");
    assert.equal(report.timing.uncertain, false);
    assert.match(calendar(report.timing, "en"), /DTSTART:20261215T160000Z/);
    assert.equal(proposal(report, {}).included.length, 0);
  }
});
