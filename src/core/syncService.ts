/**
 * Đồng bộ tự động qua một GitHub Gist riêng tư của người học (luật gộp ở `sync.ts`).
 * Người học dán token GitHub (quyền `gist`) một lần trên mỗi máy; sau đó game tự đồng bộ khi mở,
 * khi quay lại ứng dụng, khi chuyển tab, khi tiến độ đổi (kiểm mỗi 15 giây) và khi rời ứng dụng.
 *
 * Bản từ máy khác chỉ được ghi vào máy này ở "điểm an toàn" (`canApply` do app.ts quyết định: không đang trong bài,
 * không đang giữa một mục luyện tập); chưa an toàn thì chờ lần sau, không đẩy gì lên để khỏi mất tiến độ của máy kia.
 * Token, mã Gist và bản gốc lần đồng bộ trước nằm ở localStorage `mclife.sync.*`, không bao giờ nằm trong mã nguồn.
 */
import { SYNC_FILE, SYNC_KEYS, isEqual, mergeData, parseDoc, readData, withLocalFields, type SyncData, type SyncDoc } from './sync';

const TOKEN_KEY = 'mclife.sync.token';
const LOGIN_KEY = 'mclife.sync.login';
const GIST_KEY = 'mclife.sync.gist';
const BASE_KEY = 'mclife.sync.base';
const DEVICE_KEY = 'mclife.sync.device';
const LAST_KEY = 'mclife.sync.last';
const API = 'https://api.github.com';
const GIST_DESC = 'MC Life · English Stage: tiến trình học (đồng bộ tự động)';
/** Chu kỳ kiểm tiến độ đổi */
const POLL_MS = 15_000;
/** Chuyển tab hay quay lại ứng dụng liên tục thì chỉ hỏi Gist tối đa một lần mỗi chừng này */
const THROTTLE_MS = 20_000;

export type SyncTrigger = 'start' | 'resume' | 'tab' | 'auto' | 'hide' | 'manual';
export interface SyncStatus {
  /** off: chưa kết nối; busy: đang đồng bộ; waiting: có bản mới từ máy khác, chờ điểm an toàn */
  phase: 'off' | 'idle' | 'busy' | 'waiting' | 'error';
  login: string;
  lastAt: number;
  error: string;
}

const ls = {
  get(k: string): string | null {
    try {
      return localStorage.getItem(k);
    } catch {
      return null;
    }
  },
  set(k: string, v: string) {
    try {
      localStorage.setItem(k, v);
    } catch {
      // hết dung lượng hoặc chế độ riêng tư
    }
  },
  del(k: string) {
    try {
      localStorage.removeItem(k);
    } catch {
      // bỏ qua
    }
  },
};

class SyncError extends Error {}

let status: SyncStatus = { phase: 'off', login: '', lastAt: 0, error: '' };
const listeners = new Set<(s: SyncStatus) => void>();
function setStatus(patch: Partial<SyncStatus>) {
  status = { ...status, ...patch };
  for (const fn of listeners) fn(status);
}
export function onSyncStatus(fn: (s: SyncStatus) => void): () => void {
  listeners.add(fn);
  fn(status);
  return () => listeners.delete(fn);
}
export const syncStatus = () => status;

export const getSyncToken = () => ls.get(TOKEN_KEY) ?? '';

function deviceId(): string {
  let id = ls.get(DEVICE_KEY);
  if (!id) {
    id = Math.random().toString(36).slice(2, 10);
    ls.set(DEVICE_KEY, id);
  }
  return id;
}

async function gh(path: string, init: RequestInit = {}, token = getSyncToken()): Promise<Response> {
  let res: Response;
  try {
    res = await fetch(`${API}${path}`, {
      ...init,
      cache: 'no-store',
      headers: {
        Accept: 'application/vnd.github+json',
        Authorization: `Bearer ${token}`,
        ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      },
    });
  } catch {
    throw new SyncError('Không kết nối được mạng. Game sẽ tự thử lại.');
  }
  if (res.status === 401) throw new SyncError('Mã GitHub không đúng hoặc đã hết hạn. Hãy dán mã mới.');
  if (res.status === 403 || res.status === 429) {
    const left = res.headers.get('x-ratelimit-remaining');
    throw new SyncError(left === '0' ? 'GitHub đang giới hạn số lần gọi. Game sẽ tự thử lại sau.' : 'Mã GitHub chưa có quyền Gist. Hãy tạo mã mới có đánh dấu "gist".');
  }
  return res;
}

