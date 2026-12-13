import type { Locale } from "./base";
import type { Change, Review, ReplyEdits } from "./review";

export type Currency = "USD" | "KRW";
export type Decision = "keep" | "defer" | "pending";
export type Resolution = {
  decision: Decision;
  evidence: string;
  semantic?: boolean;
  carried?: boolean;
};
export type FollowUp = {
  previous?: FollowUp;
  text: string;
  decisions: Map<string, Resolution>;
  useDeadline: boolean;
  useForms: boolean;
};
export type Pricing = {
  currency: Currency;
  rate: string;
  hours: Map<string, string>;
  sample?: boolean;
};
export type Deal = { pricing?: Pricing; reply?: FollowUp };
export const emptyPricing = (locale: Locale): Pricing => ({
  currency: locale === "en" ? "USD" : "KRW",
  rate: "",
  hours: new Map(),
});

export const quoteExample = {
  en: {
    asks: [
      "Please add an admin CSV export.",
      "Add multilingual support.",
      "Add a mobile layout.",
    ],
    update: "Portal deadline Dec 18, 2026 at 16:00 UTC. Use OPS-14 v2.",
    reply:
      "Go ahead with the CSV export. Postpone multilingual support. Skip the mobile layout for now. Final deadline Dec 18, 2026 at 16:00 UTC.",
    rate: "50",
  },
  ko: {
    asks: [
      "관리자용 CSV 내보내기를 추가해 주세요.",
      "다국어 지원도 추가해 주세요.",
      "모바일 화면도 추가해 주세요.",
    ],
    update: "마감은 2026년 12월 19일 01:00 KST입니다. OPS-14 v2를 써주세요.",
    reply:
      "CSV 내보내기는 진행해 주세요. 다국어 지원은 보류합니다. 모바일 화면은 다음에 해요. 최종 마감은 2026년 12월 19일 01:00 KST입니다.",
    rate: "50000",
  },
} as const;
export function samplePricing(locale: Locale): Pricing {
  const sample = quoteExample[locale];
  return {
    ...emptyPricing(locale),
    rate: sample.rate,
    sample: true,
    hours: new Map(sample.asks.map((quote, i) => [quote, ["4", "8", "6"][i]])),
  };
}

// Keep money in minor units. Hours use hundredths, with one half-up rounding per line.
function scaledValue(value: string, decimals: number, max: number) {
  const raw = value.trim();
  const parts = raw.split(".");
  if (!/^\d+(?:\.\d+)?$/.test(raw) || (parts[1]?.length ?? 0) > decimals)
    return null;
  const scaled = Number(parts[0] + (parts[1] ?? "").padEnd(decimals, "0"));
  return Number.isSafeInteger(scaled) &&
    scaled > 0 &&
    scaled <= max * 10 ** decimals
    ? scaled
    : null;
}
export const parseHours = (input: string) => scaledValue(input, 2, 9999);
export const parseRate = (input: string, currency: Currency) =>
  scaledValue(
    input,
    currency === "KRW" ? 0 : 2,
    currency === "KRW" ? 999999999 : 999999,
  );
export function money(minor: number, currency: Currency) {
  return new Intl.NumberFormat(currency === "USD" ? "en-US" : "ko-KR", {
    style: "currency",
    currency,
    minimumFractionDigits: currency === "USD" && minor % 100 ? 2 : 0,
  }).format(minor / (currency === "USD" ? 100 : 1));
}
export function duration(hundredths: number, locale: Locale) {
  return hundredths / 100 + (locale === "en" ? "h" : "시간");
}

export function lineItems(review: Review, edits: ReplyEdits = {}): Change[] {
  return [
    ...review.scope.filter((item) => !edits.excluded?.includes(item.quote)),
    ...review.otherLines
      .filter((line) => edits.added?.includes(line))
      .map((quote) => ({
        quote,
        title: quote,
        kind: "verify" as const,
        semantic: false,
        basis: "",
      })),
  ];
}

export function proposal(review: Review, deal: Deal, edits: ReplyEdits = {}) {
  const { pricing, reply } = deal;
  const currency = pricing?.currency ?? "USD";
  const rate = pricing ? parseRate(pricing.rate, currency) : null;
  const rows = lineItems(review, edits).map((item) => {
    const decision = reply?.decisions.get(item.quote)?.decision ?? "pending";
    const raw = pricing?.hours.get(item.quote) ?? "";
    const hours = parseHours(raw);
    const eligible = item.kind !== "remove";
    const active =
      eligible &&
      (reply ? decision === "keep" : item.kind === "request" || !!raw);
    const cost =
      hours !== null && rate !== null
        ? Number((BigInt(rate) * BigInt(hours) + 50n) / 100n)
        : null;
    return { item, decision, hours, cost, active, eligible };
  });
  const included = rows.filter((row) => row.active);
  const ready =
    included.length > 0 &&
    included.every((row) => row.cost !== null && row.cost > 0);
  return {
    currency,
    rate,
    rows,
    included,
    ready,
    total: ready ? included.reduce((sum, row) => sum + row.cost!, 0) : null,
    hours: ready ? included.reduce((sum, row) => sum + row.hours!, 0) : null,
  };
}
export type Proposal = ReturnType<typeof proposal>;

export function estimateText(p: Proposal, locale: Locale) {
  if (!p.ready || p.total === null || p.hours === null || p.rate === null)
    return "";
  const en = locale === "en";
  const amount = (value: number) => money(value, p.currency);
  return [
    (en ? "Proposed extras at " : "추가 작업 견적 · 시간당 ") +
      amount(p.rate) +
      (en ? "/hour" : ""),
    ...p.included.map(
      (row) =>
        "• " +
        row.item.title +
        " — " +
        duration(row.hours!, locale) +
        " · " +
        amount(row.cost!),
    ),
    (en ? "Estimated total " : "합계 ") +
      duration(p.hours, locale) +
      " · " +
      amount(p.total),
    en
      ? "Please confirm the additional fee before I start."
      : "작업을 시작하기 전에 추가 비용에 동의하시는지 확인 부탁드립니다.",
  ].join("\n");
}
