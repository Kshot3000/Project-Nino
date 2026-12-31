import { env, pipeline } from '@huggingface/transformers';
// "Remote" here is this site: no other host is contacted
env.allowLocalModels = false; env.remoteHost = new URL('models/', import.meta.url).href; env.remotePathTemplate = '{model}/'; Object.assign(env.backends.onnx.wasm, { wasmPaths: new URL('./', import.meta.url).href, numThreads: 1, proxy: false });
const JOBS = { meaning: ['feature-extraction', 'Xenova/all-MiniLM-L6-v2'], listen: ['automatic-speech-recognition', 'onnx-community/whisper-tiny.en'] }, ready = {};
const get = (job) => (ready[job] ??= (async () => { const files = {}; return pipeline(...JOBS[job], { dtype: 'q8', device: 'wasm', progress_callback: (p) => { if (p.status === 'progress' && p.total) { files[p.file] = [p.loaded, p.total]; const v = Object.values(files); postMessage({ job, done: v.reduce((n, f) => n + f[0], 0), of: v.reduce((n, f) => n + f[1], 0) }); } } }); })().catch((e) => { delete ready[job]; throw e; }));
onmessage = async ({ data: { id, job, input } }) => {
  try { const run = await get(job); if (input == null) { postMessage({ id }); return; } postMessage({ id, result: job === 'meaning' ? Array.from((await run(input, { pooling: 'mean', normalize: true })).data) : (await run(input)).text.trim() }); } catch (e) { postMessage({ id, error: String(e?.message ?? e) }); }
};
