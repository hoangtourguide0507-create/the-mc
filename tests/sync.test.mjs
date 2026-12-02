// Kiểm thử đồng bộ nhiều máy: luật gộp (src/core/sync.ts) và một vòng đồng bộ giả lập hai máy với Gist giả
// (src/core/syncService.ts). Chạy: npm run test:sync
import { build } from 'esbuild';
import os from 'node:os';
import path from 'node:path';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bundle = async (entry, name) => {
  const outfile = path.join(os.tmpdir(), `mc-${name}-${process.pid}.mjs`);
  await build({ entryPoints: [path.join(root, entry)], bundle: true, format: 'esm', platform: 'node', outfile, logLevel: 'silent', define: { __APP_BUILD__: '"test"' }, loader: { '.css': 'empty' } });
  return outfile;
};
const S = await import(pathToFileURL(await bundle('src/core/sync.ts', 'sync')).href);

/* ---------- merge3: chỉ một bên đổi ---------- */
assert.deepEqual(S.merge3({ a: 1 }, { a: 1 }, { a: 2 }, true), { a: 2 }, 'chỉ máy kia đổi: lấy máy kia');
assert.deepEqual(S.merge3({ a: 1 }, { a: 3 }, { a: 1 }, false), { a: 3 }, 'chỉ máy này đổi: giữ máy này');
assert.deepEqual(S.merge3({ a: 5 }, { a: 5 }, { a: 2 }, true), { a: 2 }, 'một bên đổi thì lấy bên đổi, kể cả khi số giảm (ví dụ hộp ôn tụt)');

/* ---------- cả hai cùng đổi ---------- */
const base = { xp: 100, stats: { bestStars: { a: 1 } }, notes: { hello: { box: 1, memo: 'x' }, bye: { box: 2 } }, learned: ['a', 'b'] };
const phone = { xp: 140, stats: { bestStars: { a: 3 } }, notes: { hello: { box: 2, memo: 'x' }, bye: { box: 2 }, new1: { box: 0 } }, learned: ['a', 'b', 'c'] };
const ipad = { xp: 120, stats: { bestStars: { a: 1, b: 2 } }, notes: { hello: { box: 1, memo: 'y' } }, learned: ['a', 'd'] };
const m = S.merge3(base, phone, ipad, true);
assert.equal(m.xp, 140, 'số lấy lớn hơn');
assert.deepEqual(m.stats.bestStars, { a: 3, b: 2 }, 'sao từng bài lấy cao nhất, bài mới của máy kia được thêm');
assert.ok(m.notes.new1, 'từ mới ghi ở máy này còn');
assert.ok(!('bye' in m.notes), 'từ đã xoá ở máy kia (máy này không sửa) thì xoá');
assert.deepEqual(m.notes.hello, { box: 2, memo: 'y' }, 'cùng một từ: gộp từng trường (hộp ôn ở máy này, ghi chú sửa ở máy kia)');
assert.deepEqual(m.learned, ['a', 'c', 'd'], 'mảng: bỏ mục máy kia đã xoá, thêm mục mới của cả hai');

// Một bên xoá, bên kia sửa: giữ bản sửa
assert.deepEqual(S.merge3({ n: { box: 1 } }, {}, { n: { box: 2 } }, true), { n: { box: 2 } });

// Chưa từng đồng bộ (không có base): gộp hai bên, không xoá gì
const first = S.merge3(undefined, { xp: 10, learned: ['a'], dayDate: '', voiceURI: null }, { xp: 50, learned: ['b'], dayDate: '2026-12-01', voiceURI: 'x' }, true);
assert.deepEqual(first, { xp: 50, learned: ['a', 'b'], dayDate: '2026-12-01', voiceURI: 'x' }, 'máy mới (chữ rỗng, null) không đè giá trị thật');

// Chữ: bên lưu sau thắng; true thắng false
assert.equal(S.merge3('a', 'b', 'c', true), 'b');
assert.equal(S.merge3('a', 'b', 'c', false), 'c');
assert.equal(S.merge3(false, false, true, true), true);

/* ---------- nhóm lấy nguyên một bên ---------- */
const cha = (l, r) => S.merge3({ lv: 1, pts: 0 }, l, r, true, 'mclife.v2.charisma');
assert.deepEqual(cha({ lv: 3, pts: 5 }, { lv: 2, pts: 90 }), { lv: 3, pts: 5 }, 'cấp cao hơn thắng, không ghép điểm của cấp thấp');
assert.deepEqual(cha({ lv: 2, pts: 10 }, { lv: 2, pts: 40 }), { lv: 2, pts: 40 });
assert.deepEqual(S.merge3({ avg: 2, n: 4 }, { avg: 2.5, n: 6 }, { avg: 1, n: 5 }, false, 'mclife.v2.rep'), { avg: 2.5, n: 6 }, 'danh tiếng lấy bên tính nhiều show hơn');
assert.deepEqual(
  S.merge3({ count: 3, best: 3, last: '2026-11-30' }, { count: 4, best: 4, last: '2026-12-01' }, { count: 1, best: 6, last: '2026-12-02' }, true, 'mclife.v2.streak'),
  { count: 1, best: 6, last: '2026-12-02' },
  'chuỗi ngày theo ngày học gần nhất, kỷ lục giữ lớn nhất'
);

