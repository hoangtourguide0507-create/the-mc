// Kiểm thử Đi tour (src/core/tour.ts, src/data/tours*.ts). Chạy: npm run test:tour
import { build } from 'esbuild';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { collect, loadContent, normText } from '../tools/voice-lines.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outfile = path.join(os.tmpdir(), `mc-tour-${process.pid}.mjs`);
const entry = path.join(os.tmpdir(), `mc-tour-entry-${process.pid}.ts`);
const q = (rel) => JSON.stringify(path.join(root, rel));
writeFileSync(
  entry,
  `export * as T from ${q('src/core/tour.ts')};\nexport * as P from ${q('src/core/podcast.ts')};\nexport * as G from ${q('src/core/grammar.ts')};\nexport { TOURS, TOURS_CN } from ${q('src/data/tours.ts')};`
);
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'silent' });
const { T, P, G, TOURS, TOURS_CN } = await import(pathToFileURL(outfile).href);
const kokoro = JSON.parse(readFileSync(path.join(root, 'tools/voices.kokoro.json'), 'utf8'));

/* ---------- Nội dung ---------- */
assert.ok(TOURS.length >= 6, `cần ít nhất 6 tour, có ${TOURS.length}`);
// Giới hạn độ dài: tour Việt Nam 6–8 điểm, 14–16,5 phút; tour Trung Quốc 5–7 điểm, 9–11,5 phút (Owen dẫn)
const LIMITS = { vn: { stops: [6, 8], min: [14, 16.5] }, cn: { stops: [5, 7], min: [9, 11.5] } };
const ALL = [...TOURS.map((t) => [t, 'vn']), ...TOURS_CN.map((t) => [t, 'cn'])];
const ids = new Set();
let totalMin = 0;
for (const [t, kind] of ALL) {
  const at = t.id;
  const L = LIMITS[kind];
  if (kind === 'cn') assert.equal(T.guideOf(t), 'owen', `${at}: tour Trung Quốc do Owen dẫn`);
  else assert.equal(T.guideOf(t), 'linh', `${at}: tour Việt Nam do Linh dẫn`);
  assert.ok(!ids.has(t.id), `trùng id ${t.id}`);
  ids.add(t.id);
  for (const k of ['place', 'placeVi', 'region', 'hookVi']) assert.ok(t[k]?.trim(), `${at}: thiếu ${k}`);
  assert.ok(P.POD_LEVELS.includes(t.level), `${at}: bậc lạ ${t.level}`);
  assert.ok(t.stops.length >= L.stops[0] && t.stops.length <= L.stops[1], `${at}: ${t.stops.length} điểm dừng (cần ${L.stops.join('–')})`);
  const mins = T.tourMinutes(t);
  totalMin += mins;
  assert.ok(mins >= L.min[0] && mins <= L.min[1], `${at}: ước tính ${mins.toFixed(1)} phút (cần ${L.min.join('–')})`);
  assert.ok(t.phrases.length >= 5 && t.phrases.length <= 8, `${at}: cần 5–8 cụm dẫn tour`);
  for (const p of t.phrases) assert.ok(p.en.trim() && p.vi.trim(), `${at}: cụm thiếu chữ`);
  // Quy tắc 2026-11-30: nội dung phải có nguồn kiểm chứng
  assert.ok(Array.isArray(t.sources) && t.sources.length >= 2, `${at}: cần ít nhất 2 nguồn kiểm chứng`);
  for (const src of t.sources) {
    assert.ok(src.title && src.title.trim(), `${at}: nguồn thiếu tên`);
    assert.ok(/^https:\/\/[^\s]+\.[^\s]+/.test(src.url), `${at}: nguồn phải là link https: ${src.url}`);
  }

  const stopIds = new Set();
  for (const s of t.stops) {
    const sa = `${at}/${s.id}`;
    assert.ok(!stopIds.has(s.id), `${sa}: trùng id điểm dừng`);
    stopIds.add(s.id);
    assert.ok(s.name.trim() && s.nameVi.trim(), `${sa}: thiếu tên`);
    assert.ok(s.lines.length >= 8 && s.lines.length <= 16, `${sa}: ${s.lines.length} câu thuyết minh`);
    for (const l of s.lines) {
      assert.ok(l.en.trim() && l.vi.trim(), `${sa}: câu thiếu chữ hoặc bản dịch`);
      assert.ok(!/[“”‘’]/.test(l.en), `${sa}: dùng dấu nháy thẳng: ${l.en}`);
      assert.ok(l.en.length <= 330, `${sa}: câu quá dài: ${l.en.slice(0, 60)}…`);
    }
    const w = T.stopWords(s);
    assert.ok(w >= 200 && w <= 420, `${sa}: ${w} từ (cần 200–420, khoảng 1,5–3 phút)`);

    // Câu khách hỏi: mỗi câu mẫu phải được nhận đúng là chính nó, có dạng câu hỏi, không lỗi ngữ pháp
    assert.ok(s.asks.length >= 2 && s.asks.length <= 3, `${sa}: cần 2–3 câu khách hỏi`);
    s.asks.forEach((a, i) => {
      const aa = `${sa} hỏi ${i + 1}`;
      assert.ok(a.q.trim() && a.qVi.trim(), `${aa}: thiếu chữ`);
      assert.ok(a.keys.length >= 2, `${aa}: cần ít nhất 2 nhóm từ khoá`);
      assert.ok(a.a.length >= 1 && a.a.length <= 3, `${aa}: câu trả lời 1–3 câu`);
      assert.ok(T.looksLikeQuestion(a.q), `${aa}: câu mẫu chưa có dạng câu hỏi: ${a.q}`);
      const m = T.matchAsk(s.asks, [a.q]);
      assert.ok(m && m.index === i, `${aa}: câu mẫu "${a.q}" không được nhận đúng (nhận ${m ? m.index + 1 : 'không'})`);
      // Đọc qua máy nhận dạng thì không có dấu câu: vẫn phải nhận đúng
      const m2 = T.matchAsk(s.asks, [a.q.replace(/[?,.!]/g, '').toLowerCase()]);
      assert.ok(m2 && m2.index === i, `${aa}: bỏ dấu câu thì không nhận đúng`);
      assert.equal(G.grammarErrors(G.findGrammarIssues(a.q)).length, 0, `${aa}: câu mẫu bị báo lỗi ngữ pháp`);
    });

    // Câu hỏi nghe hiểu: đáp án hợp lệ, `find` có trong 1–2 câu thuyết minh
    assert.ok(s.quiz.length >= 2 && s.quiz.length <= 3, `${sa}: cần 2–3 câu hỏi nghe hiểu`);
    const src = T.stopQuiz(s);
    s.quiz.forEach((qq, qi) => {
      const qa = `${sa} câu ${qi + 1}`;
      assert.ok(qq.q.trim() && qq.qVi.trim() && qq.whyVi.trim(), `${qa}: thiếu chữ`);
      assert.ok(qq.options.length >= 3 && qq.options.length <= 4, `${qa}: cần 3–4 lựa chọn`);
      assert.equal(new Set(qq.options.map((x) => x.toLowerCase())).size, qq.options.length, `${qa}: lựa chọn trùng`);
      assert.ok(Number.isInteger(qq.answer) && qq.answer >= 0 && qq.answer < qq.options.length, `${qa}: đáp án ngoài phạm vi`);
      const ev = P.evidenceLines(src, qq);
      assert.ok(ev.length >= 1, `${qa}: không tìm thấy "${qq.find}" trong lời thuyết minh`);
      assert.ok(ev.length <= 2, `${qa}: "${qq.find}" có ở ${ev.length} câu, cần cụm cụ thể hơn`);
    });
  }
  // Đáp án đúng không dồn vào một vị trí trong cả tour
  const pos = new Set(t.stops.flatMap((s) => s.quiz.map((qq) => qq.answer)));
  assert.ok(pos.size >= 2, `${at}: đáp án đúng nên rải ở nhiều vị trí`);
}

