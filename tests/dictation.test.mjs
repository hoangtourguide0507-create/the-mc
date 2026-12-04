// Kiểm thử Chép chính tả (src/core/dictation.ts). Chạy: npm run test:dictation
import { build } from 'esbuild';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outfile = path.join(os.tmpdir(), `mc-dict-${process.pid}.mjs`);
const entry = path.join(os.tmpdir(), `mc-dict-entry-${process.pid}.ts`);
const q = (rel) => JSON.stringify(path.join(root, rel));
writeFileSync(
  entry,
  `export * as D from ${q('src/core/dictation.ts')};\nexport { TOURS, TOURS_CN } from ${q('src/data/tours.ts')};\nexport { focusPool } from ${q('src/data/focusDictation.ts')};\nexport * as TR from ${q('src/core/tour.ts')};`
);
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'silent' });
const { D, TR, TOURS, TOURS_CN, focusPool } = await import(pathToFileURL(outfile).href);

/* ---------- Tách câu ---------- */
assert.deepEqual(D.splitSentences('Look up at this huge red gate in front of us. It is called the Meridian Gate.'), [
  'Look up at this huge red gate in front of us.',
  'It is called the Meridian Gate.',
]);
// Câu ngắn gộp với câu sau; câu cuối ngắn gộp vào câu trước
assert.deepEqual(D.splitSentences('Look at that. Red walls, and roofs of yellow tiles. Yellow was the colour of kings.'), [
  'Look at that. Red walls, and roofs of yellow tiles.',
  'Yellow was the colour of kings.',
]);
assert.deepEqual(D.splitSentences('We meet Mr. Smith at 3.30 today. Then we walk north to the lake. Okay?'), [
  'We meet Mr. Smith at 3.30 today.',
  'Then we walk north to the lake. Okay?',
]);
assert.deepEqual(D.splitSentences('Wow! What a view this is from the top of the hill, everyone!'), ['Wow! What a view this is from the top of the hill, everyone!']);

/* ---------- Chuẩn hoá ---------- */
const keys = (s) => D.toUnits(s).units.map((u) => u.key).join(' ');
assert.equal(keys("I'll be there, it's fine."), 'i will be there it is fine');
assert.equal(keys("We can't go, they won't wait"), 'we can not go they will not wait');
assert.equal(keys('It was built in 1,420 for five hundred and twenty people'), keys('it was built in 1420 for 520 people'));
assert.equal(keys('the colours of the centre'), keys('the colors of the center'));
assert.equal(keys('twenty-one per cent'), keys('21%'));
assert.equal(keys('the first time'), keys('the 1st time'));
assert.equal(keys("Owen's bag"), 'owens bag');

/* ---------- Chấm cả câu ---------- */
const T = 'The palace was built between 1406 and 1420, and emperors lived here for about five hundred years.';
let r = D.checkDictation(T, 'the palace was built between 1406 and 1420 and emperors lived here for about 500 years');
assert.equal(r.accuracy, 1);
assert.ok(r.wordStates.every((s) => s === 'ok'));
assert.equal(D.dictStars(r.accuracy, 1), 3);

