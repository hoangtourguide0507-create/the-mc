/**
 * Đồng bộ tiến trình giữa nhiều máy (luật thuần, không gọi mạng). Phần gọi GitHub Gist và lịch chạy ở `syncService.ts`.
 *
 * Bản đồng bộ là ảnh chụp một số khoá localStorage (`SYNC_KEYS`). Khi hai máy cùng đổi, `merge3` gộp ba chiều:
 * `base` là bản đã đồng bộ lần trước (máy này nhớ ở `mclife.sync.base`), `local` là bản trên máy, `remote` là bản trên Gist.
 * - Chỉ một bên đổi so với `base`: lấy bên đổi.
 * - Cả hai cùng đổi: object gộp từng khoá; mảng gộp như tập hợp (mục đã xoá ở một bên thì bỏ); số lấy lớn hơn
 *   (sao, XP, số lần, hộp ôn đều chỉ tăng); true thắng false; chữ lấy bên mới lưu hơn.
 * - Vài nhóm số đi liền nhau phải lấy nguyên một bên (`WHOLE_RULES`), ví dụ cấp và điểm trong cấp.
 * Không đồng bộ: khoá AI, nền sáng/tối, tốc độ nghe, câu trả lời AI đã nhớ (riêng từng máy).
 */

/** Khoá localStorage được đồng bộ. */
export const SYNC_KEYS = ['mclife.v2', 'mclife.tour.progress', 'mclife.talk.best', 'mclife.guide.seen'] as const;
export type SyncKey = (typeof SYNC_KEYS)[number];
export type SyncData = Partial<Record<SyncKey, unknown>>;

/** Trường trong bản lưu game thuộc riêng từng máy (giọng trình duyệt đã chọn): không gửi lên, không ghi đè. */
export const LOCAL_FIELDS: Partial<Record<SyncKey, string[]>> = { 'mclife.v2': ['voiceURI'] };

/** Tên file trong Gist riêng tư của người học. */
export const SYNC_FILE = 'mclife-sync.json';

export interface SyncDoc {
  v: 1;
  /** Thời điểm lưu (ms) */
  savedAt: number;
  /** Mã ngẫu nhiên của máy lưu, để hiện "máy khác vừa cập nhật" */
  device: string;
  data: SyncData;
}

/** Giới hạn độ dài một số mảng sau khi gộp (giống giới hạn trong store). */
const ARRAY_CAPS: Record<string, number> = {
  'mclife.v2.noteSkip': 200,
  'mclife.v2.learn.weekly.history': 12,
};
/** Mảng ngắn chỉ giữ các mục gần nhất: gộp xong lấy tối đa chừng này mục cuối. */
export const RECENT_ARRAYS: Record<string, number> = {
  'mclife.v2.pron.recent': 5, // = PRON_RECENT_WINDOW (test kiểm)
};

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);

/** So sánh sâu hai giá trị JSON. */
export function isEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== typeof b || a === null || b === null || typeof a !== 'object') return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) {
    const bb = b as unknown[];
    return a.length === bb.length && a.every((v, i) => isEqual(v, bb[i]));
  }
  const ka = Object.keys(a as Obj).filter((k) => (a as Obj)[k] !== undefined);
  const kb = Object.keys(b as Obj).filter((k) => (b as Obj)[k] !== undefined);
  if (ka.length !== kb.length) return false;
  return ka.every((k) => isEqual((a as Obj)[k], (b as Obj)[k]));
}

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** Nhóm giá trị phải lấy nguyên một bên khi cả hai máy cùng đổi; trả về bên được chọn (hoặc bản ghép). */
const WHOLE_RULES: Record<string, (local: Obj, remote: Obj, localNewer: boolean) => Obj> = {
  // Cấp và điểm trong cấp: điểm về 0 khi lên cấp, nên so cấp trước rồi mới so điểm
  'mclife.v2.charisma': (l, r) => (num(l.lv) !== num(r.lv) ? (num(l.lv) > num(r.lv) ? l : r) : num(l.pts) >= num(r.pts) ? l : r),
  // Danh tiếng là trung bình trượt: lấy bên đã tính nhiều show hơn
  'mclife.v2.rep': (l, r, newer) => (num(l.n) !== num(r.n) ? (num(l.n) > num(r.n) ? l : r) : newer ? l : r),
  // Chuỗi ngày: lấy bên học gần đây hơn, giữ kỷ lục lớn nhất. Hai máy học nối tiếp nhau (cùng ngày hoặc ngày liền kề)
  // thì nối chuỗi: máy cũ 30 ngày tới hôm qua + máy mới học hôm nay (đếm 1) = 31, không tụt về 1.
  'mclife.v2.streak': (l, r, newer) => {
    const ll = String(l.last ?? '');
    const rl = String(r.last ?? '');
    const pick = ll !== rl ? (ll > rl ? l : r) : num(l.count) !== num(r.count) ? (num(l.count) > num(r.count) ? l : r) : newer ? l : r;
    const other = pick === l ? r : l;
    const gap = dayGap(String(other.last ?? ''), String(pick.last ?? ''));
    const count = gap !== null && gap <= 1 ? Math.max(num(pick.count), num(other.count) + gap) : num(pick.count);
    return { ...pick, count, best: Math.max(num(l.best), num(r.best), count) };
  },
};

/** Số ngày từ `a` tới `b` (dạng YYYY-MM-DD); null nếu thiếu hoặc sai dạng. */
function dayGap(a: string, b: string): number | null {
  const t = (s: string) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) : NaN);
  const d = Math.round((t(b) - t(a)) / 86_400_000);
  return Number.isFinite(d) ? d : null;
}

