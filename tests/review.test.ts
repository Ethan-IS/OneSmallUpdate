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

const compare = (message: string, brief: string = original) =>
  reviewProject(
    { original: brief, update: message, files: [] },
    () => {},
    new AbortController().signal,
  );

test("a courtesy or unchanged clause cannot hide an additional deliverable", async () => {
  for (const [message, expected] of [
    ["Keep the login unchanged, but add an admin export.", "admin export"],
    ["Thanks for the update, we also need a search filter.", "search filter"],
    [
      "기존 범위는 그대로 두고 관리자용 CSV 내보내기도 추가해 주세요.",
      "관리자용 CSV 내보내기",
    ],
    ["마감은 그대로 두고 검색도 추가해 주세요.", "검색"],
    ["기존 범위는 그대로 두고 CSV만 추가해 주세요.", "CSV"],
    ["Do not add chat, but add a search filter.", "search filter"],
  ]) {
    const { scope } = await compare(message);
    assert.equal(scope.length, 1, message);
    assert.ok(message.includes(scope[0].quote));
    assert.ok(
      scope[0].title.toLowerCase().includes(expected.toLowerCase()),
      scope[0].title,
    );
    assert.doesNotMatch(scope[0].quote, /그대로|unchanged|thanks|do not/i);
  }
});

test("negated additions, unchanged work and a repeated quantity are not new requests", async () => {
  for (const message of [
    "Do not add a search filter.",
    "로그인 기능은 추가하지 마세요.",
    "Keep the login unchanged.",
    "Build a search page for 2 users.",
  ]) {
    assert.deepEqual(
      (await compare(message, "Build a search page for 2 users.")).scope,
      [],
      message,
    );
  }
});

test("a changed quantity survives duplicate suppression", async () => {
  const report = await compare(
    "Build a search page for 5 users.",
    "Build a search page for 2 users.",
  );
  assert.match(responseDraft(report, "en"), /5 users/);
});

test("an incomplete time change blocks an old calendar and keeps its evidence", async () => {
  for (const message of [
    "Please deliver it tomorrow.",
    "The new deadline is 5pm.",
    "The deadline has been brought forward by a day.",
    "We have moved it to Monday.",
    "내일 납품해 주세요.",
    "납품은 금요일입니다.",
    "마감은 오후 5시예요.",
    "마감이 미뤄졌어요.",
    "Due Dec 18, 2026 at 17:00 UTC or tomorrow.",
  ]) {
    const report = await compare(message);
    assert.equal(report.timing.earliest, null, message);
    assert.ok(
      report.timing.dates.some((d) => d.time === null && d.quote === message),
    );
    assert.throws(() => calendar(report.timing, "en"));
    assert.match(responseDraft(report, "en"), /date, time and time zone/);
  }
});

test("unrelated commentary and confirmed no-change messages preserve the original time", () => {
  for (const message of [
    "Please deliver the CSV.",
    "The deadline remains unchanged.",
    "마감은 그대로 두고 검색도 추가해 주세요.",
    "See you tomorrow.",
    "Add a filter by name.",
  ]) {
    assert.equal(
      findTiming(original, message).earliest,
      Date.UTC(2026, 11, 18, 17),
      message,
    );
  }
});

test("a missing zone cannot be borrowed from another timestamp", () => {
  assert.equal(
    findTiming("", "Due 2026-12-17 12:00 UTC or 2026-12-18 14:00").earliest,
    null,
  );
  assert.equal(
    findTiming("", "마감은 한국 시간 2026년 12월 18일 14:00입니다.").earliest,
    Date.UTC(2026, 11, 18, 5),
  );
});

