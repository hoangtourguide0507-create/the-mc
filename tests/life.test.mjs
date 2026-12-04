// Kiểm thử nhánh "Đời sống" (src/core/life.ts, src/data/life/). Chạy: npm run test:life
import { build } from 'esbuild';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outfile = path.join(os.tmpdir(), `mc-life-${process.pid}.mjs`);
const entry = path.join(os.tmpdir(), `mc-life-entry-${process.pid}.ts`);
const q = (rel) => JSON.stringify(path.join(root, rel));
writeFileSync(
  entry,
  `export * as L from ${q('src/core/life.ts')};\nexport * as G from ${q('src/core/grammar.ts')};\nexport * as LT from ${q('src/core/longturn.ts')};\nexport * from ${q('src/data/life/index.ts')};`
);
await build({ entryPoints: [entry], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'silent' });
const { L, G, LT, RETELLS, QA_ITEMS, LIFE_TOPICS } = await import(pathToFileURL(outfile).href);

const kokoro = JSON.parse(readFileSync(path.join(root, 'tools/voices.kokoro.json'), 'utf8')).roles;
const eleven = JSON.parse(readFileSync(path.join(root, 'tools/voices.config.json'), 'utf8'));
const elevenRoles = new Set(Object.entries(eleven.roles ?? eleven).filter(([, v]) => v && typeof v === 'object' && v.voiceId).map(([k]) => k));
const topicIds = new Set(LIFE_TOPICS.map((t) => t.id));
const wc = (s) => s.trim().split(/\s+/).length;
const grammarOk = (s, where) => {
  const errs = G.grammarErrors(G.findGrammarIssues(s));
  assert.equal(errs.length, 0, `${where}: câu mẫu bị báo lỗi ngữ pháp: "${s}" → ${errs.map((e) => e.id ?? e.rule ?? e.message).join(', ')}`);
};

/* ---------- Chủ đề ---------- */
assert.equal(LIFE_TOPICS.length, 12);

/* ---------- Nghe rồi kể lại ---------- */
const ids = new Set();
for (const t of RETELLS) {
  const where = `retell ${t.id}`;
  assert.ok(!ids.has(t.id), `${where}: trùng id`);
  ids.add(t.id);
  assert.ok(topicIds.has(t.topic), `${where}: chủ đề lạ ${t.topic}`);
  assert.ok(kokoro[t.speaker], `${where}: vai ${t.speaker} chưa có giọng Kokoro`);
  assert.ok(!elevenRoles.has(t.speaker), `${where}: vai ${t.speaker} thuộc ElevenLabs, thêm câu sẽ đưa cả vai về Kokoro`);
  assert.ok(t.lines.length >= 8 && t.lines.length <= 12, `${where}: ${t.lines.length} dòng`);
  const words = t.lines.reduce((a, x) => a + wc(x.en), 0);
  assert.ok(words >= 100 && words <= 175, `${where}: đoạn nghe ${words} từ (cần 100–175)`);
  for (const x of t.lines) assert.ok(x.vi && x.vi.length > 5, `${where}: thiếu bản dịch`);
  assert.equal(t.ideas.length, 5, `${where}: cần 5 ý`);
  t.ideas.forEach((idea, k) => {
    const cov = LT.coverIdeas([idea], idea.say);
    assert.ok(cov[0], `${where}: câu mẫu ý ${k + 1} không trúng ý của nó: "${idea.say}"`);
    grammarOk(idea.say, `${where} ý ${k + 1}`);
  });
  const model = L.retellModel(t);
  const s = L.scoreRetell(t, [model], 40, 1, false);
  assert.equal(s.stars, 3, `${where}: bài kể mẫu chỉ được ${s.stars} sao (${s.hit}/5 ý, ${s.words} từ)`);
  // Kể lạc đề thì không qua
  const off = L.scoreRetell(t, ['I like to play football with my friends on Sunday afternoons in the park near my house.'], 20);
  assert.ok(off.stars <= 1, `${where}: kể lạc đề mà được ${off.stars} sao`);
}
assert.ok(RETELLS.length >= 24, `cần ít nhất 24 bài kể lại, có ${RETELLS.length}`);
for (const tp of topicIds) assert.ok(RETELLS.filter((t) => t.topic === tp).length >= 2, `chủ đề ${tp} thiếu bài kể lại`);

