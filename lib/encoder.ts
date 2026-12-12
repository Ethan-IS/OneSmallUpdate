import type { Tokenizer } from "@huggingface/tokenizers";
import * as ort from "onnxruntime-web/wasm";
export type Encoder = {
  tokenizer: Tokenizer;
  session: ort.InferenceSession;
  pad: number;
};
export async function encodeBatch(model: Encoder, sentences: string[]) {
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
