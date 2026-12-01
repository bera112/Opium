// Copies MediaPipe's WebAssembly runtime into public/ so pose detection works offline
// (including inside the iOS app). Runs automatically before dev and build.
import { cpSync, mkdirSync } from 'node:fs';

const from = 'node_modules/@mediapipe/tasks-vision/wasm';
const to = 'public/mediapipe';
mkdirSync(to, { recursive: true });
for (const f of ['vision_wasm_internal.js', 'vision_wasm_internal.wasm']) cpSync(`${from}/${f}`, `${to}/${f}`);
console.log('Copied MediaPipe wasm to public/mediapipe');
