import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const browser = await chromium.launch({
  executablePath: process.env.TEST_SHELL,
});
try {
  const page = await browser.newPage();
  page.setDefaultTimeout(90000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const button = (name) => page.getByRole("button", { name, exact: true });
  const close = async () => {
    await page.keyboard.press("Escape");
    await page.getByRole("dialog").waitFor({ state: "detached" });
  };
  const draft = page.getByLabel("Reply draft");
  const include = page.getByRole("checkbox", { name: "Include in reply" });
  const submit = async (message) => {
    await page.getByLabel("Client update").fill(message);
    await button("Review changes").click();
    await button("View reply").waitFor();
  };

  await page.goto(process.env.TEST_URL ?? "http://127.0.0.1:4308/");
  await button("View reply").click();
  const sample = await draft.inputValue();
  assert.match(sample, /Admin CSV export/);
  await include.uncheck();
  assert.doesNotMatch(await draft.inputValue(), /CSV export/);
  assert.match(await draft.inputValue(), /conflicting delivery/);
  await draft.fill("My edited reply");
  assert.ok(await include.isDisabled());
  await close();
  await button("Get calendar").click();
  await close();
  await button("View reply").click();
  assert.equal(await draft.inputValue(), "My edited reply");
  await button("Restore original draft").click();
  assert.ok(!(await include.isChecked()));
  await include.check();
  assert.equal(await draft.inputValue(), sample);
  await draft.fill("Previous client's text");
  await close();

  await submit(
    "Keep the login unchanged, but add an admin export. It would be great if this worked offline. Please deliver it tomorrow. Replace OPS-14 v1 with OPS-14 v2.",
  );
  await button("Check details").click();
  assert.equal(await button("Download calendar (.ics)").count(), 0);
  await close();
  assert.ok(await button("Download ZIP").isVisible());
  await button("View reply").click();
  assert.equal(await include.count(), 2);
  const current = await draft.inputValue();
  assert.match(current, /Admin export/);
  assert.match(current, /offline/);
  assert.match(current, /tomorrow/);
  assert.doesNotMatch(current, /Previous client's text/);
  await include.last().uncheck();
  assert.doesNotMatch(await draft.inputValue(), /offline/);
  assert.match(await draft.inputValue(), /Admin export/);
  await close();

  await button("Load example").click();
  await button("Try a $900 update").click();
  await page.getByText("$900", { exact: true }).waitFor();
  await button("Edit estimate").click();
  await button("Use in reply").click();
  assert.match(await draft.inputValue(), /18h · \$900/);
  await draft.fill("My custom $900 estimate");
  await close();
  await button("Client reply").click();
  const mini = await page.locator(".engine").innerText();
  if (mini.endsWith("MiniLM")) {
    await page
      .getByLabel("Client’s latest message")
      .fill("Please postpone the smartphone version.");
    await button("Review reply").click();
    await page.getByText("Possible match · MiniLM").waitFor();
    assert.equal(
      await page.getByLabel("Decision for Mobile layout").inputValue(),
      "pending",
    );
  }
  await button("Try sample reply").click();
  await button("Apply decisions").click();
  await page.getByText("$200", { exact: true }).waitFor();
  await button("View reply").click();
  assert.equal(await draft.inputValue(), "My custom $900 estimate");
  assert.ok(await button("Copy reply").isDisabled());
  await button("Load updated draft").click();
  assert.match(await draft.inputValue(), /4h · \$200/);
  assert.doesNotMatch(await draft.inputValue(), /900/);
  await close();
  await button("Client reply").click();
  await page
    .getByLabel("Client’s latest message")
    .fill(
      "If approved, proceed with CSV. Please deliver tomorrow. Use OPS-14 v3.",
    );
  await button("Review reply").click();
  await button("Apply decisions").click();
  assert.equal(await button("Get calendar").count(), 0);
  assert.equal(await page.getByText("$200", { exact: true }).count(), 0);
  await page.getByText("Missing OPS-14 v3", { exact: true }).waitFor();
  await button("Client reply").click();
  await button("Undo reply review").click();
  await page.getByText("$200", { exact: true }).waitFor();
  await button("Client reply").click();
  await button("Undo reply review").click();
  await page.getByText("$900", { exact: true }).waitFor();

  await button("KO").click();
  await page.getByText("₩900,000", { exact: true }).waitFor();
  await button("고객 답변").click();
  for (const text of [
    "CSV는 진행 안 합니다.",
    "CSV는 승인 대기 중입니다.",
    "둘 다 진행해 주세요.",
    "마감은 추후 다시 알려드릴게요.",
  ]) {
    await page.getByLabel("고객의 최신 답변").fill(text);
    await button("답변 분석").click();
    await button("검토 결과 반영").waitFor();
    assert.equal(
      await page.locator(".sum-amount strong").innerText(),
      "—",
      text,
    );
  }
  await button("검토 결과 반영").click();
  assert.equal(await button("일정 받기").count(), 0);
  await button("회신 확인").click();
  const koreanReply = await page.getByLabel("회신 초안").inputValue();
  assert.match(koreanReply, /최종 납기일/);
  assert.doesNotMatch(koreanReply, /₩/);
  await close();

  const publicDemo = new URL(process.env.TEST_URL ?? "http://127.0.0.1:4308/");
  publicDemo.searchParams.set("demo", "quote");
  await page.goto(publicDemo.href);
  await page.getByText("$900", { exact: true }).waitFor();
  await page.setViewportSize({ width: 1366, height: 768 });
  await button("Try the client’s reply").click();
  const apply = button("Apply decisions");
  const rect = await apply.boundingBox();
  assert.ok(rect.y + rect.height < 768);
  await apply.click();
  const download = page.waitForEvent("download");
  await button("Download revised PDF").click();
  const pdf = await download;
  assert.equal(pdf.suggestedFilename(), "sample-estimate.pdf");
  assert.equal(
    (await readFile(await pdf.path())).subarray(0, 5).toString(),
    "%PDF-",
  );
  await button("Client reply").click();
  await page
    .getByLabel("Client’s latest message")
    .fill("The new deadline is Jan 15, 2027 at 16:00 UTC.");
  await button("Review reply").click();
  await apply.waitFor();
  assert.equal(await page.locator(".prior").count(), 3);
  assert.equal(await page.locator(".sum-amount strong").innerText(), "$200");
  await apply.click();
  await button("Review evidence").click();
  await page.getByText("14h of work placed on hold.").waitFor();
  const saved = page.waitForEvent("download");
  await button("Save review record").click();
  const record = JSON.parse(await readFile(await (await saved).path(), "utf8"));
  assert.equal(record.estimate.currentMinor, 20000);
  assert.equal(record.revisions.length, 2);
  assert.equal(record.deadline.current.reminderUTC, "2027-01-15T16:00:00.000Z");
  assert.equal(record.documents.files.filter((f) => f.sha256).length, 2);
  await close();
  await button("Try an indirect request").click();
  await button("Review evidence").click();
  await page.getByText("Only flagged with the model").waitFor();
  await button("Inspect source lines").click();
  assert.match(await draft.inputValue(), /offline/);
  assert.doesNotMatch(await draft.inputValue(), /\$/);
  await close();
  // The reviewer can finish with rules without waiting on model downloads.
  const slow = await browser.newPage();
  let release;
  const paused = new Promise((resolve) => {
    release = resolve;
  });
  await slow.route("**/models/**", async (route) => {
    await paused;
    await route.abort();
  });
  await slow.goto(publicDemo.href);
  await slow
    .getByText("18h · $900", { exact: true })
    .waitFor({ timeout: 5000 });
  await slow.getByRole("button", { name: "Continue with rules only" }).click();
  await slow.getByText("On device · Rules only").waitFor({ timeout: 3000 });
  release();
  await slow.close();
  // Simulate a fresh tab without the model, so the fallback is reproducible.
  const fallback = await browser.newPage({
    viewport: { width: 360, height: 760 },
  });
  fallback.on("pageerror", (error) => errors.push(error.message));
  await fallback.route("**/models/**", (route) => route.abort());
  await fallback.goto(process.env.TEST_URL ?? "http://127.0.0.1:4308/");
  const click = (name) =>
    fallback.getByRole("button", { name, exact: true }).click();
  await fallback.getByRole("button", { name: "View reply" }).waitFor();
  await click("Clear");
  const question = "프런트에서 투숙객 명찰도 출력되나요?";
  await fallback
    .getByLabel("Original brief")
    .fill(
      "예약 사이트에 객실 목록과 예약 신청서, 예약 완료 페이지를 만듭니다.",
    );
  await fallback.getByLabel("Client update").fill(question);
  await click("Review changes");
  await click("View reply");
  const line = fallback.getByRole("checkbox", { name: question });
  assert.ok(!(await line.isChecked()));
  await line.check();
  await fallback.keyboard.press("Escape");
  await click("View reply");
  const recovered = await fallback.getByLabel("Reply draft").inputValue();
  assert.ok(recovered.includes(question));
  assert.match(recovered, /idea for later/);
  assert.doesNotMatch(recovered, /extra time and cost/);
  assert.ok(
    await fallback.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Passed sample, edits, estimate, reply review, rollback, calendar guard, slow model and manual review.",
  );
} finally {
  await browser.close();
}
