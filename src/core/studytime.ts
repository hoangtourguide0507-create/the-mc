// Đo thời gian học thật và thời gian mở mic, theo ngày thật (dayKey ở core/clock.ts).
//
// Vì sao: mục tiêu của người học là số giờ luyện mỗi ngày, không phải số bài. Chỉ tính thời gian
// "đang học": giữa hai lần tương tác (chạm, gõ, nghe giọng mẫu, mở mic) cách nhau không quá
// ACTIVE_GAP_S giây. Để máy đó rồi đi chỗ khác thì không tính.
// Thuần logic để test được: npm run test:studytime
import { dayKey } from './clock';

export interface DayTime {
  /** Số giây đang học trong ngày */
  study: number;
  /** Số giây mở mic (đang nói) trong ngày */
  speak: number;
}

export type StudyLog = Record<string, DayTime>;

/** Hai lần tương tác cách nhau quá chừng này giây thì coi như đã rời máy. */
export const ACTIVE_GAP_S = 90;
/** Một lần mở mic tính tối đa chừng này giây (phòng khi mic treo). */
export const MAX_LISTEN_S = 180;
/** Giữ số liệu bao nhiêu ngày gần nhất. */
export const KEEP_DAYS = 90;
/** Các mức mục tiêu phút/ngày người học chọn được. */
export const GOAL_CHOICES = [20, 30, 60, 90, 120, 180] as const;
export const DEFAULT_GOAL_MIN = 60;

/** Số giây đang học giữa lần tương tác trước (`lastMs`) và lần này (`nowMs`). */
export function activeGap(lastMs: number | null, nowMs: number): number {
  if (lastMs === null || nowMs <= lastMs) return 0;
  const s = (nowMs - lastMs) / 1000;
  return s <= ACTIVE_GAP_S ? s : 0;
}

/** Cộng thêm thời gian học/nói vào ngày `day`. Trả về bản mới, bỏ các ngày quá cũ. */
export function addTime(log: StudyLog | undefined, day: string, study: number, speak = 0): StudyLog {
  const cur = log?.[day] ?? { study: 0, speak: 0 };
  const next: StudyLog = {
    ...(log ?? {}),
    [day]: {
      study: Math.round((cur.study + Math.max(0, study)) * 10) / 10,
      speak: Math.round((cur.speak + Math.max(0, Math.min(MAX_LISTEN_S, speak))) * 10) / 10,
    },
  };
  // Thời gian nói cũng là thời gian học
  if (next[day].study < next[day].speak) next[day].study = next[day].speak;
  const days = Object.keys(next).sort();
  for (const d of days.slice(0, Math.max(0, days.length - KEEP_DAYS))) delete next[d];
  return next;
}

export function minutesOf(log: StudyLog | undefined, day: string): { study: number; speak: number } {
  const t = log?.[day];
  return { study: Math.floor((t?.study ?? 0) / 60), speak: Math.floor((t?.speak ?? 0) / 60) };
}

/** Mục tiêu phút/ngày hợp lệ (giá trị lạ thì về mặc định). */
export function goalOf(min: number | undefined): number {
  return GOAL_CHOICES.includes(min as (typeof GOAL_CHOICES)[number]) ? (min as number) : DEFAULT_GOAL_MIN;
}

/** Mức mục tiêu kế tiếp khi chạm vào đồng hồ mục tiêu. */
export function nextGoal(min: number | undefined): number {
  const i = GOAL_CHOICES.indexOf(goalOf(min) as (typeof GOAL_CHOICES)[number]);
  return GOAL_CHOICES[(i + 1) % GOAL_CHOICES.length];
}

/** Tỉ lệ đạt mục tiêu (0..1). */
export function goalRatio(log: StudyLog | undefined, day: string, goalMin: number | undefined): number {
  const g = goalOf(goalMin);
  return Math.min(1, (log?.[day]?.study ?? 0) / 60 / g);
}

/** Tổng phút học của `n` ngày gần nhất tính tới `today` (ngày dạng YYYY-MM-DD). */
export function recentDays(log: StudyLog | undefined, today: string, n: number): { day: string; study: number; speak: number }[] {
  const out: { day: string; study: number; speak: number }[] = [];
  const [y, m0, d0] = today.split('-').map(Number);
  for (let i = n - 1; i >= 0; i--) {
    const key = dayKey(new Date(y, m0 - 1, d0 - i));
    const m = minutesOf(log, key);
    out.push({ day: key, ...m });
  }
  return out;
}
