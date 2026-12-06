// "Ôn hôm nay": gộp ba hàng ôn (cụm mang về, sổ từ tự chọn, từ đọc yếu) thành một hàng đợi,
// cùng đếm theo NGÀY THẬT (`realDay()` ở core/notes.ts).
//
// Trước 2026-12-06, từ yếu và cụm mang về đếm ngày theo `state.day` (số ngày có mở app), nên
// "ôn sau 4 ngày" thực ra là 4 lần mở app. `migrateReviewDays` đổi một lần các hạn cũ sang ngày thật.
// Thuần logic để test được: npm run test:review
import type { ChunkCard } from './chunks';
import type { NoteBook } from './notes';
import type { WeakWord } from '../types/game';

export type ReviewItem =
  | { kind: 'chunk'; id: string; due: number; box: number }
  | { kind: 'note'; key: string; mode: 'use' | 'say'; due: number; box: number }
  | { kind: 'weak'; key: string; due: number; box: number };

export interface ReviewSource {
  learn: { chunks: Record<string, ChunkCard> };
  notes?: NoteBook;
  weak: WeakWord[];
}

/** Số mục tối đa mỗi lượt ôn (để một lượt ngắn, khoảng 10 phút). */
export const REVIEW_LIMIT = 20;

/** Mọi mục đến hạn hôm nay (chưa cắt), quá hạn lâu nhất trước, rồi hộp thấp trước, rồi xen kẽ loại. */
export function dueReview(src: ReviewSource, day: number, hasChunk: (id: string) => boolean = () => true): ReviewItem[] {
  const out: ReviewItem[] = [];
  for (const [id, c] of Object.entries(src.learn.chunks ?? {})) {
    if (c.due <= day && hasChunk(id)) out.push({ kind: 'chunk', id, due: c.due, box: c.box });
  }
  for (const n of Object.values(src.notes ?? {})) {
    if (n.due <= day) out.push({ kind: 'note', key: n.key, mode: n.vocab ? 'use' : 'say', due: n.due, box: n.box });
  }
  for (const w of src.weak ?? []) {
    const due = w.due ?? day;
    if (due <= day) out.push({ kind: 'weak', key: w.key, due, box: w.box ?? 1 });
  }
  const order: Record<ReviewItem['kind'], number> = { chunk: 0, note: 1, weak: 2 };
  out.sort((a, b) => a.due - b.due || a.box - b.box || order[a.kind] - order[b.kind]);
  return interleave(out);
}

/** Không để quá 2 mục cùng loại đứng liền nhau khi còn loại khác (đỡ nhàm, nhớ tốt hơn). */
export function interleave(items: ReviewItem[]): ReviewItem[] {
  const rest = [...items];
  const out: ReviewItem[] = [];
  while (rest.length > 0) {
    const n = out.length;
    const run = n >= 2 && out[n - 1].kind === out[n - 2].kind ? out[n - 1].kind : null;
    const i = run ? rest.findIndex((x) => x.kind !== run) : 0;
    out.push(rest.splice(i < 0 ? 0 : i, 1)[0]);
  }
  return out;
}

/** Hàng đợi một lượt ôn. */
export function todayReview(src: ReviewSource, day: number, hasChunk?: (id: string) => boolean, limit = REVIEW_LIMIT): ReviewItem[] {
  return dueReview(src, day, hasChunk).slice(0, limit);
}

export function reviewCounts(src: ReviewSource, day: number, hasChunk?: (id: string) => boolean): { total: number; chunk: number; note: number; weak: number } {
  const all = dueReview(src, day, hasChunk);
  return {
    total: all.length,
    chunk: all.filter((x) => x.kind === 'chunk').length,
    note: all.filter((x) => x.kind === 'note').length,
    weak: all.filter((x) => x.kind === 'weak').length,
  };
}

/** Hạn ôn ở dạng cũ (`state.day`) nhỏ hơn hẳn ngày thật (khoảng 20.000+): dùng để nhận ra bản lưu chưa đổi. */
const REAL_DAY_FLOOR = 10000;

/**
 * Đổi một lần các hạn ôn cũ (tính theo `state.day`) sang ngày thật, giữ nguyên khoảng cách còn lại.
 * Không sửa đầu vào. Gọi lại nhiều lần vẫn an toàn (hạn đã là ngày thật thì giữ nguyên).
 */
export function migrateReviewDays<T extends { day: number; weak: WeakWord[]; learn: { chunks: Record<string, ChunkCard>; weekly: { lastDay: number; history: { day: number; score: number }[] } } }>(
  st: T,
  today: number
): T {
  const shift = (due: number | undefined) => (due === undefined || due >= REAL_DAY_FLOOR ? due : today + Math.max(0, due - st.day));
  const weak = st.weak.map((w) => (w.due === undefined || w.due >= REAL_DAY_FLOOR ? w : { ...w, due: shift(w.due) }));
  const chunks: Record<string, ChunkCard> = {};
  for (const [id, c] of Object.entries(st.learn.chunks ?? {})) chunks[id] = c.due >= REAL_DAY_FLOOR ? c : { ...c, due: shift(c.due) as number };
  const weekly = st.learn.weekly;
  const lastDay = weekly.lastDay > 0 && weekly.lastDay < REAL_DAY_FLOOR ? today - Math.max(0, st.day - weekly.lastDay) : weekly.lastDay;
  return { ...st, weak, learn: { ...st.learn, chunks, weekly: { ...weekly, lastDay } } };
}
