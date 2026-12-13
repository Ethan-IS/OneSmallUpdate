import test from "node:test";
import assert from "node:assert/strict";
import {
  order,
  exercise,
  parseAmount,
  encodeReceipt,
  readReceipt,
  summarize,
  economics,
  type Receipt,
  type Attempt,
} from "../lib/pilot";
import { reviewProject } from "../lib/review";
import { suggestReply } from "../lib/followup";
import { proposal } from "../lib/estimate";

const answer = (app = false): Attempt => ({
  elapsed: app ? 48 : 70,
  skipped: false,
  amountOK: true,
  approvalOK: true,
  applied: app,
  interrupted: false,
});
const first: Receipt = {
  id: "9ca225a965aff121",
  version: 1,
  locale: "ko",
  mode: "invited",
  group: 0,
  frequency: "often",
  outcome: "paid",
  attempts: [answer(), answer(true)],
  friction: "clear",
  choice: "request",
};

test("four assignments balance both cases, method and order", () => {
  const groups = [0, 1, 2, 3].map(order);
  assert.equal(new Set(groups.map((g) => g[0].id + "-" + g[0].method)).size, 4);
  for (const g of groups) {
    assert.notEqual(g[0].id, g[1].id);
    assert.notEqual(g[0].method, g[1].method);
  }
  assert.throws(() => order(-1));
});
test("both bilingual tasks use the production rules review, reply parser and arithmetic", async () => {
  for (const locale of ["ko", "en"] as const)
    for (const id of ["portal", "store"] as const) {
      const ex = exercise(id, locale);
      const review = await reviewProject(
        ex.project,
        () => {},
        new AbortController().signal,
        false,
      );
      assert.equal(review.scope.length, 3);
      const reply = suggestReply(review.scope, ex.text);
      const quote = proposal(review, { pricing: ex.pricing, reply });
      assert.deepEqual(
        quote.included.map((i) => i.item.quote),
        ex.selected.map((i) => ex.asks[i]),
      );
      assert.equal(quote.total, ex.answer * (locale === "ko" ? 1 : 100));
      assert.equal(
        ex.answer,
        (id === "portal" ? 500 : 400) * (locale === "ko" ? 1000 : 1),
      );
    }
});
test("do not silently round or change the scale of a pilot response", () => {
  for (const a of ["500,000", "₩500000", "500000원", "500000.00"])
    assert.equal(parseAmount(a), 500000);
  for (const a of ["", "1e4", "9.99", "50,00", "-100", "0x10", "2원3"])
    assert.equal(parseAmount(a), null);
});
test("the response schema rejects extra fields, swapped tasks and edits inconsistent with choices", () => {
  assert.deepEqual(readReceipt(encodeReceipt(first)), first);
  for (const edit of [
    { name: "private" },
    { frequency: "none" },
    { attempts: [answer(), answer()] },
    { attempts: [{ ...answer(), skipped: true }, answer(true)] },
    { group: 4 },
    { version: 2 },
    { choice: "purchase" },
    { attempts: [{ ...answer(), file: "private" }, answer(true)] },
  ]) {
    assert.throws(() =>
      readReceipt("OSU1 " + JSON.stringify({ ...first, ...edit })),
    );
  }
  assert.throws(() => readReceipt("OSU1 " + "x".repeat(1000)));
});
test("practice, copy duplicates, no problem and non-target cases never inflate the pilot", () => {
  const code = encodeReceipt(first);
  const input = [
    code,
    code,
    encodeReceipt({ ...first, mode: "practice" }),
    encodeReceipt({
      ...first,
      id: "a".repeat(16),
      frequency: "none",
      outcome: "na",
    }),
    encodeReceipt({
      ...first,
      id: "c".repeat(16),
      frequency: "other",
      outcome: "na",
    }),
    "bad",
  ].join("\n");
  const s = summarize(input);
  assert.deepEqual(
    [
      s.returned,
      s.fixed,
      s.noChanges,
      s.eligible,
      s.invalid,
      s.duplicates,
      s.practice,
    ],
    [3, 2, 1, 1, 1, 1, 1],
  );
  assert.equal(s.leads, 1);
  assert.equal(s.medianDelta, 22);
  assert.equal(summarize("").medianDelta, null);
});
test("skips count against success and time comparisons require uninterrupted correct pairs", () => {
  const skip: Attempt = {
    ...answer(),
    skipped: true,
    amountOK: false,
    approvalOK: false,
  };
  const rows: Receipt[] = [
    first,
    { ...first, group: 2, attempts: [skip, answer()] },
    { ...first, attempts: [answer(), { ...answer(true), approvalOK: false }] },
    { ...first, attempts: [answer(), { ...answer(true), interrupted: true }] },
    {
      ...first,
      group: 2,
      attempts: [{ ...answer(true), elapsed: 190 }, answer()],
    },
  ];
  const stats = summarize(
    rows
      .map((r, i) =>
        encodeReceipt({ ...r, id: String(i).repeat(16), choice: "interested" }),
      )
      .join("\n"),
  );
  assert.deepEqual(
    [
      stats.eligible,
      stats.skips,
      stats.unsafe,
      stats.appCorrect,
      stats.onTime,
      stats.paired,
    ],
    [5, 1, 1, 3, 1, 2],
  );
  assert.equal(stats.leads, 0);
  assert.equal(stats.medianDelta, -49);
});
test("a setup service can lose its margin as support time increases", () => {
  assert.deepEqual(economics(1, 12, 30, 4, 160), {
    contribution: 8,
    breakEven: 20,
  });
  assert.deepEqual(economics(1, 24, 30, 4, 160), {
    contribution: 2,
    breakEven: 80,
  });
  assert.equal(economics(1, 30, 30, 4, 160).breakEven, null);
  assert.throws(() => economics(1, -1, 30, 4, 160));
});
