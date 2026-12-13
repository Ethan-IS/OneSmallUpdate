import { z } from "zod";
import type { Locale, Project } from "./base";
import { quoteExample, type Pricing } from "./estimate";

// Version the questions, tasks and price together. Raw messages, numbers
// entered by a participant, timestamps and project data never enter a receipt.
export const offer = 19;
export const secondsGoal = 180;
export const cases = ["portal", "store"] as const;
export type Case = (typeof cases)[number];
export type Method = "self" | "app";
export const frequencies = ["none", "once", "often", "other"] as const;
export const outcomes = [
  "paid",
  "traded",
  "unpaid",
  "declined",
  "unsure",
  "na",
] as const;
export const offers = [
  "decline",
  "free",
  "interested",
  "request",
  "skip",
] as const;
export const frictions = [
  "clear",
  "wording",
  "price",
  "approval",
  "trust",
  "slow",
  "other",
  "skip",
] as const;
export function order(group: number): { id: Case; method: Method }[] {
  if (!Number.isInteger(group) || group < 0 || group > 3)
    throw new Error("Invalid assignment");
  return [0, 1].map((i) => ({
    id: cases[((group % 2) + i) % 2],
    method: (group >= 2 ? 0 : 1) === i ? "app" : "self",
  }));
}
export function exercise(id: Case, locale: Locale) {
  const en = locale === "en";
  const a = id === "portal";
  const asks = a
    ? quoteExample[locale].asks
    : en
      ? [
          "Add a search filter.",
          "Add a photo gallery.",
          "Add a guest checkout.",
        ]
      : [
          "검색 필터를 추가해 주세요.",
          "사진 갤러리를 추가해 주세요.",
          "비회원 결제를 추가해 주세요.",
        ];
  const items = a
    ? en
      ? ["CSV export", "Multilingual support", "Mobile layout"]
      : ["CSV 내보내기", "다국어 지원", "모바일 화면"]
    : en
      ? ["Search filter", "Photo gallery", "Guest checkout"]
      : ["검색 필터", "사진 갤러리", "비회원 결제"];
  const hours = a ? [4, 8, 6] : [7, 3, 5];
  const selected = a ? [0, 2] : [1, 2];
  const rate = en ? 50 : 50000;
  const pricing: Pricing = {
    currency: en ? "USD" : "KRW",
    rate: String(rate),
    hours: new Map(asks.map((q, i) => [q, String(hours[i])])),
    sample: true,
  };
  const project: Project = {
    original: en
      ? "Build a website with a home page and contact form."
      : "홈 화면과 문의 양식을 갖춘 웹사이트를 제작합니다.",
    update: asks.join(" "),
    files: [],
  };
  const text = a
    ? en
      ? "Go ahead with the CSV export. Postpone multilingual support. Keep the mobile layout."
      : "CSV 내보내기는 진행해 주세요. 다국어 지원은 보류합니다. 모바일 화면은 진행해 주세요."
    : en
      ? "Go ahead with guest checkout. Postpone the search filter. Keep the photo gallery."
      : "비회원 결제는 진행해 주세요. 검색 필터는 보류합니다. 사진 갤러리는 진행해 주세요.";
  return {
    items,
    asks,
    hours,
    pricing,
    project,
    text,
    rate,
    selected,
    answer: selected.reduce((sum, i) => sum + hours[i] * rate, 0),
  };
}
export function parseAmount(input: string) {
  const clean = input
    .trim()
    .replace(/^[₩$]\s*/, "")
    .replace(/\s*원$/, "");
  return /^(?:\d{1,9}|\d{1,3}(?:,\d{3}){1,2})(?:\.00?)?$/.test(clean)
    ? Number(clean.replace(/,/g, ""))
    : null;
}
const task = z
  .object({
    elapsed: z.number().int().min(0).max(86400),
    skipped: z.boolean(),
    amountOK: z.boolean(),
    approvalOK: z.boolean(),
    applied: z.boolean(),
    interrupted: z.boolean(),
  })
  .strict();
export type Attempt = z.infer<typeof task>;
const record = z
  .object({
    version: z.literal(1),
    id: z.string().regex(/^[a-f0-9]{16}$/),
    locale: z.enum(["en", "ko"]),
    mode: z.enum(["invited", "practice"]),
    group: z.number().int().min(0).max(3),
    frequency: z.enum(frequencies),
    outcome: z.enum(outcomes),
    attempts: z.tuple([task, task]),
    choice: z.enum(offers),
    friction: z.enum(frictions),
  })
  .strict()
  .refine((r) => {
    if (
      (r.frequency === "none" || r.frequency === "other") !==
      (r.outcome === "na")
    )
      return false;
    return order(r.group).every(({ method }, i) => {
      const a = r.attempts[i];
      return (
        !(method === "self" && a.applied) &&
        !(method === "app" && !a.applied && !a.skipped) &&
        !(a.skipped && (a.amountOK || a.approvalOK))
      );
    });
  });
