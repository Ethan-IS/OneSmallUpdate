import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const cases = JSON.parse(
  await readFile(
    new URL(
      process.argv.includes("--studio")
        ? "./scope-studio.json"
        : process.argv.includes("--reminders")
          ? "./scope-reminders.json"
          : process.argv.includes("--transfer")
            ? "./scope-transfer.json"
            : process.argv.includes("--check")
              ? "./scope-check.json"
              : "./scope-cases.json",
      import.meta.url,
    ),
    "utf8",
  ),
);
const url = process.env.TEST_URL ?? "http://127.0.0.1:4308/";
const browser = await chromium.launch({
  executablePath: process.env.TEST_SHELL,
});
const rows = [];
try {
  for (const mode of ["rules", "model"]) {
    const page = await browser.newPage();
    page.setDefaultTimeout(90000);
    const button = (name) => page.getByRole("button", { name, exact: true });
    if (mode === "rules")
      await page.route("**/models/**", (route) => route.abort());
    await page.goto(url);
    await button("View reply").waitFor();
    await button("Clear").click();
    for (const { language, brief, flag, skip } of cases) {
      const engines = new Set();
      await page.getByLabel("Original brief").fill(brief);
      for (const message of [...flag, ...skip]) {
        await page.getByLabel("Client update").fill(message);
        await button("Review changes").click();
        await button("View reply").waitFor();
        const engine = await page.locator(".engine").innerText();
        engines.add(engine);
        const detected =
          (await page.locator(".receipt-line p").first().innerText()) !==
          "No clear change found";
        rows.push({
          mode,
          language,
          message,
          expected: flag.includes(message),
          detected,
          engine,
        });
      }
      const modelName = language === "en" ? "MiniLM" : "Multilingual MiniLM";
      if (mode === "model")
        assert.ok(
          engines.has("On device · " + modelName),
          "Check that the local model loaded",
        );
      else assert.deepEqual([...engines], ["On device · Rules only"]);
    }
    await page.close();
  }
} finally {
  await browser.close();
}
if (process.argv.includes("--json")) {
  console.log(JSON.stringify(rows, null, 2));
} else {
  for (const mode of ["rules", "model"]) {
    for (const { language } of cases) {
      const subset = rows.filter(
        (r) => r.mode === mode && r.language === language,
      );
      const correct = subset.filter((r) => r.expected === r.detected);
      const missed = subset.filter((r) => r.expected && !r.detected);
      const extra = subset.filter((r) => !r.expected && r.detected);
      console.log(
        mode,
        language,
        "correct",
        correct.length + "/" + subset.length,
        "missed",
        missed.length,
        "false alarms",
        extra.length,
      );
      for (const r of [...missed, ...extra])
        console.log("  ", r.expected ? "miss" : "extra", r.message);
    }
  }
}
