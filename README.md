# One Small Update

A client asks for “just a small update.” What changed in the brief, the deadline and the files you are about to send?

[Try the live demo](https://innosquadcorp.github.io/OneSmallUpdate/) · Agent Stack 48 · Specialized AI Agents · InnoSquadSolo48

## Run the example

The browser opens a fictional client project and reads three real PDFs. Review the three lines on the change receipt.

1. **Scope**. Open the reply to compare the new admin CSV export with the original work. Edit and copy the draft.
2. **Deadline**. The client says 17:00 UTC and the portal says 16:00 UTC on December 18, 2026. Compare the two sources in Seoul time. Download an iCalendar event at the earlier time with an alert one hour before.
3. **Files**. The file named `FINAL_final.pdf` carries OPS-14 v1. The new instructions require v2. Inspect the evidence and download a ZIP containing the revised handoff and the test report. The original PDF bytes are preserved.

For a failure case, remove `draft_02.pdf` and run **Review changes**. The receipt points out the missing edition and blocks ZIP creation. Use **Load example** to restore the inputs, or clear them to try your own. The EN and KO controls switch languages.

## How the review works

This is a browser-based review agent built with Next.js, React and TypeScript. There are three tools behind the receipt.

- For English requests, an available Chrome Gemini Nano session selects new requests and related source sentences using constrained JSON. The app validates those indices and uses the original quotes. On other browsers, it runs quantized MiniLM sentence embeddings with ONNX Runtime Web. Korean input selects the multilingual encoder. Sentence matching, request cues and similarity to reference intents identify likely changes. A rules-only path is labeled on the receipt when the model cannot run.
- The time tool parses explicit dates and offsets, compares UTC instants, and renders both source times in Korea Standard Time. If a year, time or zone is missing, resolve it before exporting. The calendar is a reminder to check the deadline.
- PDF.js reads searchable text in a worker. A requirement uses a code such as `OPS-14 v2`. The later instruction wins for the same ID. The packing tool rejects duplicate matches, skips obsolete versions and builds a ZIP with JSZip. Missing evidence, unreadable PDFs and conflicting versions prevent export.

The app downloads static assets from its own origin. Project text, PDF contents and generated files stay in browser memory until the page is closed or reset. The user decides whether to copy a reply or download a file.

## Run locally

Use Node 22.14 or later and npm.

```sh
npm ci
npm run dev
```

Open <http://localhost:3000>. The first build fetches pinned model revisions from Hugging Face, verifies the weights with SHA-256, then stages browser assets under `public/`. Expect roughly 194 MB of static output. The browser loads the selected model on demand. English MiniLM and the runtime use about 37 MB. The multilingual model and runtime use about 150 MB.

```sh
npm test
npm run check
npm run build
npm run preview
```

Open <http://localhost:4308> for the production preview. To host beneath a subpath, set `NEXT_PUBLIC_BASE_PATH=/OneSmallUpdate` when building. Serve the contents of `out/` at that path and preserve `_next/`.

## Limits

Use up to five searchable PDFs, each up to 10 MB and 40 pages. Use explicit form identifiers and versions in the text. A code match cannot establish that signatures or fields are complete. The app flags potential scope changes for human review. The comparison uses up to 32 original and 24 follow-up sentences, with a warning if truncated. Explicit dates with time zones work best. The app supports Korean and English, with no OCR, mail sending or external calendar access.

## Credits

Application code and the fictional example files are under the [MIT license](LICENSE). Model files, fonts and dependencies retain their original licenses. Quantized ONNX weights from [all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2) and [paraphrase-multilingual-MiniLM-L12-v2](https://huggingface.co/Xenova/paraphrase-multilingual-MiniLM-L12-v2) are based on the [English](https://huggingface.co/sentence-transformers/all-MiniLM-L6-v2) and [multilingual](https://huggingface.co/sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2) Sentence Transformers models. The build includes license notices with the web assets.