test("a citation, ambiguous identity, voided or non-final copy cannot supply a missing form", async () => {
  for (const text of [
    "Form code INV-28 v1\nPlease refer to OPS-14 v2",
    "See also OPS-14 v2",
    "Form ID INV-28 v1\nForm ID OPS-14 v2",
    "OPS-14 v2 - VOID",
    "Form code OPS-14 v2\nStatus: SUPERSEDED",
    "양식번호 OPS-14 v2 (폐기본)",
    "Form code OPS-14 v2beta",
  ]) {
    const check = inspectFiles("Use OPS-14 v2", "", [file("final.pdf", text)]);
    assert.equal(check.ready, false, text);
    assert.notEqual(check.items[0].status, "match");
    await assert.rejects(makeArchive(check));
  }
});

test("only the matching form goes into the ZIP even if another PDF cites its ID", async () => {
  const check = inspectFiles(
    "Submit OPS-14 v2.",
    "Due 2026-12-15 14:00 UTC-05:00.",
    [
      file("invoice.pdf", "Form code INV-28 v1\nPlease refer to OPS-14 v2"),
      file("actual.pdf", "양식 번호: OPS-14 v2\nSee also QA-07 v1"),
    ],
  );
  assert.deepEqual(
    check.requirements.map((r) => r.code),
    ["OPS-14"],
  );
  assert.deepEqual(
    check.items.map((i) => i.status),
    ["unverified", "match"],
  );
  const zip = await JSZip.loadAsync(
    await (await makeArchive(check)).arrayBuffer(),
  );
  assert.deepEqual(Object.keys(zip.files), ["OPS-14_v2.pdf"]);
  assert.match(await zip.file("OPS-14_v2.pdf")!.async("text"), /양식 번호/);
});

test("explicit replacements have direction, alternatives stay unresolved", () => {
  for (const message of [
    "Replace OPS-14 v1 with OPS-14 v2.",
    "Use OPS-14 v2 instead of OPS-14 v1.",
    "OPS-14 v1 → OPS-14 v2",
    "OPS-14 v1 대신 OPS-14 v2를 제출해 주세요.",
  ]) {
    const check = inspectFiles("Use OPS-14 v1.", message, pdfs);
    assert.equal(check.ready, true, message);
    assert.equal(check.requirements[0].version, "2");
    assert.equal(check.items[1].status, "match");
  }
  assert.equal(
    inspectFiles("", "Use OPS-14 v1 or OPS-14 v2.", pdfs).ready,
    false,
  );
});

test("an unconfirmed wish stays a question and can be omitted without losing timing or file issues", async () => {
  const item = await compare(
    "We'd love to receive an email each week. Please deliver tomorrow.",
  );
  assert.equal(item.scope.length, 1);
  assert.equal(item.scope[0].kind, "verify");
  const draft = responseDraft(item, "en");
  assert.match(draft, /idea for later/);
  assert.match(draft, /email each week/);
  assert.doesNotMatch(draft, /extra time and cost/);
  const omit = responseDraft(item, "en", { excluded: [item.scope[0].quote] });
  assert.doesNotMatch(omit, /email each week|agreed scope/);
  assert.match(omit, /tomorrow/);
  assert.match(omit, /OPS-14/);
  assert.equal(item.scope.length, 1);
});
test("excluding one scope item cannot silently exclude a second request", async () => {
  const item = await compare("Please add a calendar. Please add a CSV export.");
  assert.equal(item.scope.length, 2);
  const draft = responseDraft(item, "en", { excluded: [item.scope[0].quote] });
  assert.doesNotMatch(draft, /calendar/i);
  assert.match(draft, /CSV export/);
  assert.match(draft, /extra time and cost/);
});

test("the reviewer can ask about a missed line without inventing a requirement", async () => {
  const line = "프런트에서 투숙객 명찰도 출력되나요?";
  const report = await compare(line);
  assert.deepEqual(report.otherLines, [line]);
  assert.ok(!responseDraft(report, "ko").includes(line));
  const draft = responseDraft(report, "ko", {
    added: [line, "unrelated to the update"],
  });
  assert.ok(draft.includes(line));
  assert.match(draft, /이번 납품에 포함할까요/);
  assert.doesNotMatch(draft, /unrelated|일정과 비용/);
  assert.deepEqual(report.scope, []);
});
