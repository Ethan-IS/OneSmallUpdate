import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";

const base = process.env.TEST_URL ?? "http://127.0.0.1:4308/";
const output = process.env.PILOT_SHOTS;
if (output) await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.TEST_SHELL,
});
const errors = [];
try {
  const context = await browser.newContext({
    reducedMotion: "reduce",
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    const url = new URL(r.url());
    if (
      r.method() !== "GET" ||
      url.origin !== new URL(base).origin ||
      url.href.includes("OSU1") ||
      url.pathname.includes("/models/")
    )
      errors.push("Unexpected " + r.method() + " " + url.pathname);
  });
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push("HTTP " + r.status());
  });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const click = (name) => button(name).click();
  const pick = (name) => page.getByRole("radio", { name, exact: true }).check();
  async function see(name) {
    await page.evaluate(() => document.fonts.ready);
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      name,
    );
    if (output)
      await page.screenshot({
        path: output + "/" + name + ".png",
        fullPage: true,
        animations: "disabled",
      });
  }
  for (const lang of ["en", "ko"]) {
    const en = lang === "en";
    await page.setViewportSize({
      width: en ? 1366 : 390,
      height: en ? 768 : 844,
    });
    await page.goto(base + "pilot/?lang=" + lang);
    const enter = en ? "I was invited · start" : "초대받아 참여하기";
    await button(enter).waitFor();
    await see(lang + "-intro");
    await click(enter);
    await pick(
      en ? "Fixed fee, two or more requests" : "정액 외주에서 2번 이상",
    );
    await pick(en ? "Did it at no extra charge" : "추가 비용 없이 작업");
    await see(lang + "-background");
    await click(en ? "Continue" : "계속");
    for (let i = 0; i < 2; i++) {
      await click(en ? "Start task" : "과제 시작");
      const assisted = (await page.locator("h1").innerText()).includes(
        en ? "with the app" : "앱으로",
      );
      const portal = (await page.locator(".study-kicker").innerText())
        .toLowerCase()
        .includes(en ? "portal" : "포털");
      const expected = portal ? 500 : 400;
      if (assisted) {
        await click(en ? "Review client reply" : "고객 답변 검토");
        assert.ok(
          (await page.locator("#follow").getAttribute("readonly")) !== null,
        );
        await click(en ? "Apply decisions" : "검토 결과 반영");
        assert.equal(
          await page.locator(".study-total strong").innerText(),
          en ? "$" + expected : "₩" + expected + ",000",
        );
      }
      await page
        .locator(".study-input input")
        .fill(String(expected) + (en ? "" : ",000"));
      await pick(
        en ? "Ask the client to approve the fee" : "고객에게 금액 승인 요청",
      );
      await see(lang + (assisted ? "-app" : "-manual"));
      await click(en ? "Lock in answer" : "답변 확정");
    }
    await see(lang + "-price");
    await pick(en ? "No trouble" : "막히지 않았음");
    await pick(en ? "I’d stay on the free version" : "무료 버전만 사용");
    await click(en ? "See my results" : "결과 보기");
    const code = await page.locator(".study-code").inputValue();
    const parsed = JSON.parse(code.slice(5));
    assert.equal(parsed.mode, "invited");
    assert.ok(parsed.attempts.every((a) => a.amountOK && a.approvalOK));
    assert.equal(parsed.attempts.filter((a) => a.applied).length, 1);
    assert.doesNotMatch(code, /CSV|500000|내보내기|checkout|@/);
    await click(en ? "Copy my response" : "내 응답 복사");
    assert.equal(
      await page.evaluate(() => navigator.clipboard.readText()),
      code,
    );
    await page.goto(base + "pilot/report/?lang=" + lang);
    await page
      .getByRole("heading", {
        name: en ? "What changed?" : "체험 결과와 사업성",
      })
      .waitFor();
    await see(lang + "-report");
    await page.locator("textarea").fill([code, code, "invalid"].join("\n"));
    await page.getByRole("checkbox").check();
    await page
      .getByText(
        en ? "Participants in scope · 1 / 1" : "목표 고객에 해당 · 1 / 1",
      )
      .waitFor();
    await page.locator(".study-numbers input").nth(1).fill("24");
    await page
      .getByText(
        en ? "80 sales / month to break even" : "월 80건 판매 시 손익분기",
      )
      .waitFor();
    await page.reload();
    assert.equal(await page.locator("textarea").inputValue(), "");
    assert.equal(
      await page.evaluate(() => localStorage.length + sessionStorage.length),
      0,
    );
    await page.setViewportSize({ width: 320, height: 600 });
    await page.goto(base + "pilot/?lang=" + lang);
    await click(en ? "Just practice" : "혼자 연습하기");
    await pick(
      en ? "Fixed fee, no extra requests" : "정액 외주를 했지만 추가 요청 없음",
    );
    await click(en ? "Continue" : "계속");
    for (let i = 0; i < 2; i++) {
      await click(en ? "Start task" : "과제 시작");
      await see(lang + "-narrow-" + i);
      await click(en ? "I’m stuck · skip task" : "진행이 어려워 건너뛰기");
    }
    await page
      .getByRole("radio", { name: en ? "Skip question" : "답변 건너뛰기" })
      .first()
      .check();
    await page
      .getByRole("radio", { name: en ? "Skip question" : "답변 건너뛰기" })
      .last()
      .check();
    await click(en ? "See my results" : "결과 보기");
    assert.equal(await page.locator(".study-code").count(), 0);
    console.log(
      lang,
      "passed timed tasks, skips, practice isolation, local results and cost sensitivity",
    );
  }
  assert.deepEqual(errors, []);
  console.log("Browser simulations only. No human responses were collected.");
} finally {
  await browser.close();
}
