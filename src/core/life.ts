/**
 * Nhánh "Đời sống" (2026-12-04, người học muốn luyện nghe nói toàn diện, không riêng nghề MC).
 * - Nghe rồi kể lại (`RetellTask`): nghe một đoạn khoảng 1 phút (tin nhắn thoại, chuyện bạn kể, thông báo…),
 *   rồi tự kể lại bằng lời của mình. Chấm theo ý chính (nhóm từ khoá như Nói dài), số từ và ngữ pháp.
 * - Hỏi đáp nhanh (`QaItem`): nhân vật hỏi một câu đời thường, người học trả lời 20–40 giây.
 *   Chấm: đúng trọng tâm câu hỏi, có lý do hoặc ví dụ, đủ dài, ngữ pháp.
 * Hàm thuần, không DOM, không âm thanh. Test: npm run test:life
 */
import { containsTokenSequence, normalizeText } from './evaluator';
import { capForGrammar, findGrammarIssues, grammarErrors, type GrammarIssue } from './grammar';
import { bestCandidate, paceOf, type Idea, type Pace } from './longturn';

export type Cefr = 'A2' | 'B1' | 'B2' | 'C1';

export interface LifeTopic {
  id: string;
  /** Tên tiếng Việt */
  title: string;
}

export interface RetellLine {
  en: string;
  vi: string;
}

export interface RetellTask {
  id: string;
  topic: string;
  cefr: Cefr;
  title: string;
  /** Bạn đang nghe gì, trong hoàn cảnh nào (tiếng Việt) */
  brief: string;
  /** Vai giọng đọc đoạn nghe (vai Kokoro có trong tools/voices.kokoro.json) */
  speaker: string;
  /** Tên người nói để hiện */
  speakerName: string;
  lines: RetellLine[];
  /** 4–5 ý chính cần kể lại; `say` là câu kể lại mẫu (ngôi thứ ba) */
  ideas: Idea[];
}

export interface QaItem {
  id: string;
  topic: string;
  cefr: Cefr;
  /** Câu hỏi (nhân vật đọc) */
  q: string;
  qVi: string;
  /** Vai giọng hỏi */
  asker: string;
  /** Từ cho thấy câu trả lời đúng trọng tâm: trúng ít nhất một */
  direct: string[];
  /** Câu trả lời mẫu 25–50 từ, có lý do hoặc ví dụ */
  sample: string;
  /** Câu mở đầu gợi ý khi bí */
  frames: string[];
}

/* ---------- Nghe rồi kể lại ---------- */

/** Nghe tối đa chừng này lần không bị hạ sao; nghe thêm thì tối đa 2 sao */
export const RETELL_FREE_PLAYS = 2;
export const RETELL_FULL_WORDS = 45;
export const RETELL_OK_WORDS = 25;
export const RETELL_SOME_WORDS = 12;
/** Thời gian kể lại tối đa, giây */
export const RETELL_MAX_SEC = 90;

export interface RetellScore {
  transcript: string;
  covered: boolean[];
  hit: number;
  words: number;
  wpm: number | null;
  pace: Pace | null;
  grammar: GrammarIssue[];
  /** Sao trước khi hạ vì nghe nhiều lần hoặc xem lời */
  raw: 0 | 1 | 2 | 3;
  stars: 0 | 1 | 2 | 3;
  /** Lý do bị hạ sao (tiếng Việt) */
  capped: string[];
}

/**
 * Chấm một lượt kể lại. 3 sao: đủ mọi ý và từ 45 từ. 2 sao: từ 60% ý và 25 từ. 1 sao: từ 30% ý và 12 từ.
 * Sai ngữ pháp thì tối đa 2 sao; nghe quá 2 lần thì tối đa 2 sao; đã xem lời thì tối đa 1 sao.
 */
export function scoreRetell(task: RetellTask, candidates: string[], seconds = 0, plays = 1, peeked = false): RetellScore {
  const { transcript, covered } = bestCandidate(task.ideas, candidates);
  const tokens = normalizeText(transcript);
  const words = tokens.length;
  const hit = covered.filter(Boolean).length;
  const frac = task.ideas.length ? hit / task.ideas.length : 0;
  let raw: 0 | 1 | 2 | 3 = 0;
  if (frac >= 1 && words >= RETELL_FULL_WORDS) raw = 3;
  else if (frac >= 0.6 && words >= RETELL_OK_WORDS) raw = 2;
  else if (frac >= 0.3 && words >= RETELL_SOME_WORDS) raw = 1;
  const grammar = findGrammarIssues(transcript);
  let stars = capForGrammar(raw, grammar) as 0 | 1 | 2 | 3;
  const capped: string[] = [];
  if (stars < raw) capped.push('Còn lỗi ngữ pháp nên tối đa 2 sao.');
  if (plays > RETELL_FREE_PLAYS && stars > 2) {
    stars = 2;
    capped.push(`Nghe ${plays} lần nên tối đa 2 sao.`);
  }
  if (peeked && stars > 1) {
    stars = 1;
    capped.push('Đã xem lời nên tối đa 1 sao.');
  }
  const measurable = seconds >= 8 && words >= 10;
  const wpm = measurable ? Math.round(words / (seconds / 60)) : null;
  return { transcript, covered, hit, words, wpm, pace: wpm === null ? null : paceOf(wpm), grammar, raw, stars, capped };
}

/** Bài kể lại mẫu */
export const retellModel = (t: RetellTask) => t.ideas.map((i) => i.say).join(' ');