// Thiếu từ lướt "and", sai đuôi "lived" → "live", gõ nhầm 1 ký tự "palce"
r = D.checkDictation(T, 'The palce was built between 1406 and 1420 emperors live here for about 500 years');
const byKey = Object.fromEntries(r.units.map((u) => [u.unit.key, u]));
assert.equal(byKey.palace.state, 'near');
assert.equal(byKey.lived.state, 'wrong');
assert.equal(byKey.lived.cat, 'ending');
const missingAnd = r.units.filter((u) => u.unit.key === 'and' && u.state === 'missing');
assert.equal(missingAnd.length, 1);
assert.ok(['weak', 'linking'].includes(missingAnd[0].cat));
assert.ok(r.accuracy < 0.95 && r.accuracy > 0.7, `độ chính xác ${r.accuracy}`);
// Số phải đúng hẳn
r = D.checkDictation('It opened in 1406.', 'It opened in 1460');
assert.equal(r.units.find((u) => u.unit.key === '1406').state, 'wrong');
assert.equal(r.units.find((u) => u.unit.key === '1406').cat, 'number');
// Từ thừa bị ghi lại và kéo độ chính xác xuống
r = D.checkDictation('Please have your passport ready.', 'Please have your the passport ready');
assert.equal(r.extras.length, 1);
assert.equal(r.extras[0].text, 'the');
assert.ok(r.accuracy < 1);
// Âm nối: "turn it on"
r = D.checkDictation('Please turn it on for the guests.', 'Please turn on for the guests');
assert.equal(r.units.find((u) => u.unit.key === 'it').cat, 'linking');
// Tên riêng
r = D.checkDictation('We are standing at the Meridian Gate today.', 'We are standing at the meridien gate today');
assert.equal(r.units.find((u) => u.unit.key === 'meridian').state, 'near');
r = D.checkDictation('Welcome to Hangzhou, my friends.', 'Welcome to hung joe, my friends');
assert.equal(r.units.find((u) => u.unit.key === 'hangzhou').cat, 'name');
// Câu trống thì 0
assert.equal(D.checkDictation('Hello there my friend.', '').accuracy, 0);

/* ---------- Sao ---------- */
assert.equal(D.dictStars(1, 3), 3);
assert.equal(D.dictStars(1, 4), 2, 'nghe lần thứ 4 trừ 1 sao');
assert.equal(D.dictStars(0.6, 9), 1, 'đã đạt thì còn ít nhất 1 sao');
assert.equal(D.dictStars(0.3, 1), 0);
assert.equal(D.setStars([3, 2, 3, 2]), 3);
assert.equal(D.setStars([2, 2, 1]), 2);

/* ---------- Ô trống có trọng tâm ---------- */
const gaps = D.focusGaps("We'll start at nine, so please turn it off and wait for the signals.");
assert.ok(gaps.length >= 2 && gaps.length <= 4, `số ô ${gaps.length}`);
assert.ok(gaps.some((g) => g.answer === "We'll" || g.cat === 'weak'));
for (let i = 1; i < gaps.length; i++) assert.ok(gaps[i].word - gaps[i - 1].word > 1, 'không che hai từ liền nhau');
assert.ok(new Set(gaps.map((g) => g.cat)).size >= 2, 'nhiều loại khác nhau');
assert.ok(!D.focusGaps('Welcome to Hangzhou and the West Lake, Mr. Tanaka.').some((g) => g.cat === 'name'), 'không che tên riêng');
assert.equal(D.checkGap("we'll", 'we will'), 'ok');
assert.equal(D.checkGap('signals', 'signal'), 'wrong');
assert.equal(D.checkGap('started', 'startd'), 'wrong', 'sai đuôi không tính gần đúng');
assert.equal(D.checkGap('beautiful', 'beautifull'), 'near');
assert.equal(D.checkGap('nine', '9'), 'ok');
assert.equal(D.checkGap('to', ''), 'missing');
// Ưu tiên loại người học hay hụt
const pref = D.focusGaps('They finished the rehearsal and walked to the hall at seven.', ['number']);
assert.ok(pref.some((g) => g.cat === 'number'));

/* ---------- Sổ lỗi nghe ---------- */
let log = D.emptyLog();
log = D.logDict(log, D.checkDictation(T, 'The palace was built between 1406 1420 emperors live here for about 500 years'));
assert.equal(log.sentences, 1);
assert.ok((log.miss.ending ?? 0) >= 1);
log = D.logGaps(log, [{ word: 0, answer: 'to', cat: 'weak' }], ['wrong']);
assert.ok(D.weakest(log, 1).length >= 1);