// Hạ sao: nghe nhiều lần, xem lời
const t0 = RETELLS[0];
assert.equal(L.scoreRetell(t0, [L.retellModel(t0)], 40, 3).stars, 2, 'nghe 3 lần thì tối đa 2 sao');
assert.equal(L.scoreRetell(t0, [L.retellModel(t0)], 40, 1, true).stars, 1, 'xem lời thì tối đa 1 sao');
assert.equal(L.scoreRetell(t0, ['Maya called.'], 3).stars, 0);
assert.ok(L.retellAdvice(t0, L.scoreRetell(t0, ['Maya called because the Italian restaurant is closed.'], 10)).length >= 1);

/* ---------- Hỏi đáp nhanh ---------- */
const qids = new Set();
const OFF = 'Elephants are large grey animals that have long trunks and big ears.';
for (const it of QA_ITEMS) {
  const where = `qa ${it.id}`;
  assert.ok(!qids.has(it.id), `${where}: trùng id`);
  qids.add(it.id);
  assert.ok(topicIds.has(it.topic), `${where}: chủ đề lạ`);
  assert.ok(kokoro[it.asker] && !elevenRoles.has(it.asker), `${where}: vai hỏi ${it.asker} không hợp lệ`);
  const n = wc(it.sample);
  assert.ok(n >= 22 && n <= 55, `${where}: câu mẫu ${n} từ (cần 22–55)`);
  grammarOk(it.sample, where);
  grammarOk(it.q, `${where} (câu hỏi)`);
  const s = L.scoreQa(it, [it.sample]);
  assert.equal(s.stars, 3, `${where}: câu mẫu chỉ được ${s.stars} sao (đúng trọng tâm: ${s.direct}, mở rộng: ${s.extend.join('/')})`);
  const off = L.scoreQa(it, [OFF]);
  assert.ok(!off.direct, `${where}: câu lạc đề vẫn được coi là đúng trọng tâm`);
  assert.ok(off.stars <= 1);
  assert.ok(it.frames.length >= 1);
}
assert.equal(QA_ITEMS.length, 60);
for (const tp of topicIds) assert.equal(QA_ITEMS.filter((x) => x.topic === tp).length, 5, `chủ đề ${tp} cần 5 câu hỏi`);

const it0 = QA_ITEMS.find((x) => x.id === 'weekend-46') ?? QA_ITEMS[45];
assert.equal(L.scoreQa(it0, ['Yes.']).stars, 0, 'trả lời một từ: 0 sao');
const short = L.scoreQa(QA_ITEMS[0], ['For breakfast I usually have bread and an egg at home.']);
assert.equal(short.stars, 2, 'đúng trọng tâm, 9–21 từ: 2 sao');
const noReason = L.scoreQa(QA_ITEMS[0], ['For breakfast I usually have bread and an egg and a cup of black coffee at home with my family every day of the week.']);
assert.equal(noReason.stars, 2, 'dài nhưng không có lý do hay ví dụ: 2 sao');
assert.ok(L.qaAdvice(QA_ITEMS[0], noReason).some((a) => a.includes('because')));
// Chọn phương án tốt nhất trong các phương án máy nghe được
assert.equal(L.scoreQa(QA_ITEMS[0], ['for', QA_ITEMS[0].sample]).stars, 3);

/* ---------- Tiến độ ---------- */
let r = L.recordLife({}, 'retell', 'x', 2);
assert.equal(r.xp, 13);
r = L.recordLife(r.progress, 'retell', 'x', 1);
assert.equal(r.progress.retell.x.stars, 2);
assert.equal(r.progress.retell.x.tries, 2);
assert.equal(r.xp, 1, 'không lên sao thì chỉ 1 XP');
r = L.recordLife(r.progress, 'qa', 'y', 0);
assert.equal(r.xp, 0);

console.log(`life: ok (${LIFE_TOPICS.length} chủ đề, ${RETELLS.length} bài kể lại, ${QA_ITEMS.length} câu hỏi)`);
