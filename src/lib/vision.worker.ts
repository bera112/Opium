/// <reference lib="webworker" />
import * as ort from 'onnxruntime-web/wasm';
import wasmUrl from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url';
import cutoutUrl from '../ml/cutout.wasm?url';
import garmentUrl from '../ml/garment.wasm?url';

/** Runs the two small photo models off the main thread, so the app never freezes. */

ort.env.wasm.numThreads = 1;
ort.env.wasm.wasmPaths = { wasm: new URL(wasmUrl, self.location.href).href };

/** The models travel inside empty WebAssembly modules, see src/ml/README.md. */
async function load(u: string) {
  const res = await fetch(new URL(u, self.location.href));
  if (!res.ok) throw new Error(`model ${res.status}`);
  const [model] = WebAssembly.Module.customSections(await WebAssembly.compile(await res.arrayBuffer()), 'model');
  return ort.InferenceSession.create(new Uint8Array(model), { executionProviders: ['wasm'] });
}
let cutout: Promise<ort.InferenceSession> | undefined;
let garment: Promise<ort.InferenceSession> | undefined;

function tensor(px: Uint8ClampedArray, size: number) {
  const n = size * size;
  const x = new Float32Array(3 * n);
  const mean = [0.485, 0.456, 0.406];
  const std = [0.229, 0.224, 0.225];
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) x[c * n + i] = (px[i * 4 + c] / 255 - mean[c]) / std[c];
  return new ort.Tensor('float32', x, [1, 3, size, size]);
}

self.onmessage = async (e: MessageEvent<{ id: number; photo?: Uint8ClampedArray; square: Uint8ClampedArray }>) => {
  const { id, photo, square } = e.data;
  try {
    garment ??= load(garmentUrl);
    const g = await garment;
    const out = await g.run({ [g.inputNames[0]]: tensor(square, 224) });
    let mask: Uint8ClampedArray | undefined;
    if (photo) {
      cutout ??= load(cutoutUrl);
      const c = await cutout;
      const p = (await c.run({ [c.inputNames[0]]: tensor(photo, 320) }))[c.outputNames[0]].data as Float32Array;
      mask = new Uint8ClampedArray(320 * 320);
      for (let i = 0; i < mask.length; i++) mask[i] = ((p[i] - 0.15) / 0.7) * 255;
    }
    self.postMessage({ id, mask, group: out.group.data, shape: out.shape.data });
  } catch (err) {
    self.postMessage({ id, error: String(err) });
  }
};