/* ---------- Giọng ---------- */
for (const role of [...Object.keys(T.TOUR_GUIDES), T.TOUR_GUEST]) assert.ok(kokoro.roles[role]?.voice, `vai ${role} chưa có giọng Kokoro`);
assert.ok(kokoro.phases.includes('tour'), 'voices.kokoro.json thiếu phase tour');
const keys = new Set(collect(await loadContent()).map((i) => i.key));
const has = (role, text) => keys.has(`${role}|${normText(text)}`);
for (const [t] of ALL) {
  const gr = T.guideOf(t);
  for (const s of t.stops) {
    for (const l of s.lines) assert.ok(has(gr, l.en), `${t.id}: thiếu giọng: ${l.en.slice(0, 50)}`);
    for (const a of s.asks) {
      assert.ok(has('tourist', a.q), `${t.id}: thiếu giọng khách: ${a.q}`);
      for (const l of a.a) assert.ok(has(gr, l.en), `${t.id}: thiếu giọng trả lời: ${l.en.slice(0, 50)}`);
    }
  }
  for (const p of t.phrases) assert.ok(has(gr, p.en), `${t.id}: thiếu giọng cụm: ${p.en}`);
}

/* ---------- Dò câu hỏi tự nói ---------- */
const asks = [
  { q: 'Why is the bridge painted red?', qVi: '', keys: [['why'], ['red', 'colour', 'painted']], a: [] },
  { q: 'Can we take photos on the bridge?', qVi: '', keys: [['can', 'could', 'may'], ['photo', 'photos', 'picture']], a: [] },
  { q: 'Why is the red bridge so famous for photos?', qVi: '', keys: [['why'], ['red'], ['photo', 'photos']], a: [] },
];
// Khớp cả nhóm, chọn câu cụ thể hơn khi nhiều câu cùng khớp
assert.equal(T.matchAsk(asks, ['why is it red'])?.index, 0);
assert.equal(T.matchAsk(asks, ['could I take a picture here'])?.index, 1);
assert.equal(T.matchAsk(asks, ['why do people take photos on the red bridge'])?.index, 2, 'chọn câu có nhiều nhóm hơn');
// Thử lần lượt các phương án máy nghe được
assert.equal(T.matchAsk(asks, ['what a nice day', 'why is it painted red'])?.index, 0);
// Quá ngắn hoặc lạc đề thì không nhận
assert.equal(T.matchAsk(asks, ['red']), null);
assert.equal(T.matchAsk(asks, ['why red']), null);
assert.equal(T.matchAsk(asks, ['I like this city very much']), null);
// Đúng ý nhưng không phải câu hỏi: vẫn nhận, nhưng báo chưa có dạng câu hỏi
const notQ = T.matchAsk(asks, ['tell me why the bridge is red']);
assert.ok(notQ && notQ.index === 0 && notQ.question === false, 'câu kể vẫn được nhận nhưng question=false');
assert.equal(T.matchAsk(asks, ['excuse me why is the bridge red'])?.question, true, '"Excuse me, why…" là câu hỏi');
// Sai ngữ pháp: vẫn nhận ý, kèm lỗi để hiện ghi chú
const bad = T.matchAsk(asks, ['why the bridge is red colour']);
assert.ok(bad && bad.index === 0);
assert.ok(T.looksLikeQuestion('Is it safe?') && T.looksLikeQuestion('so how old is it') && !T.looksLikeQuestion('the bridge is red'));
assert.equal(T.looksLikeQuestion(''), false);

