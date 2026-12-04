// Cắt clip thuyết minh Đi tour theo câu, cho phần Chép chính tả (2026-12-04).
// Mỗi dòng thoại của hướng dẫn viên là một clip Kokoro 2–3 câu. Công cụ này dò quãng lặng bằng ffmpeg (silencedetect)
// rồi chọn chỗ cắt giữa các câu (`segmentsFromSilences` trong src/core/dictation.ts, tách câu bằng đúng `splitSentences`
// mà màn chơi dùng). Kết quả ở public/audio/segments.json: { clips: { "kokoro/<file>.mp3": [[đầu, cuối], ...] } } (giây).
// Màn chơi phát đúng đoạn đó của clip có sẵn, nên vẫn là giọng của vai, không cần render thêm.
// Chạy: node tools/build-segments.mjs (cần ffmpeg). Chỉ tính clip chưa có trong file; --all để tính lại hết.
// Workflow voices-kokoro.yml chạy lệnh này sau mỗi lần render.
import { build } from 'esbuild';
import { execFile } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { loadContent, normText } from './voice-lines.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const audioDir = path.join(root, 'public/audio');
const outPath = path.join(audioDir, 'segments.json');
const all = process.argv.includes('--all');

const outfile = path.join(os.tmpdir(), `mc-seg-${process.pid}.mjs`);
await build({
  entryPoints: [path.join(root, 'src/core/dictation.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile,
  logLevel: 'silent',
});
const { splitSentences, segmentsFromSilences } = await import(pathToFileURL(outfile).href);

const C = await loadContent();
const manifest = JSON.parse(readFileSync(path.join(audioDir, 'manifest.kokoro.json'), 'utf8')).clips ?? {};
const old = !all && existsSync(outPath) ? JSON.parse(readFileSync(outPath, 'utf8')).clips ?? {} : {};

// Mọi dòng thuyết minh có từ 2 câu trở lên
const jobs = new Map();
for (const t of [...(C.TOURS || []), ...(C.TOURS_CN || [])]) {
  const role = t.guide || 'linh';
  for (const s of t.stops) {
    for (const l of s.lines) {
      const sentences = splitSentences(l.en);
      if (sentences.length < 2) continue;
      const file = manifest[`${role}|${normText(l.en)}`];
      if (!file || !existsSync(path.join(audioDir, file))) continue;
      jobs.set(file, sentences);
    }
  }
}

function probe(file) {
  return new Promise((resolve) => {
    execFile(
      'ffmpeg',
      ['-hide_banner', '-nostats', '-i', path.join(audioDir, file), '-af', 'silencedetect=noise=-38dB:d=0.12', '-f', 'null', '-'],
      { maxBuffer: 4 * 1024 * 1024 },
      (err, _out, stderr) => {
        if (err) return resolve(null);
        const dur = /Duration: (\d+):(\d+):([\d.]+)/.exec(stderr);
        if (!dur) return resolve(null);
        const duration = +dur[1] * 3600 + +dur[2] * 60 + +dur[3];
        const silences = [];
        let start = null;
        for (const m of stderr.matchAll(/silence_(start|end): ([\d.]+)/g)) {
          if (m[1] === 'start') start = +m[2];
          else if (start != null) {
            silences.push([start, +m[2]]);
            start = null;
          }
        }
        resolve({ duration, silences });
      }
    );
  });
}

const clips = {};
let reused = 0;
let done = 0;
let failed = 0;
const todo = [];
for (const [file, sentences] of jobs) {
  if (Array.isArray(old[file]) && old[file].length === sentences.length) {
    clips[file] = old[file];
    reused++;
  } else todo.push([file, sentences]);
}

const workers = Math.max(2, Math.min(8, os.cpus().length));
let next = 0;
await Promise.all(
  Array.from({ length: workers }, async () => {
    while (next < todo.length) {
      const [file, sentences] = todo[next++];
      const p = await probe(file);
      if (!p) {
        failed++;
        continue;
      }
      clips[file] = segmentsFromSilences(sentences, p.duration, p.silences);
      done++;
    }
  })
);

const sorted = Object.fromEntries(Object.keys(clips).sort().map((k) => [k, clips[k]]));
writeFileSync(outPath, `${JSON.stringify({ version: 1, clips: sorted })}\n`);
console.log(`segments: ${Object.keys(sorted).length} clip (${done} mới, ${reused} giữ lại, ${failed} lỗi) → public/audio/segments.json`);
