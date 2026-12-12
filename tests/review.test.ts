import test from "node:test";
import assert from "node:assert/strict";
import { findTiming, calendar } from "../lib/deadline";
import { inspectFiles, makeArchive } from "../lib/documents";
import { examples, type Attachment } from "../lib/base";
import { reviewProject, responseDraft, checkCount } from "../lib/review";
import JSZip from "jszip";

const file = (name: string, text: string): Attachment => ({
  id: name,
  file: new File([text], name),
  text,
  pages: 1,
});
const { original, update } = examples.en;
const pdfs = [
  file("final.pdf", "OPS-14 v1"),
  file("draft.pdf", "OPS-14 v2"),
  file("QA.pdf", "QA-07 v1"),
];

test("two zones, same instant", () => {
  const item = findTiming(
    "Due Dec 18, 2026 at 16:00 UTC.",
    "마감은 2026년 12월 19일 01:00 KST입니다.",
  );
  assert.equal(item.difference, 0);
  assert.equal(item.earliest, Date.UTC(2026, 11, 18, 16));
  assert.equal(item.dates.length, 2);
});
test("different deadlines retain both quotes and schedule the earlier instant", () => {
  for (const input of Object.values(examples)) {
    const timing = findTiming(input.original, input.update);
    assert.equal(timing.difference, 3600000);
    assert.equal(timing.dates[1].source, "update");
    const output = calendar(timing, "ko");
    assert.match(output, /DTSTART:20261218T160000Z\r\n/);
    assert.match(output, /TRIGGER:-PT1H/);
    assert.ok(
      output.split("\r\n").every((line) => Buffer.byteLength(line) <= 75),
    );
  }
});
test("missing year, invalid or relative deadlines never become confirmed reminders", () => {
  for (const date of [
    "Deadline 2026-12-18 16:00",
    "Due Dec 18 at 16:00 UTC",
    "Due Feb 30, 2026 at 17:00 UTC",
    "Move the deadline one day earlier.",
    "납기를 하루 당겨 주세요.",
  ]) {
    const timing = findTiming(original, date);
    assert.equal(timing.earliest, null, date);
    assert.throws(() => calendar(timing, "en"));
  }
});
test("an explicit UTC offset and an ISO timestamp are normalized", () => {
  assert.equal(
    findTiming(
      "Due 2026-12-18 16:00 UTC+09:00",
      "Deadline 2026-12-18T07:00:00Z",
    ).difference,
    0,
  );
});
test("the latest edition wins even if its name says draft", async () => {
  const result = inspectFiles(original, update, pdfs);
  assert.deepEqual(
    result.items.map((i) => i.status),
    ["outdated", "match", "match"],
  );
  assert.equal(result.ready, true);
  const archive = await JSZip.loadAsync(
    await (await makeArchive(result)).arrayBuffer(),
  );
  assert.deepEqual(Object.keys(archive.files), [
    "OPS-14_v2.pdf",
    "QA-07_v1.pdf",
  ]);
  assert.equal(await archive.file("OPS-14_v2.pdf")!.async("text"), "OPS-14 v2");
});
test("missing, duplicate, unverified and conflicting documents block export", async () => {
  for (const docs of [
    [],
    pdfs.slice(1, 2),
    [...pdfs, pdfs[1]],
    [...pdfs, { ...pdfs[1], issue: "locked" as const }],
    [file("x.pdf", "OPS-14 v1 OPS-14 v2"), pdfs[2]],
  ]) {
    const check = inspectFiles(original, update, docs);
    assert.equal(check.ready, false);
    await assert.rejects(makeArchive(check));
  }
  assert.equal(
    inspectFiles("No form specified", "Please review", pdfs).ready,
    false,
  );
});
test("model-independent recovery keeps changes, evidence and the reply usable", async () => {
  const report = await reviewProject(
    { original, update, files: pdfs },
    () => {},
    new AbortController().signal,
  );
  assert.equal(report.scope[0].title, "Admin CSV export");
  assert.ok(original.includes(report.scope[0].basis));
  assert.equal(checkCount(report), 3);
  assert.match(responseDraft(report, "en"), /Admin CSV export/);
});
test("a cancelled analysis never publishes stale output", async () => {
  const signal = AbortSignal.abort();
  await assert.rejects(
    reviewProject({ original, update, files: pdfs }, () => {}, signal),
  );
});