export function retellAdvice(t: RetellTask, s: RetellScore): string[] {
  const out: string[] = [];
  const missing = t.ideas.filter((_, k) => !s.covered[k]);
  if (missing.length) out.push(`Còn thiếu ${missing.length} ý: ${missing.map((m) => m.label).join('; ')}. Nghe lại để ý những chỗ đó.`);
  if (grammarErrors(s.grammar).length) out.push('Sửa lỗi ngữ pháp bên dưới. Kể lại chuyện đã xảy ra thì dùng thì quá khứ: "She said that she was…".');
  if (s.words < RETELL_FULL_WORDS) out.push(`Bài mới có ${s.words} từ. Mỗi ý nói một hai câu, cả bài từ ${RETELL_FULL_WORDS} từ trở lên.`);
  out.push('Kể bằng lời của bạn, ngôi thứ ba: "Maya called because…", "He told me that…", "In the end, they decided to…".');
  return out.slice(0, 3);
}

/* ---------- Hỏi đáp nhanh ---------- */

export const QA_FULL_WORDS = 22;
export const QA_OK_WORDS = 10;
export const QA_MIN_WORDS = 4;
export const QA_MAX_SEC = 60;

/** Cụm cho thấy câu trả lời có mở rộng: lý do, ví dụ, so sánh, đối lập */
export const EXTEND_MARKERS = [
  'because',
  'since',
  'so',
  'that is why',
  "that's why",
  'the reason',
  'for example',
  'for instance',
  'such as',
  'especially',
  'actually',
  'although',
  'though',
  'but',
  'however',
  'also',
  'when',
  'if',
  'unless',
  'than',
  'instead',
  'which',
  'otherwise',
  'as a result',
];

export interface QaScore {
  transcript: string;
  words: number;
  /** Trúng trọng tâm câu hỏi */
  direct: boolean;
  /** Các cụm mở rộng đã dùng */
  extend: string[];
  grammar: GrammarIssue[];
  stars: 0 | 1 | 2 | 3;
}

function directHit(item: QaItem, tokens: string[]): boolean {
  return item.direct.some((d) => containsTokenSequence(tokens, normalizeText(d)));
}

/**
 * Chấm một câu trả lời. Dưới 4 từ: 0 sao. Lạc trọng tâm: tối đa 1 sao.
 * Đúng trọng tâm: 3 sao khi từ 22 từ và có lý do hoặc ví dụ; 2 sao khi từ 10 từ; còn lại 1 sao. Sai ngữ pháp thì tối đa 2 sao.
 */
export function scoreQa(item: QaItem, candidates: string[]): QaScore {
  let best: QaScore | null = null;
  for (const c of candidates.length ? candidates : ['']) {
    const tokens = normalizeText(c);
    const words = tokens.length;
    const direct = directHit(item, tokens);
    const extend = EXTEND_MARKERS.filter((m) => containsTokenSequence(tokens, normalizeText(m)));
    let stars: 0 | 1 | 2 | 3 = 0;
    if (words < QA_MIN_WORDS) stars = 0;
    else if (!direct) stars = words >= QA_OK_WORDS ? 1 : 0;
    else if (words >= QA_FULL_WORDS && extend.length > 0) stars = 3;
    else if (words >= QA_OK_WORDS) stars = 2;
    else stars = 1;
    const grammar = findGrammarIssues(c);
    stars = capForGrammar(stars, grammar) as 0 | 1 | 2 | 3;
    const s: QaScore = { transcript: c, words, direct, extend, grammar, stars };
    if (!best || s.stars > best.stars || (s.stars === best.stars && s.words > best.words)) best = s;
  }
  return best!;
}

export function qaAdvice(item: QaItem, s: QaScore): string[] {
  const out: string[] = [];
  if (s.words < QA_MIN_WORDS) out.push('Câu trả lời quá ngắn. Trả lời thành câu đầy đủ, rồi thêm một lý do.');
  else if (!s.direct) out.push(`Chưa đúng trọng tâm câu hỏi. Mở đầu bằng cách nhắc lại ý câu hỏi, ví dụ: "${item.frames[0]}"`);
  if (grammarErrors(s.grammar).length) out.push('Sửa lỗi ngữ pháp bên dưới rồi trả lời lại.');
  if (s.words >= QA_MIN_WORDS && s.words < QA_FULL_WORDS) out.push(`Mới có ${s.words} từ. Câu trả lời tốt dài 2–3 câu (từ ${QA_FULL_WORDS} từ): trả lời, giải thích, cho ví dụ.`);
  if (s.extend.length === 0 && s.words >= QA_MIN_WORDS) out.push('Thêm lý do hoặc ví dụ: "because…", "for example…", "especially when…".');
  return out.slice(0, 3);
}

/* ---------- Tiến độ ---------- */

export interface LifeProgress {
  retell?: Record<string, { stars: number; tries: number }>;
  qa?: Record<string, { stars: number; tries: number }>;
}

/** Ghi một lượt; trả về tiến độ mới và XP (lần đầu đạt mức sao mới: 4 XP mỗi sao tăng thêm, mỗi lượt có nói ít nhất 1 XP) */
export function recordLife(p: LifeProgress, kind: 'retell' | 'qa', id: string, stars: number): { progress: LifeProgress; xp: number } {
  const book = { ...(p[kind] ?? {}) };
  const prev = book[id] ?? { stars: 0, tries: 0 };
  const gained = Math.max(0, stars - prev.stars);
  book[id] = { stars: Math.max(prev.stars, stars), tries: prev.tries + 1 };
  const xp = gained * (kind === 'retell' ? 6 : 3) + (stars > 0 ? 1 : 0);
  return { progress: { ...p, [kind]: book }, xp };
}
