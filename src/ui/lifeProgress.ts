/** Tiến độ nhánh "Đời sống" ở localStorage['mclife.life'] (có trong SYNC_KEYS). Luật ghi ở core/life.ts. */
import { recordLife, type LifeProgress } from '../core/life';
import { gameStore } from '../core/store';

export const LIFE_KEY = 'mclife.life';

export function loadLife(): LifeProgress {
  try {
    const j = JSON.parse(localStorage.getItem(LIFE_KEY) ?? 'null') as LifeProgress | null;
    return j && typeof j === 'object' ? j : {};
  } catch {
    return {};
  }
}

/** Ghi một lượt, cộng XP, trả về XP được cộng */
export function saveLifeResult(kind: 'retell' | 'qa', id: string, stars: number): number {
  const { progress, xp } = recordLife(loadLife(), kind, id, stars);
  try {
    localStorage.setItem(LIFE_KEY, JSON.stringify(progress));
  } catch {
    // bỏ qua
  }
  if (xp > 0) gameStore.getState().gain({ xp, practice: true });
  return xp;
}