/* ---------- giới hạn mảng ---------- */
const pronSrc = readFileSync(path.join(root, 'src/data/pronunciation.ts'), 'utf8');
const win = Number(/PRON_RECENT_WINDOW = (\d+)/.exec(pronSrc)[1]);
assert.equal(S.RECENT_ARRAYS['mclife.v2.pron.recent'], win, 'giới hạn pron.recent khớp PRON_RECENT_WINDOW');
const rec = S.merge3([], ['a', 'b', 'c'], ['d', 'e', 'f'], true, 'mclife.v2.pron.recent');
assert.equal(rec.length, win);

/* ---------- mergeData, parseDoc, readData ---------- */
const doc = (savedAt, data) => ({ v: 1, savedAt, device: 'x', data });
assert.deepEqual(S.mergeData(null, doc(1, { 'mclife.v2': { xp: 1 } }), null), { 'mclife.v2': { xp: 1 } }, 'chưa có bản trên Gist: dùng bản trên máy');
assert.deepEqual(S.mergeData(null, doc(1, {}), doc(2, { 'mclife.talk.best': { t1: 3 } })), { 'mclife.talk.best': { t1: 3 } }, 'máy mới nhận toàn bộ');
assert.equal(S.parseDoc('{bad'), null);
assert.equal(S.parseDoc(JSON.stringify({ v: 2, data: {} })), null);
assert.deepEqual(S.parseDoc(JSON.stringify({ v: 1, savedAt: 5, device: 'd', data: { 'mclife.v2': { xp: 2 }, 'mclife.ai.key': 'secret' } })).data, { 'mclife.v2': { xp: 2 } }, 'chỉ đọc khoá được đồng bộ');
const store = { 'mclife.v2': '{"xp":3}', 'mclife.ai.key': 'gsk_x', 'mclife.ui.theme': 'dark', 'mclife.guide.seen': 'hỏng' };
assert.deepEqual(S.readData((k) => store[k] ?? null), { 'mclife.v2': { xp: 3 } }, 'không đọc khoá AI, nền, khoá hỏng');
assert.ok(!S.SYNC_KEYS.includes('mclife.ai.key') && !S.SYNC_KEYS.includes('mclife.sync.token'), 'không bao giờ đồng bộ khoá AI hay token');
assert.ok(S.looksLikeToken('ghp_' + 'a'.repeat(36)));
assert.ok(S.looksLikeToken('github_pat_' + 'A1_'.repeat(20)));
assert.ok(!S.looksLikeToken('gsk_abc'));

/* ---------- Vòng đồng bộ giả lập: hai máy, một Gist giả ---------- */
// Hai máy chạy cùng một bản syncService nhưng mỗi máy một localStorage và một store; đổi máy bằng cách tráo localStorage
// rồi nạp lại module (mỗi lần nạp là một máy vừa mở game).
const gist = { id: null, content: null, patches: 0 };
globalThis.fetch = async (url, init = {}) => {
  const u = new URL(url);
  const json = (status, body) => ({ ok: status < 300, status, headers: new Map([['x-oauth-scopes', 'gist']]), json: async () => body, text: async () => JSON.stringify(body) });
  assert.equal(init.cache, 'no-store', 'không dùng bản đệm của trình duyệt');
  if (u.pathname === '/user') return json(200, { login: 'hoang' });
  if (u.pathname === '/gists' && (init.method ?? 'GET') === 'GET') return json(200, gist.id ? [{ id: gist.id, files: { 'mclife-sync.json': {} } }] : []);
  if (u.pathname === '/gists' && init.method === 'POST') {
    gist.id = 'g1';
    gist.content = JSON.parse(init.body).files['mclife-sync.json'].content;
    return json(201, { id: 'g1' });
  }
  if (u.pathname === '/gists/g1' && init.method === 'PATCH') {
    gist.patches += 1;
    gist.content = JSON.parse(init.body).files['mclife-sync.json'].content;
    return json(200, {});
  }
  if (u.pathname === '/gists/g1') return json(200, { files: { 'mclife-sync.json': { content: gist.content } } });
  return json(404, {});
};
const makeStorage = () => {
  const m = new Map();
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
};
globalThis.document = { visibilityState: 'visible', addEventListener() {}, documentElement: { dataset: {} } };
const svcFile = await bundle('src/core/syncService.ts', 'syncsvc');
let loadN = 0;
async function openDevice(storage) {
  globalThis.localStorage = storage;
  globalThis.window = { localStorage: storage, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, location: { search: '' }, addEventListener() {} };
  const mod = await import(`${pathToFileURL(svcFile).href}?n=${loadN++}`);
  let applied = 0;
  mod.initSync({ canApply: () => true, onApplied: () => (applied += 1), save() {}, load: (raw) => raw });
  for (let i = 0; i < 200 && mod.syncStatus().phase === 'busy'; i++) await new Promise((r) => setTimeout(r, 1));
  return { mod, applied: () => applied };
}
const token = 'ghp_' + 'z'.repeat(36);
const phoneLs = makeStorage();
const ipadLs = makeStorage();

