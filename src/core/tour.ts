/**
 * Đi tour (tab Luyện tập, mục `tour`): người học đóng vai khách du lịch, hướng dẫn viên Linh dẫn đi từng điểm dừng
 * và thuyết minh từng chi tiết nhỏ. Ở mỗi điểm dừng người học có thể hỏi hướng dẫn viên (bấm chọn câu hỏi gợi ý,
 * hoặc tự nói câu hỏi: máy dò ý theo nhóm từ khoá để chọn câu trả lời), rồi làm 2–3 câu hỏi nghe hiểu
 * (chấm như Podcast: core/podcast.ts).
 * Hàm ở đây đều thuần (không DOM, không âm thanh). Nội dung ở src/data/tours*.ts. Test: npm run test:tour
 */
import { containsTokenSequence, normalizeText } from './evaluator';
import { findGrammarIssues, grammarErrors, type GrammarIssue } from './grammar';
import { POD_WPM, type PodLevel, type PodQuestion, type PodSource, type QuizSource } from './podcast';

/** Vai giọng của khách (người học khi bấm chọn câu hỏi gợi ý) */
export const TOUR_GUEST = 'tourist';

/** Các hướng dẫn viên: vai giọng (khoá trong voices.kokoro.json) và tên hiện trên màn */
export const TOUR_GUIDES = {
  linh: { name: 'Linh' },
  owen: { name: 'Owen' },
} as const;
export type TourGuideId = keyof typeof TOUR_GUIDES;

/** Hướng dẫn viên của một tour (mặc định Linh) */
export const guideOf = (t: Pick<Tour, 'guide'>): TourGuideId => t.guide ?? 'linh';

export interface TourLine {
  en: string;
  vi: string;
}

/** Một câu khách có thể hỏi ở điểm dừng, kèm câu trả lời của hướng dẫn viên */
export interface TourAsk {
  /** Câu hỏi mẫu (đọc bằng giọng khách khi bấm chọn) */
  q: string;
  qVi: string;
  /** Nhóm từ khoá để nhận ra câu người học tự nói: mỗi nhóm phải có ít nhất một biến thể */
  keys: string[][];
  /** Hướng dẫn viên trả lời */
  a: TourLine[];
}

export interface TourStop {
  id: string;
  name: string;
  nameVi: string;
  /** Lời thuyết minh của hướng dẫn viên tại điểm dừng */
  lines: TourLine[];
  asks: TourAsk[];
  /** Câu hỏi nghe hiểu; `find` tìm trong `lines` */
  quiz: PodQuestion[];
}

export interface Tour {
  id: string;
  place: string;
  placeVi: string;
  region: string;
  level: PodLevel;
  hookVi: string;
  stops: TourStop[];
  /** Cụm câu dẫn tour đáng học, hiện ở thẻ tổng kết cuối tour */
  phrases: TourLine[];
  /** Nguồn đã dùng để kiểm chứng nội dung tour (quy tắc 2026-11-30: chỉ thông tin có thật, truyền thuyết phải nói rõ) */
  sources: PodSource[];
  /** Hướng dẫn viên (mặc định Linh). Tour Trung Quốc do Owen dẫn. */
  guide?: TourGuideId;
}

/* ---------- Độ dài ---------- */

