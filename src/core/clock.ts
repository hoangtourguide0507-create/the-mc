// Tiện ích ngày và số. Đồng hồ trong ngày, lịch show và năng lượng của bản cũ đã bỏ (2026-11-11).

/** Làm lại một tình huống "khởi động" trong cùng ngày thật chỉ được nửa Charisma. */
export const DAILY_REPEAT_CHA = 0.5;

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/** Khoá ngày theo giờ máy: YYYY-MM-DD. */
export function dayKey(d = new Date()): string {
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function yesterdayKey(d = new Date()): string {
  const prev = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
  return dayKey(prev);
}