/* ---------- Cắt clip ---------- */
const sents = ['Look up at this huge red gate.', 'It is called the Meridian Gate, and it is the only entrance.'];
const seg = D.segmentsFromSilences(sents, 8, [[0.9, 1.0], [2.4, 2.9], [5.0, 5.15]]);
assert.equal(seg.length, 2);
assert.equal(seg[0][1], 2.65, 'cắt giữa quãng lặng dài gần vị trí ước tính');
assert.equal(seg[1][0], 2.65);
assert.equal(seg[1][1], 8);
assert.deepEqual(D.segmentsFromSilences(['One sentence only here.'], 3, []), [[0, 3]]);
const est = D.estimateSegment(sents, 1, 8);
assert.ok(est[0] > 1.5 && est[1] === 8);

/* ---------- Tiến độ chép ở Đi tour ---------- */
let tp = TR.recordDict({}, 'x', 's1', 2);
tp = TR.recordDict(tp, 'x', 's1', 1);
assert.equal(TR.stopProgress(tp, 'x', 's1').dict, 2, 'giữ sao cao nhất');
assert.equal(TR.stopProgress(tp, 'x', 's1').dictSets, 2, 'đếm số bộ đã làm');
assert.equal(TR.stopDone(TR.stopProgress(tp, 'x', 's1')), false, 'chép chính tả không thay phần câu hỏi');

/* ---------- Dữ liệu tour: mọi điểm dừng có ít nhất một bộ câu ---------- */
let stops = 0;
let items = 0;
for (const t of [...TOURS, ...TOURS_CN]) {
  for (const s of t.stops) {
    const it = D.dictItems(s.lines);
    assert.ok(it.length >= 4, `${t.id}/${s.id}: chỉ có ${it.length} câu chép được`);
    for (const x of it) assert.ok(D.dictWordCount(x.text) <= D.DICT_MAX_WORDS);
    const set0 = D.dictSet(it, 0);
    assert.ok(set0.length === Math.min(D.DICT_SET_SIZE, it.length));
    // Câu gõ đúng nguyên văn (bỏ dấu câu, chữ thường) phải được 3 sao
    for (const x of set0) {
      const plain = x.text.toLowerCase().replace(/[.,!?;:"“”]/g, '');
      const rr = D.checkDictation(x.text, plain);
      assert.equal(D.accuracyStars(rr.accuracy), 3, `${t.id}/${s.id}: "${x.text}" gõ đúng mà chưa đủ 3 sao (${rr.accuracy})`);
    }
    stops++;
    items += it.length;
  }
}

/* ---------- Bản cắt clip (nếu có) khớp số câu ---------- */
const segFile = path.join(root, 'public/audio/segments.json');
if (existsSync(segFile)) {
  const segs = JSON.parse(readFileSync(segFile, 'utf8')).clips ?? {};
  for (const [file, list] of Object.entries(segs)) {
    assert.ok(Array.isArray(list) && list.length >= 2, `${file}: bản cắt phải có từ 2 đoạn`);
    for (let i = 0; i < list.length; i++) {
      assert.ok(list[i][0] < list[i][1], `${file}: đoạn ${i} ngược`);
      if (i) assert.equal(list[i][0], list[i - 1][1], `${file}: đoạn ${i} không nối liền`);
    }
  }
}

/* ---------- Kho câu chép có trọng tâm ---------- */
const pool = focusPool();
assert.ok(pool.length >= 300, `kho câu có trọng tâm quá ít: ${pool.length}`);
for (const p of pool.slice(0, 400)) {
  const g = D.focusGaps(p.text);
  assert.ok(g.length >= 2, `"${p.text}": cần ít nhất 2 ô`);
  for (const x of g) assert.equal(D.checkGap(x.answer, x.answer), 'ok');
}

console.log(`dictation: ok (${stops} điểm dừng, ${items} câu chép được, ${pool.length} câu có trọng tâm)`);
