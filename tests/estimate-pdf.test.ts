import test from "node:test";
import assert from "node:assert/strict";
import { PDFDocument } from "pdf-lib";
import { estimatePDF } from "../lib/estimatePdf";
import { proposal, quoteExample, samplePricing } from "../lib/estimate";
import { reviewProject } from "../lib/review";
import { suggestReply } from "../lib/followup";

async function quote() {
  const sample = quoteExample.en;
  const review = await reviewProject(
    { original: "Client portal", update: sample.asks.join(" "), files: [] },
    () => {},
    new AbortController().signal,
    false,
  );
  const reply = suggestReply(review.scope, sample.reply);
  return proposal(review, { reply, pricing: samplePricing("en") });
}
test("a one-item estimate omits deferred and private material", async () => {
  const p = await quote();
  assert.equal(p.included.length, 1);
  const pdf = await estimatePDF(p, "en", true);
  assert.equal(pdf.type, "application/pdf");
  const read = await PDFDocument.load(await pdf.arrayBuffer());
  assert.equal(read.getPageCount(), 1);
  assert.equal(read.getTitle(), "Change estimate");
  const { decodePDFRawStream, PDFRawStream } = await import("pdf-lib");
  const contents = read.context
    .enumerateIndirectObjects()
    .flatMap(([, obj]) =>
      obj instanceof PDFRawStream
        ? [Buffer.from(decodePDFRawStream(obj).decode()).toString("latin1")]
        : [],
    )
    .join("\n");
  const rendered = [...contents.matchAll(/<([a-f0-9]+)> Tj/gi)]
    .map((m) => Buffer.from(m[1], "hex").toString("latin1"))
    .join(" ");
  assert.match(rendered, /SAMPLE/);
  assert.match(rendered, /Admin CSV export/);
  assert.match(rendered, /\$200/);
  assert.doesNotMatch(rendered, /mobile|multilingual|go ahead|deadline|900/i);
});
test("PDF paginates long line items and refuses incomplete amounts", async () => {
  const p = await quote();
  p.included[0].item.title = "abc".repeat(1300);
  const pdf = await estimatePDF(p, "en");
  assert.ok(
    (await PDFDocument.load(await pdf.arrayBuffer())).getPageCount() > 1,
  );
  await assert.rejects(estimatePDF({ ...p, ready: false }, "en"), /Incomplete/);
});
