import { assetURL } from "./base";
import { Tokenizer } from "@huggingface/tokenizers";
import * as ort from "onnxruntime-web/wasm";

type ModelKind = "en" | "multi";
import { encodeBatch, type Encoder } from "./encoder";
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

export function prepareModel(kind: ModelKind) {
  const existing = cache.get(kind);
  if (existing) return existing;
  const pending = loadModel(kind).catch((error) => {
    cache.delete(kind);
    throw error;
  });
  cache.set(kind, pending);
  return pending;
}

export async function vectorsFor(
  sentences: string[],
  kind: ModelKind,
  signal: AbortSignal,
) {
  const model = await prepareModel(kind);
  const texts = sentences;
  const vectors: Float32Array[] = [];
  for (let i = 0; i < texts.length; i += 6) {
    signal.throwIfAborted();
    const batch = texts.slice(i, i + 6);
    vectors.push(...(await encodeBatch(model, batch)));
    signal.throwIfAborted();
  }
  return vectors;
}