/* ---------- Tiến độ ---------- */
const tour = TOURS[0];
let prog = {};
assert.equal(T.doneCount(tour, prog), 0);
assert.equal(T.nextStopIndex(tour, prog), 0);
// Bấm chọn: ghi đã hỏi, không thưởng XP
let r = T.recordAsk(prog, tour.id, tour.stops[0].id, 0, false);
assert.equal(r.xp, 0);
assert.deepEqual(T.stopProgress(r.progress, tour.id, tour.stops[0].id).asked, [0]);
// Tự nói lần đầu: thưởng XP; lần hai: không
r = T.recordAsk(r.progress, tour.id, tour.stops[0].id, 0, true);
assert.equal(r.xp, T.ASK_SPOKEN_XP);
r = T.recordAsk(r.progress, tour.id, tour.stops[0].id, 0, true);
assert.equal(r.xp, 0);
assert.deepEqual(T.stopProgress(r.progress, tour.id, tour.stops[0].id).asked, [0], 'không ghi trùng');
prog = r.progress;
// Chưa làm câu hỏi thì điểm dừng chưa xong
assert.equal(T.doneCount(tour, prog), 0);
prog = T.recordStopStars(prog, tour.id, tour.stops[0].id, 2);
prog = T.recordStopStars(prog, tour.id, tour.stops[0].id, 1);
assert.equal(T.stopProgress(prog, tour.id, tour.stops[0].id).stars, 2, 'giữ sao cao nhất');
assert.equal(T.doneCount(tour, prog), 1);
assert.equal(T.nextStopIndex(tour, prog), 1);
for (const s of tour.stops) prog = T.recordStopStars(prog, tour.id, s.id, 3);
assert.equal(T.doneCount(tour, prog), tour.stops.length);
assert.equal(T.nextStopIndex(tour, prog), tour.stops.length - 1, 'đi hết thì mở điểm cuối');
// Tiến độ của tour khác không bị ảnh hưởng
assert.equal(T.doneCount(TOURS[1], prog), 0);

// Câu hỏi nghe hiểu của điểm dừng chấm bằng luật Podcast
const s0 = T.stopQuiz(tour.stops[0]);
let st = P.newQuiz(s0);
for (const qq of tour.stops[0].quiz) st = P.nextQuestion(s0, P.answerPod(s0, st, qq.answer).state);
assert.ok(st.done);
assert.equal(P.podStars(st.points, P.podMax(s0)), 3);

console.log(`tour.test: ${TOURS.length} tour Việt Nam + ${TOURS_CN.length} tour Trung Quốc, ${ALL.reduce((n, [t]) => n + t.stops.length, 0)} điểm dừng, ~${Math.round(totalMin)} phút thuyết minh — OK`);
