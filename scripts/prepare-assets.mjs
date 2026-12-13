import { createHash } from "node:crypto";
import { cp, mkdir, readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { join } from "node:path";

const root = fileURLToPath(new URL("../", import.meta.url));
const runtime = join(root, "public/runtime");
await mkdir(runtime, { recursive: true });
const library = (name) => join(root, "node_modules", name);
await cp(
  library(
    "@expo-google-fonts/noto-sans-kr/400Regular/NotoSansKR_400Regular.ttf",
  ),
  join(runtime, "estimate-kr.ttf"),
);
for (const ext of ["wasm", "mjs"]) {
  const name = "ort-wasm-simd-threaded." + ext;
  await cp(library("onnxruntime-web/dist/" + name), join(runtime, name));
}
await cp(
  library("pdfjs-dist/build/pdf.worker.min.mjs"),
  join(runtime, "pdf.worker.min.mjs"),
);
await cp(library("pdfjs-dist/cmaps"), join(runtime, "cmaps"), {
  recursive: true,
});

// The OCR worker, WASM and language data are fetched from our origin only on demand.
const ocr = join(runtime, "ocr");
await mkdir(ocr, { recursive: true });
await cp(
  library("tesseract.js/dist/worker.min.js"),
  join(ocr, "worker.min.js"),
);
for (const lang of ["eng", "kor"]) {
  const filename = lang + ".traineddata.gz";
  await cp(
    library("@tesseract.js-data/" + lang + "/4.0.0_best_int/" + filename),
    join(ocr, filename),
  );
}
for (const mode of ["", "-simd", "-relaxedsimd"]) {
  const filename = "tesseract-core" + mode + "-lstm.wasm.js";
  await cp(library("tesseract.js-core/" + filename), join(ocr, filename));
}
const models = [
  {
    folder: "en",
    repo: "Xenova/all-MiniLM-L6-v2",
    revision: "751bff37182d3f1213fa05d7196b954e230abad9",
    hash: "afdb6f1a0e45b715d0bb9b11772f032c399babd23bfc31fed1c170afc848bdb1",
    count: 1,
  },
  {
    folder: "multi",
    repo: "Xenova/paraphrase-multilingual-MiniLM-L12-v2",
    revision: "2c4055b12046f11709e9df2c122e59ffbdc2f900",
    hash: "66fc00f5f29afcaff34092e1bdd20008ca3918265a82fb9695a551e510cc4ebc",
    count: 3,
  },
];

async function download(model, filename) {
  const url =
    "https://huggingface.co/" +
    model.repo +
    "/resolve/" +
    model.revision +
    "/" +
    filename;
  const response = await fetch(url, { signal: AbortSignal.timeout(180000) });
  if (!response.ok)
    throw new Error(filename + " download failed: " + response.status);
  return Buffer.from(await response.arrayBuffer());
}

const digest = (data) => createHash("sha256").update(data).digest("hex");
for (const model of models) {
  const dir = join(root, "public/models", model.folder);
  await mkdir(dir, { recursive: true });
  for (const file of ["tokenizer.json", "tokenizer_config.json"]) {
    try {
      JSON.parse(await readFile(join(dir, file), "utf8"));
    } catch {
      const contents = await download(model, file);
      JSON.parse(contents.toString("utf8"));
      await writeFile(join(dir, file), contents);
    }
  }
  const parts = Array.from({ length: model.count }, (_, i) =>
    join(dir, "weights-" + i + ".bin"),
  );
  const cached = await Promise.all(
    parts.map((path) => readFile(path).catch(() => Buffer.alloc(0))),
  );
  if (digest(Buffer.concat(cached)) === model.hash) continue;
  console.log("Preparing " + model.repo + " for local inference");
  const weights = await download(model, "onnx/model_quantized.onnx");
  if (digest(weights) !== model.hash)
    throw new Error("Model checksum mismatch");
  const size = Math.ceil(weights.length / model.count);
  for (const [i, path] of parts.entries()) {
    await writeFile(path, weights.subarray(i * size, (i + 1) * size));
  }
}

const notices = [
  "Noto Sans KR\n" +
    (await readFile(
      library("@expo-google-fonts/noto-sans-kr/LICENSE_FONT"),
      "utf8",
    )).replace(/[ \t]+$/gm, ""),
  "One Small Update\n" + (await readFile(join(root, "LICENSE"), "utf8")),
  "Sentence Transformers • all-MiniLM-L6-v2 and paraphrase-multilingual-MiniLM-L12-v2\n" +
    "Apache-2.0. Public ONNX conversions by Xenova. The multilingual binary is split for static hosting.\n" +
    models
      .map(
        (model) =>
          "https://huggingface.co/" + model.repo + "/tree/" + model.revision,
      )
      .join("\n") +
    "\n" +
    (await readFile(library("pdfjs-dist/LICENSE"), "utf8")),
];
const deps = JSON.parse(
  await readFile(join(root, "package.json"), "utf8"),
).dependencies;
const extraLicenses = {
  "@pdf-lib/fontkit": "scripts/licenses/fontkit.txt",
  next: "scripts/licenses/next.txt",
  "onnxruntime-web": "scripts/licenses/onnxruntime.txt",
};
const { readdir } = await import("node:fs/promises");
for (const pkg of Object.keys(deps)) {
  if (pkg.startsWith("@tesseract.js-data/")) {
    notices.push(
      pkg +
        " " +
        deps[pkg] +
        " · MIT · Balearica, jeromewu · https://github.com/naptha/tessdata\n" +
        (await readFile(join(root, "LICENSE"), "utf8"))
          .split("\n")
          .slice(4)
          .join("\n"),
    );
    continue;
  }
  const license = (await readdir(library(pkg))).find((name) =>
    /^LICENSE(\..*)?$/i.test(name),
  );
  const licensePath = license
    ? library(pkg + "/" + license)
    : join(root, extraLicenses[pkg]);
  notices.push(
    pkg + " " + deps[pkg] + "\n" + (await readFile(licensePath, "utf8")),
  );
}
notices.push(
  "Tesseract.js core and Tesseract language data\n" +
    (await readFile(library("tesseract.js-core/LICENSE"), "utf8")),
  await readFile(
    library("tesseract.js/dist/worker.min.js.LICENSE.txt"),
    "utf8",
  ),
);
await writeFile(join(runtime, "notices.txt"), notices.join("\n\n---\n\n"));
