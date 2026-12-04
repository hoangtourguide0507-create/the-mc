/**
 * Kho câu cho "Chép có trọng tâm" (tab Luyện tập): lời nhân vật trong các bài Sân khấu (bài gốc và các bộ tình huống)
 * và trong Trò chuyện. Không viết câu mới: dùng lại câu đã có giọng thu sẵn, nên vai nào vẫn đúng giọng vai đó.
 * Chỉ giữ câu 8–26 từ có ít nhất 2 chỗ che được (`focusGaps`). Luật chọn ô và chấm ở core/dictation.ts.
 */
import { focusGaps } from '../core/dictation';
import { SCENES, scriptList } from './content';
import { TALKS } from './talks';

export interface FocusLine {
  id: string;
  text: string;
  vi?: string;
  /** Vai giọng (như Voice.speak: npcId + speaker) */
  npcId: string;
  speaker?: 'emma' | 'liam';
  /** Tên bối cảnh để hiện (tiếng Việt nếu có) */
  where: string;
}

const MIN_WORDS = 8;
const MAX_WORDS = 26;

let cache: FocusLine[] | null = null;

export function focusPool(): FocusLine[] {
  if (cache) return cache;
  const out: FocusLine[] = [];
  const seen = new Set<string>();
  const add = (l: FocusLine) => {
    const key = l.text.trim().toLowerCase();
    if (seen.has(key)) return;
    const n = l.text.trim().split(/\s+/).length;
    if (n < MIN_WORDS || n > MAX_WORDS) return;
    if (focusGaps(l.text).length < 2) return;
    seen.add(key);
    out.push(l);
  };
  for (const scene of Object.values(SCENES)) {
    for (const sc of scriptList(scene.id)) {
      sc.turns.forEach((t, i) => {
        if (!t.npc) return;
        add({ id: `${sc.key}#${i}`, text: t.npc, vi: t.npcVi, npcId: t.who || scene.npc, speaker: t.speaker, where: sc.title || scene.title });
      });
    }
  }
  for (const t of TALKS) {
    t.nodes.forEach((n, i) => {
      add({ id: `talk:${t.id}#${i}`, text: n.ask, vi: n.askVi, npcId: t.npcId, speaker: t.speaker, where: `Trò chuyện · ${t.name}` });
    });
    add({ id: `talk:${t.id}#end`, text: t.end, vi: t.endVi, npcId: t.npcId, speaker: t.speaker, where: `Trò chuyện · ${t.name}` });
  }
  cache = out;
  return out;
}