export type Receipt = z.infer<typeof record>;
export function encodeReceipt(data: Receipt) {
  // Inspectable, single-line JSON. No network or client identifiers.
  return "OSU1 " + JSON.stringify(record.parse(data));
}
export function readReceipt(line: string) {
  if (line.length > 900 || !line.startsWith("OSU1 "))
    throw new Error("Expected OSU1");
  return record.parse(JSON.parse(line.slice(5)));
}
export function byMethod(
  row: Pick<Receipt, "group" | "attempts">,
  method: Method,
) {
  return row.attempts[order(row.group).findIndex((t) => t.method === method)];
}
export const success = (a: Attempt) => !a.skipped && a.amountOK && a.approvalOK;
export function median(nums: number[]) {
  const sorted = nums.slice().sort((a, b) => a - b);
  return sorted.length
    ? (sorted[Math.floor((sorted.length - 1) / 2)] +
        sorted[Math.floor(sorted.length / 2)]) /
        2
    : null;
}
export function summarize(input: string) {
  const rows: Receipt[] = [];
  let invalid = 0,
    practice = 0,
    duplicates = 0;
  const ids = new Set<string>();
  for (const line of input.split(/\r?\n/)) {
    if (!line.trim()) continue;
    try {
      const r = readReceipt(line.trim());
      if (r.mode !== "invited") {
        practice++;
        continue;
      }
      if (ids.has(r.id)) {
        duplicates++;
        continue;
      }
      ids.add(r.id);
      rows.push(r);
    } catch {
      invalid++;
    }
  }
  const fixed = rows.filter((r) => r.frequency !== "other");
  const eligible = fixed.filter((r) => r.frequency === "often");
  const app = (r: Receipt) => byMethod(r, "app");
  const self = (r: Receipt) => byMethod(r, "self");
  const pairs = eligible.filter(
    (r) =>
      success(app(r)) &&
      success(self(r)) &&
      !r.attempts.some((a) => a.interrupted),
  );
  const answered = eligible.filter((r) => !app(r).skipped);
  const onTime = eligible.filter(
    (r) =>
      success(app(r)) && app(r).elapsed <= secondsGoal && !app(r).interrupted,
  );
  // Include skips in the denominator. Keep trial requests apart from paid orders.
  const leads = eligible.filter((r) => r.choice === "request");
  return {
    invalid,
    practice,
    duplicates,
    returned: rows.length,
    fixed: fixed.length,
    noChanges: fixed.filter((r) => r.frequency === "none").length,
    once: fixed.filter((r) => r.frequency === "once").length,
    eligible: eligible.length,
    appCorrect: eligible.filter((r) => success(app(r))).length,
    manualCorrect: eligible.filter((r) => success(self(r))).length,
    skips: eligible.length - answered.length,
    unsafe: answered.filter((r) => !app(r).approvalOK).length,
    onTime: onTime.length,
    paired: pairs.length,
    medianDelta: median(pairs.map((r) => self(r).elapsed - app(r).elapsed)),
    leads: leads.length,
    interest: eligible.filter((r) => r.choice === "interested").length,
    choices: Object.fromEntries(
      offers.map((k) => [k, eligible.filter((r) => r.choice === k).length]),
    ),
    outcomes: Object.fromEntries(
      outcomes.map((k) => [k, fixed.filter((r) => r.outcome === k).length]),
    ),
    issues: Object.fromEntries(
      frictions.map((k) => [
        k,
        eligible.filter((r) => r.friction === k).length,
      ]),
    ),
    groups: [0, 1, 2, 3].map(
      (k) => eligible.filter((r) => r.group === k).length,
    ),
  };
}
export function economics(
  fee: number,
  minutes: number,
  hourly: number,
  acquisition: number,
  fixed: number,
) {
  if (
    [fee, minutes, hourly, acquisition, fixed].some(
      (n) => !Number.isFinite(n) || n < 0,
    )
  )
    throw new Error("Use non-negative numbers");
  const cents =
    Math.round(offer * 100) -
    Math.round(fee * 100) -
    Math.round((minutes / 60) * hourly * 100) -
    Math.round(acquisition * 100);
  return {
    contribution: cents / 100,
    breakEven: cents > 0 ? Math.ceil(Math.round(fixed * 100) / cents) : null,
  };
}
