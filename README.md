# One Small Update

A freelancer gets three "tiny" changes on delivery day. At the sample rate they add up to **18 hours and $900**. The client wants only the four-hour export now. What should the freelancer quote, when should they check delivery, and which PDFs should they send?

**[Try the $900 case](https://innosquadcorp.github.io/OneSmallUpdate/?demo=quote)** · [Try an indirect request](https://innosquadcorp.github.io/OneSmallUpdate/?demo=indirect) · [한국어 데모](https://innosquadcorp.github.io/OneSmallUpdate/?demo=quote&lang=ko)

In the first demo, select **Client reply → Try sample reply → Apply decisions**. The receipt changes to $200, with 14 hours on hold. **Review evidence** compares the model with rules on that same input and lets you save the decision record. All prices, rates and project messages are fictional. A freelancer entering their own project supplies the hours and rate.

Agent Stack 48 · Specialized AI Agents · InnoSquadSolo48

## Run the example

The [basic example](https://innosquadcorp.github.io/OneSmallUpdate/) opens a fictional client project and reads three real PDFs. Review the three lines on the change receipt.

1. **Scope**. Open the reply to compare the new admin CSV export with the original work. Check which requests belong in the reply, edit it and copy it. Edits survive closing the panel. Changing the inputs or attachments resets them.
2. **Deadline**. The client says 17:00 UTC and the portal says 16:00 UTC on December 18, 2026. Compare the two sources in Seoul time. Download an iCalendar event at the earlier time with an alert one hour before.
3. **Files**. The file named `FINAL_final.pdf` carries OPS-14 v1. The new instructions require v2. Inspect the evidence and download a ZIP containing the revised handoff and the test report. The original PDF bytes are preserved.

For a failure case, remove `draft_02.pdf` and run **Review changes**. The receipt points out the missing edition and blocks ZIP creation. Use **Load example** to restore the inputs, or clear them to try your own. The EN and KO controls switch languages.

## Try the $900 update

Click **Try a $900 update** below the sample files. The fictional client adds an admin CSV export, multilingual support and a mobile layout. The example has 4, 8 and 6 extra hours at $50 per hour. The Korean example uses ₩50,000 per hour.

1. Open **Edit estimate** to change the hours and rate. Download an itemized text estimate or use it in your reply. A new project starts without prices. USD is rounded to cents per line and KRW to whole won. The estimate includes only selected work. Removals carry no fee.
2. Open **Client reply** and select **Try sample reply**. Compare the client's sentences with each proposed decision. You can override any of them. The proposed price falls from $900 to $200 when just the CSV export proceeds.
3. Click **Apply decisions**. Only work marked **Proceed** enters the revised estimate. Pending items become questions and deferred requests are listed separately. The draft still asks for price approval. Any previously edited text is kept for review before you copy it.
4. Reopen **Client reply** to undo the review or replace it with a newer response. This is a single follow-up review. A selected, unambiguous deadline can replace the earlier times. A partial or conflicting new time puts the calendar on hold. Updated form IDs can invalidate the ZIP.

The first pass matches explicit wording to individual work items. With MiniLM active, the follow-up review can also surface paraphrases such as “Please postpone the smartphone version” for a mobile layout. Semantic matches start at **Ask first**. Review unmatched sentences for new work and add it to the original update before estimating. No payment, email or calendar service is connected.

## Try a harder case

In the example, replace the client update with the following text and review again.

> Keep the login unchanged, but add an admin export. It would be great if this worked offline. Please deliver it tomorrow. Replace OPS-14 v1 with OPS-14 v2.

The reply separates the export from a possible offline requirement. Try deselecting the latter and check the wording before copying. A partial deadline blocks the calendar even though the original brief has an exact time. The file check follows the direction of the replacement and keeps the test report.

If a potential request is missing, open **Other lines to review** in the reply. Select a sentence to ask about it without committing to extra work. This includes the original sentences left out by the timing and form filters, up to 48 lines. Manually selected questions do not count as automatic detections.

## How the review works

This is a browser-based review agent built with Next.js, React and TypeScript. There are three tools behind the receipt.

- For English requests, an available Chrome Gemini Nano session selects new requests and related source sentences using constrained JSON. The app validates those indices and uses the original quotes. On other browsers, it runs quantized MiniLM sentence embeddings with ONNX Runtime Web. Korean input selects the multilingual encoder. A linear classifier trained on 144 fictional examples scores indirect requests. Sentence similarity links them to the brief. Only a potential change is inferred. The reviewer must confirm intent before a fee can be assigned. A rules-only path is labeled on the receipt when the model cannot run.
- The time tool parses explicit dates and offsets, compares UTC instants, and renders both source times in Korea Standard Time. If a year, time or zone is missing, resolve it before exporting. The calendar is a reminder to check the deadline.
- PDF.js reads searchable text in a worker. A requirement uses a code such as `OPS-14 v2`. The later explicit revision wins for the same ID. In the PDF, put the identifier in a labelled field such as `Form code OPS-14 v2` or on its own line as a heading. A passing citation in a paragraph cannot identify the document. The packing tool rejects duplicate matches, skips obsolete versions and builds a ZIP with JSZip. Missing evidence, unreadable PDFs and conflicting versions prevent export.

The app downloads static assets from its own origin. Project text, PDF contents and generated files stay in browser memory until the page is closed or reset. The user decides whether to copy a reply or download a file.

## Check the evidence

Open **Review evidence** after each review. The app computes the rules comparison on the same candidates used by the active model. It shows differences explicitly, including when the two methods agree. In rules-only mode it does not invent a model result.

**Save review record** creates a private JSON file with source quotes, selected items, follow-up evidence, amounts in cents or won, initial and current timestamps, form checks and SHA-256 hashes of the PDFs eligible for delivery. Hashes let you compare the files with the originals. They cannot attest to a signature. This record can include confidential material and stays separate from the client ZIP.

## Run locally

Use Node 22.14 or later and npm.

```sh
npm ci
npm run dev
```

Open <http://localhost:3000>. The first build fetches pinned model revisions from Hugging Face, verifies the weights with SHA-256, then stages browser assets under `public/`. Expect roughly 212 MB of static output, including the on-demand OCR assets. For the built-in demo, MiniLM can load while the browser reads the PDFs. Select **Continue with rules only** to finish without waiting for the model. The app reuses model sessions and ships the fitted classifier weights. There is no inference pass over training examples at startup. English MiniLM and the runtime use about 37 MB. The multilingual model and runtime use about 150 MB.

```sh
npm test
npm run check
npm run build
npm run preview
```

Open <http://localhost:4308> for the production preview. To host beneath a subpath, set `NEXT_PUBLIC_BASE_PATH=/OneSmallUpdate` when building. Serve the contents of `out/` at that path and preserve `_next/`.

## Measure what the model adds

With the production preview running, open a second terminal and run the following commands. Playwright is a development dependency. The comparison uses the bundled Chromium headless shell and can also use a local Chromium path supplied via `TEST_SHELL`.

```sh
npx playwright install chromium --only-shell
npm run test:browser
npm run compare
npm run compare -- --check
npm run compare -- --transfer
```

The comparison submits the same fictional messages twice. The rules run blocks model assets. The other run checks that English MiniLM and multilingual MiniLM loaded for their respective inputs. The metric covers a single decision per message, whether the receipt flags a scope change. Selecting a sentence manually adds no credit. For individual predictions use `node tests/compare-scope.mjs --transfer --json`.

| Fictional messages | Rules correct | Rules + MiniLM correct | Requests missed with model | False alarms with model |
| --- | ---: | ---: | ---: | ---: |
| Client portal, development | 28/32 | 32/32 | 0/16 | 0/16 |
| Booking site, regression | 25/32 | 32/32 | 0/16 | 0/16 |
| Volunteer portal and craft store, separate check | 31/48 | 47/48 | 1/24 | 0/24 |

The first two sets informed development. The third contains 24 English and 24 Korean messages, written and frozen before the new classifier was fitted. In that set, rules found 7 of the 24 possible requests. MiniLM and rules together found 23. Both left all 24 routine messages alone. These are small, author-labelled examples, not measurements of real client outcomes. This comparison evaluates scope flags only. It does not evaluate Gemini Nano, price approvals, calendar parsing or document matching.

The miss matters. A client saying “It would be brilliant if the system sent a reminder the night before” can be mistaken for a scheduling instruction. The reviewer can select that sentence under **Other lines to review** to request clarification. This manual recovery receives no credit in the score.

### Reproduce the intent classifier

Run `npm run fit` to regenerate `lib/intent-heads.json` from [the training examples](scripts/intent-examples.json). The offline fitter uses the same tokenizer, mean pooling and L2 normalization as the app. It trains a separate regularized logistic classifier on 36 request and 36 routine messages per language. The [transfer set](tests/scope-transfer.json) and both regression sets are excluded. Model margins route candidates for human review and are not shown as confidence percentages. The full 48-message file has SHA-256 `28ed63c6dd3c672c6a26448235791c054096a8659aa237bcf9142f24bfc028f8`.

## Limits

Use up to five PDFs, each up to 10 MB and 40 pages. For a file with no extractable text, choose **OCR**. Tesseract.js runs locally with English and Korean data fetched from the same origin. When a labelled form prefix contains digits, a second English pass may suggest an alternative if the line, number and revision agree. Both readings are shown. Check the extracted text against the original, correct recognition errors and explicitly confirm the form identity before reviewing again. The original PDF bytes go into the ZIP. Files with mixed text and images use the existing text layer. Low-quality scans, partially scanned pages and complex layouts need manual verification. Use explicit form identifiers and versions in the text. A code match cannot establish that signatures or fields are complete. The app flags potential scope changes for human review. The comparison uses up to 32 original and 24 follow-up sentences, with a warning if truncated. Explicit dates with time zones work best. The app supports Korean and English, and works in one tab. A refresh clears the project.

## Credits

Application code and the fictional example files are under the [MIT license](LICENSE). Model files, fonts and dependencies retain their original licenses. Quantized ONNX weights from [all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2) and [paraphrase-multilingual-MiniLM-L12-v2](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2) are based on the [English](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) and [multilingual](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2) Sentence Transformers models. Tesseract.js and its OCR engine and language files retain their respective licenses. The build includes license notices with the web assets.
