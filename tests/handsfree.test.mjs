// Kiểm thử Nghe–nói rảnh tay (src/core/handsfree.ts). Chạy: npm run test:handsfree
import { build } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { normText } from '../tools/voice-lines.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outfile = path.join(os.tmpdir(), `mc-handsfree-${process.pid}.mjs`);
await build({ entryPoints: [path.join(root, 'src/core/handsfree.ts')], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'silent' });
const H = await import(pathToFileURL(outfile).href);

// ── 1. Lịch buổi: mỗi câu 1 lần học + 3 lần gọi lại, gọi lại sau khi học, khoảng cách giãn dần ──
for (const n of [1, 5, 12, 24, 36]) {
  const all = H.buildSession(n);
  const steps = all.filter((s) => s.round !== H.EXTRA_ROUND);
  assert.equal(steps.length, n * (1 + H.RECALL_OFFSETS.length), `${n} câu: đủ bước theo lịch`);
  assert.ok(all.length - steps.length <= H.RECALL_OFFSETS[H.RECALL_OFFSETS.length - 1] + 2, `${n} câu: ôn thêm cuối buổi không quá dài`);
  for (let i = 0; i < n; i++) {
    const at = all.map((s, k) => (s.item === i && s.round !== H.EXTRA_ROUND ? k : -1)).filter((k) => k >= 0);
    assert.equal(all[at[0]].kind, 'intro', 'bước đầu của một câu là giới thiệu');
    assert.ok(at.slice(1).every((k) => all[k].kind === 'recall'));
    const gaps = at.slice(1).map((k, j) => k - at[j]);
    // Cuối buổi (hết câu mới) các lần gọi lại bị dồn sớm hơn lịch một chút: cho lệch tối đa 2 bước
    for (let j = 1; j < gaps.length; j++) if (n >= 12) assert.ok(gaps[j] >= gaps[j - 1] - 2, `câu ${i}: khoảng gọi lại ngắn đi (${gaps})`);
    if (n >= 12) assert.ok(gaps[gaps.length - 1] > gaps[0], `câu ${i}: lần gọi lại cuối cách xa hơn lần đầu (${gaps})`);
    if (n >= 12) assert.ok(gaps[0] >= H.RECALL_OFFSETS[0], 'không gọi lại ngay sau khi học');
  }
}
assert.deepEqual(H.buildSession(0), []);

// ── 2. Khoảng lặng ──
assert.ok(H.thinkGapMs('Please take your seats.') >= 2500);
assert.ok(H.thinkGapMs('a b c d e f g h i j k l m n o p q r s t u v w x y z') <= 9000);
assert.ok(H.thinkGapMs('one two three four five six', 'long') > H.thinkGapMs('one two three four five six', 'short'));
assert.ok(H.repeatGapMs('Hi there friend') >= 2000);

// ── 3. Nội dung: đủ câu, câu ngắn vừa, có giọng thu sẵn của coach ──
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public/audio/manifest.kokoro.json'), 'utf8')).clips;
const voiced = (en) => Boolean(manifest[`coach|${normText(en)}`]);
const sources = {
  mc: H.mcItems([], 1),
  mcLearned: H.mcItems(['wedding:base'], 10),
  chunk: H.chunkItems([]),
  interp: H.interpItems(),
};
for (const [name, items] of Object.entries(sources)) {
  assert.ok(items.length >= 12, `${name}: có ít nhất 12 câu (có ${items.length})`);
  assert.equal(new Set(items.map((x) => x.id)).size, items.length, `${name}: không trùng`);
  for (const it of items) assert.ok(it.vi.trim() && it.en.trim(), `${name}: thiếu chữ`);
  const missing = items.filter((it) => !voiced(it.en));
  // Câu mới viết thêm sẽ được voices-kokoro.yml render khi lên main; cho phép thiếu tối đa 5%
  assert.ok(missing.length <= Math.ceil(items.length * 0.05), `${name}: ${missing.length} câu chưa có giọng coach, ví dụ "${missing[0]?.en}"`);
}
assert.ok(sources.mc.every(H.usable));
// Cùng ngày, cùng lượt: cùng bộ; lượt khác: bộ khác
const a = H.pickItems(sources.mc, 20, 100).map((x) => x.id);
assert.deepEqual(H.pickItems(sources.mc, 20, 100).map((x) => x.id), a);
assert.notDeepEqual(H.pickItems(sources.mc, 20, 101).map((x) => x.id), a);
assert.ok(a.length <= H.SESSION_ITEMS[20]);
// Thời lượng ước tính gần với độ dài đã chọn
for (const m of [10, 20, 30]) {
  const items = H.pickItems(sources.interp.concat(sources.mc), m, 5);
  assert.ok(items.length >= 3);
  const sec = H.sessionSeconds(H.buildSession(items.length), items);
  assert.ok(sec > m * 60 * 0.6 && sec <= m * 60, `${m} phút: ước tính ${Math.round(sec / 60)} phút, ${items.length} câu`);
}

console.log(`handsfree.test: lịch gọi lại giãn dần, khoảng lặng, ${sources.mc.length} câu MC, ${sources.chunk.length} cụm, ${sources.interp.length} câu dịch — OK`);
