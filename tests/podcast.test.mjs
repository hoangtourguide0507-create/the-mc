// Kiểm thử luật nghe hiểu dùng chung cho Đi tour (src/core/podcast.ts). Chạy: npm run test:podcast
// Nội dung Podcast "Hidden Corners" đã đổi hẳn sang 20 tour Trung Quốc (2026-11-30); nội dung tour do tests/tour.test.mjs kiểm.
import { build } from 'esbuild';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outfile = path.join(os.tmpdir(), `mc-pod-${process.pid}.mjs`);
const entry = path.join(os.tmpdir(), `mc-pod-entry-${process.pid}.ts`);
writeFileSync(entry, `export * as P from ${JSON.stringify(path.join(root, 'src/core/podcast.ts'))};`);
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'silent' });
const { P } = await import(pathToFileURL(outfile).href);

/* ---------- Bộ câu hỏi mẫu: 10 câu, mỗi câu tìm thấy ở đúng một câu thoại ---------- */
const lines = Array.from({ length: 12 }, (_, i) => ({ who: 'owen', en: `Line number ${i} talks about item ${'abcdefghijkl'[i]}x.`, vi: '' }));
const ep = {
  lines,
  questions: Array.from({ length: 10 }, (_, i) => ({
    q: `Q${i}`, qVi: `Q${i}`, whyVi: 'vì',
    options: ['one', 'two', 'three'],
    answer: i % 3,
    find: `item ${'abcdefghijkl'[i + 1]}x`,
  })),
};
for (const qq of ep.questions) {
  const ev = P.evidenceLines(ep, qq);
  assert.equal(ev.length, 1, `không tìm thấy "${qq.find}"`);
  const span = P.replaySpan(ep, qq);
  assert.ok(span.length >= 1 && span.length <= 4 && span.includes(ev[0]), 'đoạn nghe lại sai');
}

/* ---------- Chấm điểm ---------- */
const max = P.podMax(ep);
assert.equal(max, 20);
let st = P.newQuiz(ep);
assert.equal(st.done, false);

// Đúng ngay: +2
let r = P.answerPod(ep, st, ep.questions[0].answer);
assert.ok(r.correct && r.settled && r.gained === 2);
st = P.nextQuestion(ep, r.state);
assert.equal(st.qi, 1);

// Sai lần đầu: được chọn lại; chọn lại đúng: +1
const wrong1 = (ep.questions[1].answer + 1) % ep.questions[1].options.length;
r = P.answerPod(ep, st, wrong1);
assert.ok(!r.correct && r.retry && !r.settled && r.gained === 0);
assert.equal(P.nextQuestion(ep, r.state).qi, 1, 'không sang câu kế khi chưa xong');
assert.equal(P.answerPod(ep, r.state, wrong1).state, r.state, 'chọn lại lựa chọn đã sai thì bỏ qua');
r = P.answerPod(ep, r.state, ep.questions[1].answer);
assert.ok(r.correct && r.settled && r.gained === 1);
st = P.nextQuestion(ep, r.state);

// Sai hai lần: lộ đáp án, 0 điểm
const opts = ep.questions[2].options.map((_, i) => i).filter((i) => i !== ep.questions[2].answer);
r = P.answerPod(ep, st, opts[0]);
r = P.answerPod(ep, r.state, opts[1]);
assert.ok(!r.correct && r.reveal && r.settled && r.gained === 0);
assert.equal(r.state.results[2], 0);
st = P.nextQuestion(ep, r.state);

for (let k = 3; k < ep.questions.length; k++) {
  r = P.answerPod(ep, st, ep.questions[k].answer);
  st = P.nextQuestion(ep, r.state);
}
assert.ok(st.done);
assert.equal(st.points, 2 + 1 + 0 + 2 * 7);
assert.deepEqual(st.results, [2, 1, 0, 2, 2, 2, 2, 2, 2, 2]);
assert.equal(P.podStars(st.points, max), 2, '17/20 điểm: 2 sao');
assert.equal(P.answerPod(ep, st, 0).state, st, 'đã xong thì không chấm nữa');

// Sao và XP
assert.equal(P.podStars(10, 10), 3);
assert.equal(P.podStars(9, 10), 3);
assert.equal(P.podStars(8, 10), 2);
assert.equal(P.podStars(6, 10), 2);
assert.equal(P.podStars(3, 10), 1);
assert.equal(P.podStars(2, 10), 0);
assert.equal(P.podStars(10, 10, true), 2, 'xem lời thoại khi đang làm: tối đa 2 sao');
assert.equal(P.podStars(0, 0), 0);
assert.equal(P.podXp(10, 10), 40);
assert.equal(P.podXp(10, 10, true), 30);
assert.equal(P.podXp(7, 10), 21);

// Đoạn nghe lại có câu trước để có ngữ cảnh
const q0 = ep.questions[0];
const ev0 = P.evidenceLines(ep, q0);
assert.deepEqual(P.replaySpan(ep, q0).slice(0, 2), [Math.max(0, ev0[0] - 1), ev0[0]].filter((v, i, a) => a.indexOf(v) === i));
// Tìm theo cả từ, không khớp nửa chữ
assert.deepEqual(P.evidenceLines({ lines: [{ who: 'owen', en: 'The harvests were good.', vi: '' }] }, { find: 'harvest' }), []);
assert.deepEqual(P.evidenceLines({ lines: [{ who: 'owen', en: "It's twenty-one, isn't it?", vi: '' }] }, { find: 'twenty one' }), [0]);

/* ---------- Tốc độ nghe ---------- */
assert.deepEqual(P.LISTEN_SPEEDS.map((s) => s.rate), [1, 0.85, 0.7]);
assert.equal(P.speedRate('slower'), 0.7);
assert.equal(P.parseSpeed('slower'), 'slower');
assert.equal(P.parseSpeed(null), 'normal');
assert.equal(P.parseSpeed('fast'), 'normal', 'giá trị lạ về tốc độ thường');
assert.equal(P.parseSpeed(null, '1'), 'slow', 'người đã bật nút "Chậm" cũ vẫn nghe chậm');
assert.equal(P.parseSpeed('normal', '1'), 'normal', 'lựa chọn mới thắng nút cũ');
assert.equal(P.gapFor(140, 'normal'), 140);
assert.equal(P.gapFor(140, 'slower'), 200, 'nghỉ giữa câu giãn theo tốc độ');

console.log('podcast.test: luật nghe hiểu và tốc độ nghe — OK');