const words = (s: string) => s.match(/[A-Za-z0-9]+(?:['’][A-Za-z]+)?/g) ?? [];

export function stopWords(stop: TourStop): number {
  return stop.lines.reduce((n, l) => n + words(l.en).length, 0);
}

/** Thời lượng ước tính (phút) của phần thuyết minh chính, chưa tính câu hỏi khách */
export function tourMinutes(tour: Tour, wpm = POD_WPM): number {
  return tour.stops.reduce((n, s) => n + stopWords(s), 0) / wpm;
}

/** Bộ câu hỏi nghe hiểu của một điểm dừng, ở dạng dùng chung với Podcast */
export function stopQuiz(stop: TourStop): QuizSource {
  return { lines: stop.lines, questions: stop.quiz };
}

/* ---------- Khách hỏi hướng dẫn viên ---------- */

const QUESTION_START = new Set(
  'what why how when where who whose which is are was were do does did can could may might will would should shall have has had am isn'.split(' ')
);

/** Câu có dạng câu hỏi không: bắt đầu bằng từ để hỏi hoặc trợ động từ, hoặc có dấu "?" */
export function looksLikeQuestion(text: string): boolean {
  if (text.includes('?')) return true;
  const t = normalizeText(text);
  if (t.length === 0) return false;
  // Bỏ các từ mở đầu ("Excuse me, why…", "So how…", "And what…", "Sorry, is…") rồi xét từ đầu tiên
  let i = 0;
  while (i < t.length - 1 && LEAD_FILLERS.has(t[i])) i++;
  return QUESTION_START.has(t[i]);
}

const LEAD_FILLERS = new Set('excuse me sorry so and but then hey hi ok okay well um uh oh linh please'.split(' '));

function groupsHit(tokens: string[], keys: string[][]): number {
  return keys.filter((g) => g.some((v) => containsTokenSequence(tokens, normalizeText(v)))).length;
}

export interface AskMatch {
  index: number;
  transcript: string;
  /** false: đúng ý nhưng chưa nói thành câu hỏi */
  question: boolean;
  grammar: GrammarIssue[];
}

/** Câu tự nói ngắn hơn chừng này từ thì không nhận (tránh "lion?" cũng qua) */
export const ASK_MIN_WORDS = 3;

/**
 * Dò câu khách vừa nói khớp với câu hỏi nào: phải đủ mọi nhóm từ khoá của câu đó.
 * Nhiều câu cùng khớp thì chọn câu có nhiều nhóm hơn (cụ thể hơn), bằng nhau thì câu khai báo trước.
 */
export function matchAsk(asks: TourAsk[], candidates: string[]): AskMatch | null {
  let best: { index: number; size: number; transcript: string } | null = null;
  for (const c of candidates) {
    const t = normalizeText(c);
    if (t.length < ASK_MIN_WORDS) continue;
    asks.forEach((a, i) => {
      if (a.keys.length === 0 || groupsHit(t, a.keys) < a.keys.length) return;
      if (!best || a.keys.length > best.size) best = { index: i, size: a.keys.length, transcript: c };
    });
    if (best) break;
  }
  if (!best) return null;
  const found = best as { index: number; size: number; transcript: string };
  return {
    index: found.index,
    transcript: found.transcript,
    question: looksLikeQuestion(found.transcript),
    grammar: findGrammarIssues(found.transcript),
  };
}

/** Có lỗi ngữ pháp thật (không tính ghi chú văn phong) */
export const hasGrammarError = (m: AskMatch) => grammarErrors(m.grammar).length > 0;

/* ---------- Tiến độ ---------- */

export interface StopProgress {
  /** Sao cao nhất của phần câu hỏi nghe hiểu; chưa làm thì không có */
  stars?: number;
  /** Chỉ số các câu đã hỏi hướng dẫn viên */
  asked: number[];
  /** Chỉ số các câu đã tự nói được (để chỉ thưởng XP lần đầu) */
  spoken: number[];
  /** Sao cao nhất của Chép chính tả (mức Vừa) ở điểm dừng này */
  dict?: number;
  /** Số bộ câu chép đã làm xong (bộ kế tiếp xoay vòng theo số này) */
  dictSets?: number;
}

export type TourProgress = Record<string, Record<string, StopProgress>>;

export const emptyStop = (): StopProgress => ({ asked: [], spoken: [] });

export function stopProgress(p: TourProgress, tourId: string, stopId: string): StopProgress {
  return p[tourId]?.[stopId] ?? emptyStop();
}

function withStop(p: TourProgress, tourId: string, stopId: string, f: (s: StopProgress) => StopProgress): TourProgress {
  const cur = stopProgress(p, tourId, stopId);
  return { ...p, [tourId]: { ...(p[tourId] ?? {}), [stopId]: f(cur) } };
}

/** Ghi lại một lần hỏi; spoken: tự nói (không phải bấm chọn). Trả về tiến độ mới và XP thưởng. */
export function recordAsk(p: TourProgress, tourId: string, stopId: string, ask: number, spoken: boolean): { progress: TourProgress; xp: number } {
  const cur = stopProgress(p, tourId, stopId);
  const firstSpoken = spoken && !cur.spoken.includes(ask);
  const progress = withStop(p, tourId, stopId, (s) => ({
    ...s,
    asked: s.asked.includes(ask) ? s.asked : [...s.asked, ask],
    spoken: firstSpoken ? [...s.spoken, ask] : s.spoken,
  }));
  return { progress, xp: firstSpoken ? ASK_SPOKEN_XP : 0 };
}

/** XP cho lần đầu tự nói được một câu hỏi */
export const ASK_SPOKEN_XP = 5;

/** Ghi sao của phần câu hỏi nghe hiểu (giữ mức cao nhất) */
export function recordStopStars(p: TourProgress, tourId: string, stopId: string, stars: number): TourProgress {
  return withStop(p, tourId, stopId, (s) => ({ ...s, stars: Math.max(s.stars ?? 0, stars) }));
}

/** Điểm dừng đã xong khi đã làm phần câu hỏi nghe hiểu */
export const stopDone = (s: StopProgress) => s.stars != null;

export function doneCount(tour: Tour, p: TourProgress): number {
  return tour.stops.filter((s) => stopDone(stopProgress(p, tour.id, s.id))).length;
}

/** Điểm dừng nên đi tiếp: điểm đầu tiên chưa xong (hết thì điểm cuối) */
export function nextStopIndex(tour: Tour, p: TourProgress): number {
  const i = tour.stops.findIndex((s) => !stopDone(stopProgress(p, tour.id, s.id)));
  return i < 0 ? tour.stops.length - 1 : i;
}

/** Ghi một lượt Chép chính tả xong: giữ sao cao nhất, tăng số bộ đã làm để lần sau sang bộ câu khác */
export function recordDict(p: TourProgress, tourId: string, stopId: string, stars: number): TourProgress {
  return withStop(p, tourId, stopId, (s) => ({ ...s, dict: Math.max(s.dict ?? 0, stars), dictSets: (s.dictSets ?? 0) + 1 }));
}
