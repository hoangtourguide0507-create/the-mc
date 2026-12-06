// Nghe–nói rảnh tay (kiểu Pimsleur): gợi ý tiếng Việt → khoảng lặng để tự nói → giọng mẫu xác nhận
// → khoảng lặng để nói theo. Câu vừa học được gọi lại nhiều lần trong buổi, cách nhau xa dần
// (graduated interval recall). Không cần nhìn màn hình, không cần mic: dùng khi đi bộ, lái xe.
// Thuần logic để test được: npm run test:handsfree
import { pickForDay } from './cando';
import { CHUNKS } from '../data/chunks';
import { INTERP_SETS } from '../data/interpret';
import { SCENES, scriptList, scriptTurns } from '../data/content';

export interface HfItem {
  id: string;
  /** Gợi ý tiếng Việt đọc lên trước */
  vi: string;
  /** Câu tiếng Anh mẫu (có giọng thu sẵn của vai coach) */
  en: string;
}

export type HfStep = { item: number; kind: 'intro' | 'recall'; round: number };

export type HfSource = 'mc' | 'chunk' | 'interp';
export type HfThink = 'short' | 'normal' | 'long';

/** Câu mới được gọi lại sau 2, rồi 5, rồi 11 bước nữa (khoảng cách giãn dần trong buổi). */
export const RECALL_OFFSETS = [2, 5, 11] as const;
/** Số câu tối đa cho mỗi độ dài buổi (số câu thật tính theo thời lượng ước tính, xem pickItems). */
export const SESSION_ITEMS: Record<number, number> = { 10: 14, 20: 28, 30: 40 };
export const THINK_MUL: Record<HfThink, number> = { short: 0.7, normal: 1, long: 1.4 };

const wordsOf = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/** Khoảng lặng (ms) để người học tự nghĩ và nói câu tiếng Anh sau gợi ý tiếng Việt. */
export function thinkGapMs(en: string, think: HfThink = 'normal'): number {
  const s = (1.5 + 0.35 * wordsOf(en)) * THINK_MUL[think];
  return Math.round(Math.min(9, Math.max(2.5, s)) * 1000);
}

/** Khoảng lặng (ms) để người học nói theo giọng mẫu. */
export function repeatGapMs(en: string): number {
  const s = 1 + 0.4 * wordsOf(en);
  return Math.round(Math.min(8, Math.max(2, s)) * 1000);
}

/**
 * Lịch một buổi: giới thiệu câu mới khi không có câu nào đến lượt gọi lại; câu mới được gọi lại
 * sau RECALL_OFFSETS bước. Hết câu mới thì gọi lại các câu còn chờ, theo thứ tự đến hạn.
 */
export function buildSession(count: number): HfStep[] {
  const steps: HfStep[] = [];
  // `last`: vị trí lần gặp trước; khoảng kế tiếp không ngắn hơn khoảng vừa rồi (khi bị dồn lịch)
  const pending: { item: number; at: number; round: number; last: number }[] = [];
  // Câu đã qua đủ các lần gọi lại: dùng để ôn thêm khi cuối buổi chưa có câu nào đến lượt
  const done: { item: number; last: number }[] = [];
  let nextNew = 0;
  const recall = (p: { item: number; round: number; last: number }, pos: number) => {
    steps.push({ item: p.item, kind: 'recall', round: p.round });
    const off = RECALL_OFFSETS[p.round];
    if (off !== undefined) pending.push({ item: p.item, at: pos + Math.max(off, pos - p.last), round: p.round + 1, last: pos });
    else done.push({ item: p.item, last: pos });
  };
  while (nextNew < count || pending.length > 0) {
    const pos = steps.length;
    pending.sort((a, b) => a.at - b.at || a.item - b.item);
    if (pending[0] && pending[0].at <= pos) recall(pending.shift()!, pos);
    else if (nextNew < count) {
      steps.push({ item: nextNew, kind: 'intro', round: 0 });
      pending.push({ item: nextNew, at: pos + RECALL_OFFSETS[0], round: 1, last: pos });
      nextNew += 1;
    } else if (done.length > 0) {
      // Cuối buổi: ôn thêm câu đã thuộc lâu nhất chưa gặp lại, để câu đang chờ không bị gọi sớm
      done.sort((a, b) => a.last - b.last);
      const d = done.shift()!;
      steps.push({ item: d.item, kind: 'recall', round: EXTRA_ROUND });
      done.push({ item: d.item, last: pos });
    } else recall(pending.shift()!, pos);
  }
  return steps;
}