/** Kiểm token và lấy tên tài khoản. */
async function whoAmI(token: string): Promise<string> {
  const res = await gh('/user', {}, token);
  if (!res.ok) throw new SyncError(`GitHub báo lỗi ${res.status}.`);
  const scopes = res.headers.get('x-oauth-scopes');
  // Token classic báo danh sách quyền; thiếu "gist" thì không ghi được
  if (scopes != null && !scopes.split(',').map((s) => s.trim()).includes('gist')) {
    throw new SyncError('Mã này chưa có quyền "gist". Hãy tạo mã mới và đánh dấu ô gist.');
  }
  const user = (await res.json()) as { login?: string };
  return user.login ?? '';
}

function localDoc(): SyncDoc {
  return { v: 1, savedAt: Date.now(), device: deviceId(), data: readData(ls.get) };
}

async function findGist(): Promise<string | null> {
  const saved = ls.get(GIST_KEY);
  if (saved) return saved;
  // Máy thứ hai: tìm Gist mà máy đầu đã tạo
  for (let page = 1; page <= 5; page++) {
    const res = await gh(`/gists?per_page=100&page=${page}`);
    if (!res.ok) throw new SyncError(`GitHub báo lỗi ${res.status} khi tìm bản đồng bộ.`);
    const list = (await res.json()) as { id: string; files: Record<string, unknown> }[];
    const hit = list.find((g) => g.files && SYNC_FILE in g.files);
    if (hit) {
      ls.set(GIST_KEY, hit.id);
      return hit.id;
    }
    if (list.length < 100) break;
  }
  return null;
}

async function createGist(doc: SyncDoc): Promise<string> {
  const res = await gh('/gists', { method: 'POST', body: JSON.stringify({ description: GIST_DESC, public: false, files: { [SYNC_FILE]: { content: JSON.stringify(doc) } } }) });
  if (!res.ok) throw new SyncError(`Không tạo được bản đồng bộ (lỗi ${res.status}).`);
  const { id } = (await res.json()) as { id: string };
  ls.set(GIST_KEY, id);
  return id;
}

async function fetchRemote(id: string): Promise<SyncDoc | null | 'gone'> {
  const res = await gh(`/gists/${id}`);
  if (res.status === 404) return 'gone';
  if (!res.ok) throw new SyncError(`GitHub báo lỗi ${res.status} khi tải bản đồng bộ.`);
  const gist = (await res.json()) as { files: Record<string, { content?: string; truncated?: boolean; raw_url?: string }> };
  const file = gist.files?.[SYNC_FILE];
  if (!file) return null;
  if (file.truncated && file.raw_url) {
    try {
      return parseDoc(await (await fetch(file.raw_url, { cache: 'no-store' })).text());
    } catch {
      throw new SyncError('Không tải được bản đồng bộ. Game sẽ tự thử lại.');
    }
  }
  return parseDoc(file.content);
}

async function pushRemote(id: string, doc: SyncDoc, keepalive: boolean): Promise<void> {
  const body = JSON.stringify({ files: { [SYNC_FILE]: { content: JSON.stringify(doc) } } });
  // keepalive giúp lần lưu lúc rời ứng dụng chạy xong, nhưng trình duyệt chỉ cho thân dưới 64 KB
  const res = await gh(`/gists/${id}`, { method: 'PATCH', body, keepalive: keepalive && body.length < 60_000 });
  if (!res.ok) throw new SyncError(`Không lưu được lên GitHub (lỗi ${res.status}).`);
}

function readBase(): SyncData | null {
  const raw = ls.get(BASE_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as SyncData;
  } catch {
    return null;
  }
}

function writeData(data: Partial<Record<(typeof SYNC_KEYS)[number], unknown>>) {
  for (const k of SYNC_KEYS) {
    if (data[k] === undefined) ls.del(k);
    else ls.set(k, JSON.stringify(withLocalFields(k, data[k], ls.get(k))));
  }
}

/* ---------- Lịch chạy ---------- */
/** Do app.ts cấp (để module này không phụ thuộc store và test được trong Node). */
export interface SyncHooks {
  /** Có được ghi bản từ máy khác vào máy này lúc này không */
  canApply: (t: SyncTrigger) => boolean;
  /** Đã ghi xong: vẽ lại màn hiện tại */
  onApplied: () => void;
  /** Ghi ngay bản lưu đang chờ của store xuống localStorage */
  save: () => void;
  /** Nạp bản lưu game đã gộp vào store; trả về bản đầy đủ (đã bù trường mặc định) */
  load: (raw: unknown) => unknown;
}
let hooks: SyncHooks = { canApply: () => false, onApplied: () => {}, save: () => {}, load: (raw) => raw };
let running = false;
let again: SyncTrigger | null = null;
let lastFetch = 0;
/** Ảnh chụp tiến độ ở lần đồng bộ gần nhất, để biết có gì mới cần đẩy lên */
let lastSeen = '';

