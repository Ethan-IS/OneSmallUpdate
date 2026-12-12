import { assetURL } from "./base";
import { Tokenizer } from "@huggingface/tokenizers";
import * as ort from "onnxruntime-web/wasm";

type ModelKind = "en" | "multi";
type Encoder = {
  tokenizer: Tokenizer;
  session: ort.InferenceSession;
  pad: number;
};
const cache = new Map<ModelKind, Promise<Encoder>>();
ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = new URL(assetURL("runtime/"), location.origin).href;
ort.env.logLevel = "error";

async function loadModel(kind: ModelKind): Promise<Encoder> {
  const url = assetURL("models/" + kind + "/");
  const load = async (file: string) => {
    const result = await fetch(url + file, {
      cache: "force-cache",
      signal: AbortSignal.timeout(90000),
    });
    if (!result.ok) throw new Error("Local model download failed");
    return result;
  };
  const [settings, config, ...chunks] = await Promise.all([
    load("tokenizer.json").then((r) => r.json()),
    load("tokenizer_config.json").then((r) => r.json()),
    ...Array.from({ length: kind === "multi" ? 3 : 1 }, (_, i) =>
      load("weights-" + i + ".bin").then(
        (r) => r.arrayBuffer() as Promise<ArrayBuffer>,
      ),
    ),
  ]);
  const weights = new Uint8Array(
    chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0),
  );
  let cursor = 0;
  for (const part of chunks) {
    weights.set(new Uint8Array(part), cursor);
    cursor += part.byteLength;
  }
  const tokenizer = new Tokenizer(settings, config);
  const session = await ort.InferenceSession.create(weights, {
    executionProviders: ["wasm"],
  });
  return { tokenizer, session, pad: kind === "multi" ? 1 : 0 };
}

async function encodeBatch(model: Encoder, sentences: string[]) {
  const tokens = sentences.map((sentence) =>
    model.tokenizer.encode(sentence).ids.slice(0, 128),
  );
  const length = Math.max(...tokens.map((t) => t.length));
  const dims = [tokens.length, length];
  const ids = new BigInt64Array(length * tokens.length).fill(BigInt(model.pad));
  const mask = new BigInt64Array(ids.length);
  tokens.forEach((row, i) =>
    row.forEach((token, j) => {
      ids[i * length + j] = BigInt(token);
      mask[i * length + j] = 1n;
    }),
  );
  const inputs: Record<string, ort.Tensor> = {
    input_ids: new ort.Tensor("int64", ids, dims),
    attention_mask: new ort.Tensor("int64", mask, dims),
  };
  if (model.session.inputNames.includes("token_type_ids")) {
    inputs.token_type_ids = new ort.Tensor(
      "int64",
      new BigInt64Array(ids.length),
      dims,
    );
  }
  const output = await model.session.run(inputs);
  const hidden =
    output.last_hidden_state ?? output[model.session.outputNames[0]];
  const width = hidden.dims[2];
  const data = hidden.data as Float32Array;
  const vectors = tokens.map((row, i) => {
    const pooled = new Float32Array(width);
    for (let j = 0; j < row.length; j++) {
      const offset = (i * length + j) * width;
      for (let k = 0; k < width; k++)
        pooled[k] += data[offset + k] / row.length;
    }
    const norm = Math.hypot(...pooled) || 1;
    return pooled.map((value) => value / norm);
  });
  Object.values(output).forEach((t) => t.dispose());
  return vectors;
}

export async function vectorsFor(
  sentences: string[],
  kind: ModelKind,
  signal: AbortSignal,
) {
  if (!cache.has(kind))
    cache.set(
      kind,
      loadModel(kind).catch((err) => {
        cache.delete(kind);
        throw err;
      }),
    );
  const model = await cache.get(kind)!;
  const result: Float32Array[] = [];
  for (let i = 0; i < sentences.length; i += 6) {
    signal.throwIfAborted();
    result.push(...(await encodeBatch(model, sentences.slice(i, i + 6))));
  }
  return result;
}
