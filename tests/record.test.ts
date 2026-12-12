import test from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { decisionRecord } from "../lib/record";
import { reviewProject, responseDraft } from "../lib/review";
import { samplePricing, quoteExample } from "../lib/estimate";
import { suggestReply, applyReply } from "../lib/followup";
import { examples, type Project } from "../lib/base";

const reportFor = (project: Project) =>
  reviewProject(project, () => {}, new AbortController().signal, false);
const pdf = (name: string, text: string) => ({
  id: name,
  file: new File([text], name),
  text,
  pages: 1,
});
const sample = quoteExample.en;
const project: Project = {
  original: examples.en.original,
  update: [...sample.asks, sample.update].join(" "),
  files: [
    pdf("final.pdf", "OPS-14 v1"),
    pdf("draft.pdf", "OPS-14 v2"),
    pdf("test.pdf", "QA-07 v1"),
  ],
};
test("record reconciles a revised quote, source evidence and delivery bytes", async () => {
  const before = await reportFor(project);
  const reply = suggestReply(before.scope, sample.reply);
  const result = await decisionRecord(
    before,
    applyReply(before, project, reply),
    {},
    { pricing: samplePricing("en"), reply },
  );
  assert.equal(result.estimate.deferredHours, 14);
  assert.equal(result.estimate.preReviewMinor, 90000);
  assert.equal(result.estimate.currentMinor, 20000);
  assert.equal(result.estimate.requiresPriceConfirmation, true);
  assert.equal(result.selected.filter((r) => r.priced).length, 1);
  assert.equal(
    result.selected[0].clientEvidence,
    "Go ahead with the CSV export.",
  );
  assert.equal(result.documents.files[0].sha256, null);
  assert.equal(
    result.documents.files[1].sha256,
    createHash("sha256").update("OPS-14 v2").digest("hex"),
  );
  assert.equal(result.deadline.current.sources[0].source, "reply");
  assert.equal(result.deadline.initial.sources.length, 2);
});
test("a missing form prevents every export claim in a private record", async () => {
  const before = await reportFor({
    ...project,
    files: project.files.slice(1, 2),
  });
  const result = await decisionRecord(before, before, {}, {});
  assert.equal(result.documents.ready, false);
  assert.deepEqual(result.documents.missing, ["QA-07 v1"]);
  assert.ok(
    result.documents.files.every(
      (f) => f.sha256 === null && f.deliveryName === null,
    ),
  );
  assert.equal(result.estimate.currentMinor, null);
  assert.equal(result.estimate.deferredHours, null);
});
test("a filter cannot make an unflagged source line inaccessible", async () => {
  const update = "A reminder the day before would be useful.";
  const before = await reportFor({ ...project, update });
  assert.deepEqual(before.otherLines, [update]);
  const draft = responseDraft(before, "en", { added: [update] });
  assert.ok(draft.includes(update));
  assert.doesNotMatch(draft, /extra time and cost/);
});
test("a recurring communication request and a courtesy sentence have different outcomes", async () => {
  const update =
    "매주 월요일에 요약 메일을 받았으면 해요. 자료는 잘 받으셨어요?";
  const before = await reportFor({ ...project, update });
  assert.equal(before.scope.length, 1);
  assert.equal(before.scope[0].kind, "verify");
  assert.match(before.scope[0].quote, /월요일/);
});