const keyOf = (v: unknown) => JSON.stringify(v);

function mergeArrays(path: string, base: unknown, local: unknown[], remote: unknown[]): unknown[] {
  const baseSet = new Set(Array.isArray(base) ? base.map(keyOf) : []);
  const localSet = new Set(local.map(keyOf));
  const remoteSet = new Set(remote.map(keyOf));
  const out: unknown[] = [];
  const seen = new Set<string>();
  const push = (v: unknown) => {
    const k = keyOf(v);
    if (seen.has(k)) return;
    seen.add(k);
    out.push(v);
  };
  // Giữ thứ tự của máy này, bỏ mục mà máy kia đã xoá; rồi thêm mục mới của máy kia
  for (const v of local) if (!(baseSet.has(keyOf(v)) && !remoteSet.has(keyOf(v)))) push(v);
  for (const v of remote) if (!localSet.has(keyOf(v)) && !baseSet.has(keyOf(v))) push(v);
  const cap = ARRAY_CAPS[path] ?? RECENT_ARRAYS[path];
  return cap && out.length > cap ? out.slice(-cap) : out;
}

/**
 * Gộp ba chiều một giá trị JSON. `base` là undefined khi chưa từng đồng bộ (gộp hai bên như nhau).
 * `localNewer`: bản trên máy được lưu sau bản trên Gist (dùng cho chữ và trường hợp hoà).
 */
export function merge3(base: unknown, local: unknown, remote: unknown, localNewer: boolean, path = ''): unknown {
  if (isEqual(local, remote)) return local;
  if (base !== undefined && isEqual(local, base)) return remote;
  if (base !== undefined && isEqual(remote, base)) return local;
  // Một bên chưa có (hoặc đã xoá trong khi bên kia sửa): giữ bên có dữ liệu
  if (local === undefined) return remote;
  if (remote === undefined) return local;

  if (isObj(local) && isObj(remote)) {
    const rule = WHOLE_RULES[path];
    if (rule) return rule(local, remote, localNewer);
    const b = isObj(base) ? base : undefined;
    const out: Obj = {};
    const keys = new Set([...Object.keys(local), ...Object.keys(remote)]);
    for (const k of keys) {
      const v = merge3(b?.[k], local[k], remote[k], localNewer, path ? `${path}.${k}` : k);
      if (v !== undefined) out[k] = v;
    }
    return out;
  }
  if (Array.isArray(local) && Array.isArray(remote)) return mergeArrays(path, base, local, remote);
  if (typeof local === 'number' && typeof remote === 'number') return Math.max(local, remote);
  if (typeof local === 'boolean' && typeof remote === 'boolean') return local || remote;
  // Chữ rỗng hoặc null (máy mới, chưa chọn) không đè lên giá trị thật của máy kia
  const blank = (v: unknown) => v === null || v === '';
  if (blank(local) !== blank(remote)) return blank(local) ? remote : local;
  return localNewer ? local : remote;
}

/** Gộp dữ liệu của hai bản đồng bộ. `base` null khi máy này chưa từng đồng bộ. */
export function mergeData(base: SyncData | null, local: SyncDoc, remote: SyncDoc | null): SyncData {
  if (!remote) return local.data;
  const localNewer = local.savedAt >= remote.savedAt;
  const out: SyncData = {};
  for (const k of SYNC_KEYS) {
    const v = merge3(base ? base[k] : undefined, local.data[k], remote.data[k], localNewer, k);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

/** Đọc bản đồng bộ từ chữ trong Gist; hỏng hoặc sai dạng thì trả về null. */
export function parseDoc(text: string | null | undefined): SyncDoc | null {
  if (!text) return null;
  try {
    const d = JSON.parse(text);
    if (!isObj(d) || d.v !== 1 || !isObj(d.data)) return null;
    const data: SyncData = {};
    for (const k of SYNC_KEYS) if (d.data[k] !== undefined) data[k] = d.data[k];
    return { v: 1, savedAt: num(d.savedAt), device: String(d.device ?? ''), data };
  } catch {
    return null;
  }
}

/** Đọc các khoá đồng bộ từ một kho kiểu localStorage. Khoá hỏng thì bỏ qua. */
export function readData(get: (k: string) => string | null): SyncData {
  const data: SyncData = {};
  for (const k of SYNC_KEYS) {
    const raw = get(k);
    if (raw == null) continue;
    try {
      const v = JSON.parse(raw);
      const own = LOCAL_FIELDS[k];
      if (own && isObj(v)) for (const f of own) delete v[f];
      data[k] = v;
    } catch {
      // bỏ khoá hỏng
    }
  }
  return data;
}

/** Ghép lại trường riêng của máy (LOCAL_FIELDS) vào giá trị sắp ghi xuống máy. */
export function withLocalFields(k: SyncKey, value: unknown, currentRaw: string | null): unknown {
  const own = LOCAL_FIELDS[k];
  if (!own || !isObj(value) || !currentRaw) return value;
  try {
    const cur = JSON.parse(currentRaw);
    if (!isObj(cur)) return value;
    const out: Obj = { ...value };
    for (const f of own) if (f in cur) out[f] = cur[f];
    return out;
  } catch {
    return value;
  }
}

/** Nhận dạng sơ bộ token GitHub dán vào (classic `ghp_`, fine-grained `github_pat_`). */
export function looksLikeToken(s: string): boolean {
  return /^(ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{40,})$/.test(s.trim());
}
