import { replyHistory } from "./followup";
import type { Deal } from "./estimate";
import { proposal } from "./estimate";
import type { Review, ReplyEdits } from "./review";
import type { Timing } from "./deadline";

export function comparison(
  original: Review,
  review: Review,
  edits: ReplyEdits,
  deal: Deal,
) {
  const proposed = proposal(original, { pricing: deal.pricing }, edits);
  const current = proposal(review, deal, edits);
  const rules = new Set(review.rulesScope.map((item) => item.quote));
  const withModel = new Set(review.scope.map((item) => item.quote));
  const added = review.scope.filter((item) => !rules.has(item.quote));
  const omitted = review.rulesScope.filter(
    (item) => !withModel.has(item.quote),
  );
  const deferred = current.rows.filter(
    (row) =>
      row.eligible &&
      row.decision === "defer" &&
      proposed.included.some((prev) => prev.item.quote === row.item.quote),
  );
  const hoursOnHold =
    deferred.length && deferred.every((row) => row.hours !== null)
      ? deferred.reduce((sum, row) => sum + row.hours!, 0)
      : null;
  return { proposed, current, added, omitted, hoursOnHold };
}
const iso = (t: number | null) =>
  t === null ? null : new Date(t).toISOString();
const times = (t: Timing) => ({
  reminderUTC: iso(t.earliest),
  unresolved: t.uncertain,
  sources: t.dates.map((d) => ({
    source: d.source,
    quote: d.quote,
    utc: iso(d.time),
  })),
});
async function digest(file: File) {
  const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
  return Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

// This record is only created on explicit download. It stays out of the
// client-facing ZIP. A content hash identifies bytes, not a valid signature.
export async function decisionRecord(
  original: Review,
  review: Review,
  edits: ReplyEdits,
  deal: Deal,
) {
  const { proposed, current, added, omitted, hoursOnHold } = comparison(
    original,
    review,
    edits,
    deal,
  );
  const rows = current.rows.map((row) => ({
    request: row.item.quote,
    relatedBrief: row.item.basis || null,
    classification: row.item.kind,
    decision: row.decision,
    clientEvidence: deal.reply?.decisions.get(row.item.quote)?.evidence || null,
    carriedFromEarlierReply: !!deal.reply?.decisions.get(row.item.quote)
      ?.carried,
    semanticMatch: deal.reply?.decisions.get(row.item.quote)?.semantic ?? false,
    priced: current.ready && row.active,
    hours: row.hours === null ? null : row.hours / 100,
    amountMinor: current.ready && row.active ? row.cost : null,
  }));
  const files = [];
  for (const item of review.files.items) {
    const included = review.files.ready && item.status === "match";
    files.push({
      name: item.file.file.name,
      ocrChecked: !!item.file.ocr,
      evidence: item.evidence,
      status: item.status,
      deliveryName: included ? item.outputName : null,
      sha256: included ? await digest(item.file.file) : null,
    });
  }
  return {
    format: "One Small Update / review v1",
    generatedAt: new Date().toISOString(),
    samplePrices: !!deal.pricing?.sample,
    model: review.engine,
    compared: review.compared,
    truncated: review.truncated,
    rulesOnly: review.rulesScope.map((i) => i.quote),
    detected: review.scope.map((i) => i.quote),
    modelOnly: added.map((i) => i.quote),
    rulesOnlyDifferences: omitted.map((i) => i.quote),
    selected: rows,
    revisions: replyHistory(deal.reply).map((reply, index) => ({
      revision: index + 1,
      updatesDeadline: reply.useDeadline,
      updatesForms: reply.useForms,
      decisions: [...reply.decisions].map(([request, resolution]) => ({
        request,
        decision: resolution.decision,
        carried: !!resolution.carried,
        evidence: resolution.evidence || null,
      })),
    })),
    manualReplyEdited: edits.text !== undefined,
    estimate: {
      currency: deal.pricing ? current.currency : null,
      unit: current.currency === "USD" ? "cents" : "won",
      hourlyRateMinor: current.rate,
      preReviewMinor: proposed.total,
      currentMinor: current.total,
      deferredHours: hoursOnHold === null ? null : hoursOnHold / 100,
      requiresPriceConfirmation: current.ready,
    },
    deadline: {
      initial: times(original.timing),
      current: times(review.timing),
    },
    documents: {
      ready: review.files.ready,
      required: review.files.requirements,
      missing: review.files.missing,
      conflicting: review.files.ambiguous,
      files,
    },
  };
}