const snapshotKey = () => JSON.stringify(readData(ls.get));

/** Chạy một lượt đồng bộ: tải bản trên Gist, gộp, ghi vào máy (nếu an toàn), đẩy bản gộp lên. */
export async function syncNow(trigger: SyncTrigger): Promise<void> {
  if (!getSyncToken()) return setStatus({ phase: 'off' });
  if (running) {
    if (trigger === 'manual' || trigger === 'start' || !again) again = trigger;
    return;
  }
  const unchanged = snapshotKey() === lastSeen;
  if (trigger === 'hide' && unchanged) return;
  if ((trigger === 'tab' || trigger === 'resume') && status.phase !== 'waiting' && Date.now() - lastFetch < THROTTLE_MS && unchanged) return;
  running = true;
  lastFetch = Date.now();
  setStatus({ phase: 'busy', error: '' });
  let applied = false;
  try {
    hooks.save();
    const local = localDoc();
    let id = await findGist();
    if (!id) id = await createGist(local);
    let remote = await fetchRemote(id);
    if (remote === 'gone') {
      // Gist đã bị xoá trên GitHub: tạo lại từ bản trên máy
      ls.del(GIST_KEY);
      ls.del(BASE_KEY);
      id = await createGist(local);
      remote = local;
    }
    const base = readBase();
    let merged = mergeData(base, local, remote);

    if (!isEqual(merged, local.data)) {
      if (!hooks.canApply(trigger)) {
        setStatus({ phase: 'waiting' });
        return;
      }
      // Tiến độ vừa đổi trong lúc chờ mạng: làm lại lượt sau cho chắc
      if (!isEqual(readData(ls.get), local.data)) {
        again = trigger;
        return;
      }
      // Nạp vào store kèm trường riêng của máy này (giọng đã chọn); bản gửi lên vẫn không có các trường đó
      const state = hooks.load(withLocalFields('mclife.v2', merged['mclife.v2'] ?? {}, ls.get('mclife.v2')));
      writeData({ ...merged, 'mclife.v2': state });
      merged = readData(ls.get);
      applied = true;
    }
    if (!remote || !isEqual(merged, remote.data)) {
      await pushRemote(id, { v: 1, savedAt: Date.now(), device: deviceId(), data: merged }, trigger === 'hide');
    }
    ls.set(BASE_KEY, JSON.stringify(merged));
    const now = Date.now();
    ls.set(LAST_KEY, String(now));
    lastSeen = snapshotKey();
    setStatus({ phase: 'idle', lastAt: now, error: '' });
  } catch (e) {
    setStatus({ phase: 'error', error: e instanceof SyncError ? e.message : 'Đồng bộ chưa được. Game sẽ tự thử lại.' });
  } finally {
    running = false;
    if (applied) hooks.onApplied();
    if (again) {
      const t = again;
      again = null;
      window.setTimeout(() => void syncNow(t), 400);
    }
  }
}

/** Kết nối máy này với GitHub bằng token người học dán vào, rồi đồng bộ ngay. */
export async function connectSync(token: string): Promise<void> {
  const t = token.trim();
  const login = await whoAmI(t);
  ls.set(TOKEN_KEY, t);
  ls.set(LOGIN_KEY, login);
  ls.del(GIST_KEY);
  ls.del(BASE_KEY);
  setStatus({ phase: 'idle', login, error: '' });
  await syncNow('manual');
}

/** Ngắt kết nối máy này (tiến độ trên máy và trên GitHub vẫn giữ nguyên). */
export function disconnectSync(): void {
  for (const k of [TOKEN_KEY, LOGIN_KEY, GIST_KEY, BASE_KEY, LAST_KEY]) ls.del(k);
  setStatus({ phase: 'off', login: '', lastAt: 0, error: '' });
}

export function syncErrorText(e: unknown): string {
  return e instanceof SyncError ? e.message : 'Chưa kết nối được. Hãy thử lại.';
}

/** Gọi một lần lúc mở game. */
export function initSync(opts: SyncHooks): void {
  hooks = opts;
  const token = getSyncToken();
  setStatus({ phase: token ? 'idle' : 'off', login: ls.get(LOGIN_KEY) ?? '', lastAt: Number(ls.get(LAST_KEY) ?? 0) || 0 });
  if (token) void syncNow('start');
  window.setInterval(() => {
    if (document.visibilityState !== 'visible' || !getSyncToken()) return;
    if (status.phase === 'waiting' || status.phase === 'error' || snapshotKey() !== lastSeen) void syncNow('auto');
  }, POLL_MS);
  document.addEventListener('visibilitychange', () => {
    if (!getSyncToken()) return;
    void syncNow(document.visibilityState === 'hidden' ? 'hide' : 'resume');
  });
}
