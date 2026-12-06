// Kiểm thử "Ôn hôm nay", đồng hồ học, chuỗi ngày và Charisma luyện tập (2026-12-06).
// Chạy: npm run test:review
import { build } from 'esbuild';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = async (rel) => {
  const outfile = path.join(os.tmpdir(), `mc-${path.basename(rel)}-${process.pid}.mjs`);
  await build({ entryPoints: [path.join(root, rel)], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'silent' });
  return import(pathToFileURL(outfile).href);
};
const RV = await load('src/core/review.ts');
const ST = await load('src/core/studytime.ts');
const L = await load('src/core/lesson.ts');

// ── 1. Hàng ôn chung ──
const TODAY = 20430;
const src = {
  learn: { chunks: { a: { box: 1, due: TODAY - 2 }, b: { box: 3, due: TODAY }, c: { box: 2, due: TODAY + 3 } } },
  notes: {
    hello: { key: 'hello', text: 'hello', vocab: true, pron: false, ctx: '', day: 0, at: 0, box: 1, due: TODAY - 1 },
    switched: { key: 'switched', text: 'switched', vocab: false, pron: true, ctx: '', day: 0, at: 0, box: 2, due: TODAY },
    later: { key: 'later', text: 'later', vocab: true, pron: false, ctx: '', day: 0, at: 0, box: 2, due: TODAY + 5 },
  },
  weak: [
    { key: 'lectern', word: 'lectern', ctx: '', status: 'bad', misses: 2, scene: 's', at: 0, box: 1, due: TODAY - 3 },
    { key: 'gala', word: 'gala', ctx: '', status: 'near', misses: 1, scene: 's', at: 0, box: 4, due: TODAY + 8 },
  ],
};
const q = RV.dueReview(src, TODAY);
assert.equal(q.length, 5, 'chỉ mục đến hạn');
assert.deepEqual(q[0], { kind: 'weak', key: 'lectern', due: TODAY - 3, box: 1 }, 'quá hạn lâu nhất lên trước');
assert.ok(q.some((x) => x.kind === 'note' && x.key === 'hello' && x.mode === 'use'), 'từ mới → tự đặt câu');
assert.ok(q.some((x) => x.kind === 'note' && x.key === 'switched' && x.mode === 'say'), 'phát âm → đọc từ');
assert.deepEqual(RV.reviewCounts(src, TODAY), { total: 5, chunk: 2, note: 2, weak: 1 });
assert.equal(RV.dueReview(src, TODAY, (id) => id !== 'a').filter((x) => x.kind === 'chunk').length, 1, 'bỏ cụm không còn trong dữ liệu');
assert.equal(RV.todayReview(src, TODAY, undefined, 3).length, 3, 'cắt theo giới hạn mỗi lượt');
// Xen kẽ: không quá 2 mục cùng loại liền nhau khi còn loại khác
const many = Array.from({ length: 6 }, (_, i) => ({ kind: 'chunk', id: `c${i}`, due: 0, box: 1 })).concat([{ kind: 'note', key: 'n', mode: 'use', due: 1, box: 1 }]);
const mixed = RV.interleave(many);
assert.equal(mixed[2].kind, 'note', 'mục khác loại chen vào sau 2 mục cùng loại');

// ── 2. Đổi hạn ôn cũ (state.day) sang ngày thật ──
const old = {
  day: 30,
  weak: [{ key: 'x', due: 33 }, { key: 'y', due: 25 }, { key: 'z' }],
  learn: { chunks: { a: { box: 2, due: 32 } }, weekly: { lastDay: 27, history: [] } },
};
const mig = RV.migrateReviewDays(old, TODAY);
assert.equal(mig.weak[0].due, TODAY + 3, 'giữ khoảng cách còn lại');
assert.equal(mig.weak[1].due, TODAY, 'đã quá hạn thì đến hạn hôm nay');
assert.equal(mig.weak[2].due, undefined);
assert.equal(mig.learn.chunks.a.due, TODAY + 2);
assert.equal(mig.learn.weekly.lastDay, TODAY - 3);
assert.deepEqual(RV.migrateReviewDays(mig, TODAY + 9), mig, 'gọi lại không đổi gì');
assert.equal(old.weak[0].due, 33, 'không sửa đầu vào');

// ── 3. Đồng hồ học ──
assert.equal(ST.activeGap(null, 1000), 0);
assert.equal(ST.activeGap(0, 30_000), 30, 'tương tác cách 30 giây: tính 30 giây');
assert.equal(ST.activeGap(0, (ST.ACTIVE_GAP_S + 1) * 1000), 0, 'rời máy quá lâu: không tính');
let log = ST.addTime(undefined, '2026-12-06', 600, 120);
log = ST.addTime(log, '2026-12-06', 60, 0);
assert.deepEqual(ST.minutesOf(log, '2026-12-06'), { study: 11, speak: 2 });
assert.equal(ST.addTime(undefined, 'd', 0, 999)['d'].speak, ST.MAX_LISTEN_S, 'một lần mở mic tính tối đa');
assert.ok(ST.addTime(undefined, 'd', 10, 60)['d'].study >= 60, 'thời gian nói cũng là thời gian học');
let big = {};
for (let i = 0; i < ST.KEEP_DAYS + 5; i++) big = ST.addTime(big, `2026-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`, 60);
assert.equal(Object.keys(big).length, ST.KEEP_DAYS, 'bỏ ngày quá cũ');
assert.equal(ST.goalOf(undefined), ST.DEFAULT_GOAL_MIN);
assert.equal(ST.goalOf(17), ST.DEFAULT_GOAL_MIN, 'giá trị lạ về mặc định');
assert.equal(ST.nextGoal(180), ST.GOAL_CHOICES[0], 'xoay vòng mục tiêu');
assert.equal(ST.goalRatio(log, '2026-12-06', 20), 660 / 60 / 20);
const week = ST.recentDays(log, '2026-12-06', 7);
assert.equal(week.length, 7);
assert.equal(week[6].day, '2026-12-06');
assert.equal(week[0].day, '2026-11-30', 'qua tháng đúng');

// ── 4. Chuỗi ngày và Charisma luyện tập ──
assert.equal(L.liveStreak({ count: 5, last: '2026-12-06' }, '2026-12-06', '2026-12-05'), 5);
assert.equal(L.liveStreak({ count: 5, last: '2026-12-05' }, '2026-12-06', '2026-12-05'), 5, 'học hôm qua: chuỗi còn');
assert.equal(L.liveStreak({ count: 5, last: '2026-12-03' }, '2026-12-06', '2026-12-05'), 0, 'bỏ một ngày: chuỗi về 0');
assert.equal(L.practiceCharisma(45), 23, 'Nói dài 3 sao (45 XP) ≈ một bài Sân khấu nhỏ');
assert.equal(L.practiceCharisma(0), 0);
assert.equal(L.practiceCharisma(-5), 0);

console.log('review.test: Ôn hôm nay, đổi hạn sang ngày thật, đồng hồ học, chuỗi ngày, Charisma luyện tập đều đúng.');