// Điện thoại: đã có tiến độ, kết nối lần đầu → tạo Gist
phoneLs.setItem('mclife.v2', JSON.stringify({ v: 2, xp: 300, charisma: { lv: 3, pts: 10 }, notes: { welcome: { key: 'welcome', box: 1 } } }));
phoneLs.setItem('mclife.ai.key', 'gsk_secret');
let dev = await openDevice(phoneLs);
await dev.mod.connectSync(token);
assert.equal(gist.id, 'g1');
assert.equal(JSON.parse(gist.content).data['mclife.v2'].xp, 300);
assert.ok(!gist.content.includes('gsk_secret') && !gist.content.includes(token), 'Gist không chứa khoá AI hay token');

// iPad: máy mới, kết nối → tìm thấy Gist, nhận tiến độ của điện thoại
dev = await openDevice(ipadLs);
await dev.mod.connectSync(token);
let ipadState = JSON.parse(ipadLs.getItem('mclife.v2'));
assert.equal(ipadState.xp, 300, 'máy mới nhận tiến độ');
assert.deepEqual(ipadState.charisma, { lv: 3, pts: 10 });
assert.ok(ipadState.notes.welcome);
assert.equal(dev.applied(), 1, 'báo app vẽ lại sau khi nhận');

// iPad học thêm, đồng bộ
ipadState.xp = 360;
ipadState.notes.applause = { key: 'applause', box: 0 };
ipadLs.setItem('mclife.v2', JSON.stringify(ipadState));
await dev.mod.syncNow('manual');
assert.equal(JSON.parse(gist.content).data['mclife.v2'].xp, 360);

// Điện thoại mở lại: chưa học gì thêm → nhận bản của iPad
const phoneLocal = JSON.parse(phoneLs.getItem('mclife.v2'));
phoneLocal.notes.offline = { key: 'offline', box: 0 }; // học offline trên điện thoại trong lúc đó
phoneLs.setItem('mclife.v2', JSON.stringify(phoneLocal));
dev = await openDevice(phoneLs); // mở game: tự đồng bộ ('start')
const phoneState = JSON.parse(phoneLs.getItem('mclife.v2'));
assert.equal(phoneState.xp, 360);
assert.ok(phoneState.notes.applause && phoneState.notes.offline && phoneState.notes.welcome, 'gộp từ của cả hai máy');
assert.ok(JSON.parse(gist.content).data['mclife.v2'].notes.offline, 'từ học offline được đẩy lên');

// Không an toàn để ghi (đang trong bài): không ghi, không đẩy
const before = gist.patches;
gist.content = JSON.stringify({ ...JSON.parse(gist.content), data: { ...JSON.parse(gist.content).data, 'mclife.talk.best': { t9: 3 } } });
globalThis.localStorage = phoneLs;
globalThis.window.localStorage = phoneLs;
const blocked = await import(`${pathToFileURL(svcFile).href}?n=${loadN++}`);
blocked.initSync({ canApply: () => false, onApplied() {}, save() {}, load: (raw) => raw });
await blocked.syncNow('manual');
await new Promise((r) => setTimeout(r, 0));
assert.equal(phoneLs.getItem('mclife.talk.best'), null);
assert.equal(gist.patches, before);
assert.equal(blocked.syncStatus().phase, 'waiting');

// Token sai
dev = await openDevice(makeStorage());
const realFetch = globalThis.fetch;
globalThis.fetch = async () => ({ ok: false, status: 401, headers: new Map(), json: async () => ({}) });
await assert.rejects(dev.mod.connectSync(token), /không đúng hoặc đã hết hạn/);
globalThis.fetch = realFetch;

console.log('sync: OK');
