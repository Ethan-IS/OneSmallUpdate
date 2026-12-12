import { readFile, writeFile } from "node:fs/promises";
import { Tokenizer } from "@huggingface/tokenizers";
import * as ort from "onnxruntime-web/wasm";
import { encodeBatch } from "../lib/encoder";
import examples from "./intent-examples.json";

ort.env.wasm.numThreads = 1;
// A balanced, L2-regularized logistic head on frozen, normalized sentence
// embeddings. The test sets and client messages never enter training.
function fit(xs: Float32Array[], ys: number[]) {
  const w = new Float64Array(xs[0].length);
  let bias = 0;
  for (let epoch = 0; epoch < 320; epoch++) {
    const gradient = new Float64Array(w.length);
    let intercept = 0;
    for (const [i, x] of xs.entries()) {
      const z = x.reduce((sum, value, j) => sum + value * w[j], bias);
      const residual = 1 / (1 + Math.exp(-z)) - ys[i];
      intercept += residual;
      for (let j = 0; j < w.length; j++) gradient[j] += residual * x[j];
    }
    for (let j = 0; j < w.length; j++)
      w[j] -= 1.5 * (gradient[j] / xs.length + 0.003 * w[j]);
    bias -= (1.5 * intercept) / xs.length;
  }
  return {
    bias: +bias.toFixed(7),
    weights: Array.from(w, (v) => +v.toFixed(7)),
  };
}
async function train(language: "en" | "ko") {
  const en = language === "en";
  const dir = "public/models/" + (en ? "en" : "multi") + "/";
  const config = async (file: string) =>
    JSON.parse(await readFile(dir + file + ".json", "utf8"));
  const tokenizer = new Tokenizer(
    await config("tokenizer"),
    await config("tokenizer_config"),
  );
  const weights = Buffer.concat(
    await Promise.all(
      Array.from({ length: en ? 1 : 3 }, (_, i) =>
        readFile(dir + "weights-" + i + ".bin"),
      ),
    ),
  );
  const session = await ort.InferenceSession.create(new Uint8Array(weights), {
    executionProviders: ["wasm"],
  });
  const { request, other } = examples[language];
  const inputs = request.concat(other);
  const vectors: Float32Array[] = [];
  try {
    for (let i = 0; i < inputs.length; i += 6)
      vectors.push(
        ...(await encodeBatch(
          { tokenizer, session, pad: en ? 0 : 1 },
          inputs.slice(i, i + 6),
        )),
      );
    if (
      request.length !== other.length ||
      vectors.some((v) => v.length !== 384 || !v.every(Number.isFinite))
    )
      throw Error("Unexpected training data");
    console.log(language, inputs.length, "examples");
    return fit(
      vectors,
      inputs.map((_, i) => Number(i < request.length)),
    );
  } finally {
    await session.release();
  }
}
await writeFile(
  "lib/intent-heads.json",
  JSON.stringify({ en: await train("en"), ko: await train("ko") }) + "\n",
);