/** Vòng của lần ôn thêm cuối buổi (ngoài lịch gọi lại). */
export const EXTRA_ROUND = RECALL_OFFSETS.length + 1;

/**
 * Thời lượng ước tính (giây) của một bước: gợi ý tiếng Việt (~0,28 giây mỗi âm tiết), khoảng nghĩ,
 * giọng mẫu (~0,4 giây mỗi từ), khoảng nói theo; bước giới thiệu nghe mẫu hai lần.
 */
export function stepSeconds(step: HfStep, item: HfItem, think: HfThink = 'normal'): number {
  const vi = wordsOf(item.vi) * 0.28 + 0.6;
  const en = wordsOf(item.en) * 0.4 + 0.6;
  const rep = repeatGapMs(item.en) / 1000;
  if (step.kind === 'intro') return vi + 2 * (en + rep) + 0.8;
  return vi + thinkGapMs(item.en, think) / 1000 + en + rep;
}

export function sessionSeconds(steps: HfStep[], items: HfItem[], think: HfThink = 'normal'): number {
  return Math.round(steps.reduce((acc, s) => acc + stepSeconds(s, items[s.item], think), 0));
}

/** Câu dùng được: tiếng Anh 3–18 từ (đủ ngắn để giữ trong đầu), có gợi ý tiếng Việt. */
export function usable(it: HfItem): boolean {
  const n = wordsOf(it.en);
  return n >= 3 && n <= 18 && it.vi.trim().length > 0;
}

/** Câu MC (lượt đọc thẻ / bắt từ có câu tiếng Việt) của các bài đã học; thiếu thì lấy thêm từ các bài của sự kiện đã mở. */
export function mcItems(learned: string[], lv: number): HfItem[] {
  const out = new Map<string, HfItem>();
  const take = (key: string, turns: { mode?: string; cue?: string; cueVi?: string }[]) => {
    for (const t of turns) {
      if ((t.mode === 'scripted' || t.mode === 'catch') && t.cue && t.cueVi) {
        const it = { id: `mc:${t.cue}`, vi: t.cueVi, en: t.cue };
        if (usable(it) && !out.has(it.id)) out.set(it.id, it);
      }
    }
    return key;
  };
  for (const key of learned) {
    const s = scriptTurns(key);
    if (s) take(key, s.turns);
  }
  // Chưa học nhiều: lấy thêm từ mọi bài của các sự kiện đã mở
  if (out.size < 30) {
    for (const sc of Object.values(SCENES)) {
      if (sc.reqLv > lv) continue;
      for (const sl of scriptList(sc.id)) take(sl.key, sl.turns);
    }
  }
  return [...out.values()];
}

/** Cụm mang về: ưu tiên các cụm người học đã có trong hộp ôn. */
export function chunkItems(owned: string[]): HfItem[] {
  const ids = owned.filter((id) => CHUNKS[id]);
  const pool = ids.length >= 12 ? ids : [...new Set([...ids, ...Object.keys(CHUNKS)])];
  return pool.map((id) => ({ id: `chunk:${id}`, vi: CHUNKS[id].vi, en: CHUNKS[id].en })).filter((it) => wordsOf(it.en) >= 2 && it.vi.trim().length > 0);
}

/** Câu của bài Dịch nối tiếp (đã có bản dịch mẫu thu sẵn). */
export function interpItems(): HfItem[] {
  return INTERP_SETS.flatMap((set) => set.segments.map((sg, i) => ({ id: `interp:${set.id}:${i}`, vi: sg.vi, en: sg.say }))).filter(usable);
}

/**
 * Chọn câu cho một buổi vừa `minutes` phút (theo ước tính thời lượng): xáo theo `seed` (cùng ngày, cùng
 * lượt thì ra cùng bộ), rồi lấy nhiều câu nhất mà buổi chưa vượt độ dài đã chọn. Tối thiểu 3 câu.
 */
export function pickItems(pool: HfItem[], minutes: number, seed: number, think: HfThink = 'normal'): HfItem[] {
  const shuffled = pickForDay(pool, seed, pool.length);
  const budget = minutes * 60;
  const cap = Math.min(shuffled.length, SESSION_ITEMS[minutes] ?? 40);
  let n = Math.min(3, shuffled.length);
  while (n < cap && sessionSeconds(buildSession(n + 1), shuffled.slice(0, n + 1), think) <= budget) n += 1;
  return shuffled.slice(0, n);
}
