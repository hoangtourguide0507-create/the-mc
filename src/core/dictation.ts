/**
 * Chép chính tả (2026-12-04): nghe một câu rồi gõ lại.
 * - Đi tour, mức "Vừa": gõ cả câu, có gạch đếm số từ (`splitSentences`, `dictSet`, `checkDictation`).
 * - Chép có trọng tâm (tab Luyện tập): điền vài ô trống, ô che ưu tiên chỗ người Việt hay nghe hụt
 *   (từ đọc lướt, đuôi -ed/-s, âm nối, số) (`focusGaps`, `checkGap`).
 * Chấm theo từ: bỏ qua chữ hoa, dấu câu; viết tắt và dạng đầy đủ là một (I'll = I will); số viết bằng chữ hay bằng số
 * đều được; chính tả Anh/Mỹ là một (colour = color); gõ sai 1 ký tự thì "gần đúng". Sai đuôi -s/-ed là lỗi nghe thật,
 * không tính gần đúng. Mỗi lỗi được xếp loại (`DictCat`) để ghi Sổ lỗi nghe (`logDict`).
 * Hàm thuần, không DOM, không âm thanh. Test: npm run test:dictation
 */

/* ---------- Tách câu ---------- */

const ABBR = /\b(?:Mr|Mrs|Ms|Dr|St|Mt|Jr|Sr|vs|etc|No|approx)\.$/i;

/** Câu ngắn hơn chừng này từ thì gộp vào câu kề (nghe một câu cụt lủn thì không đáng chép) */
export const DICT_MIN_WORDS = 5;

const wc = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

/**
 * Tách một dòng thoại thành các câu. Câu ngắn (dưới `DICT_MIN_WORDS` từ) gộp với câu sau, câu cuối thì gộp với câu trước.
 * Công cụ cắt clip (`tools/build-segments.mjs`) dùng đúng hàm này, nên số câu luôn khớp số đoạn âm thanh.
 */
export function splitSentences(text: string): string[] {
  const raw: string[] = [];
  const re = /[.!?]+["”’)]*\s+(?=["“‘(]?[A-Z0-9])/g;
  let last = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    const end = m.index + m[0].length;
    const piece = text.slice(last, end);
    if (ABBR.test(piece.trimEnd())) continue;
    // "1.5" hay "3.30" không phải dấu hết câu (regex đã đòi khoảng trắng sau dấu chấm, nên chỉ cần lo chữ viết tắt)
    raw.push(piece.trim());
    last = end;
  }
  if (last < text.length && text.slice(last).trim()) raw.push(text.slice(last).trim());
  const out: string[] = [];
  let carry = '';
  for (const s of raw) {
    const cur = carry ? `${carry} ${s}` : s;
    if (wc(cur) < DICT_MIN_WORDS) carry = cur;
    else {
      out.push(cur);
      carry = '';
    }
  }
  if (carry) {
    if (out.length) out[out.length - 1] = `${out[out.length - 1]} ${carry}`;
    else out.push(carry);
  }
  return out;
}

/* ---------- Chuẩn hoá từ ---------- */

export type DictCat = 'number' | 'name' | 'ending' | 'linking' | 'weak' | 'other';

export const DICT_CATS: { id: DictCat; label: string; tip: string }[] = [
  { id: 'weak', label: 'Từ đọc lướt', tip: 'Từ nhỏ như to, of, and, have, can thường đọc rất nhẹ (/tə/, /əv/, /ən/). Nghe chậm rồi để ý nhịp: từ nhỏ nằm giữa hai từ được nhấn.' },
  { id: 'linking', label: 'Âm nối', tip: 'Từ kết thúc bằng phụ âm nối liền với từ sau bắt đầu bằng nguyên âm: "turn it on" nghe như "tur-ni-ton". Thử đọc to cụm đó vài lần.' },
  { id: 'ending', label: 'Đuôi -s/-ed', tip: 'Đuôi -s, -ed rất nhẹ, hay dính vào từ sau. Nghĩ theo ngữ pháp: chuyện đã qua thì có -ed, số nhiều thì có -s.' },
  { id: 'number', label: 'Số', tip: 'Số và năm hay bị nghe nhầm (fifteen/fifty, 1406). Gõ bằng số cũng được. Nghe trọng âm: fifTEEN nhấn sau, FIFty nhấn trước.' },
  { id: 'name', label: 'Tên riêng', tip: 'Tên riêng khó đoán. Chạm vào tên trong câu đáp án để nghe lại và ghi vào Sổ tay.' },
  { id: 'other', label: 'Từ khác', tip: 'Từ chưa biết thì khó nghe ra. Chạm vào từ để xem nghĩa, nghe lại và lưu vào Sổ tay.' },
];

export const catLabel = (c: DictCat) => DICT_CATS.find((x) => x.id === c)?.label ?? c;

const WEAK = new Set(
  (
    'a an the to of and for from at in on by with as or but than that this these those ' +
    'have has had can could would will shall should must do does did am is are was were be been being ' +
    'you your he him his she her it its we us our they them their some there not just'
  ).split(' ')
);

const S_EXCEPT = new Set(
  (
    'this his is was has does us yes bus plus as its always perhaps news series species ' +
    'thus less unless across across chaos famous various serious previous gorgeous glorious precious ' +
    'enormous tremendous delicious nervous anxious obvious curious religious its whereas besides sometimes ' +
    'christmas canvas atlas lotus bonus campus virus status chorus genius corpus surplus focus walrus'
  ).split(' ')
);
const ED_EXCEPT = new Set('need feed speed bed red seed indeed hundred shed wed bled fled breed creed greed weed proceed succeed exceed sacred naked wicked kindred'.split(' '));

const PRON_S = new Set('it he she that there what who here where how when why everyone everything nothing something someone this'.split(' '));

const ONES: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const TENS: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
const MULT: Record<string, number> = { thousand: 1000, million: 1000000, billion: 1000000000 };
const ORD: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
  eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17,
  eighteenth: 18, nineteenth: 19, twentieth: 20,
};
const isNumWord = (w: string) => w in ONES || w in TENS || w === 'hundred' || w in MULT;

/** Đưa chính tả Anh về chính tả Mỹ (chỉ để so, không hiện ra) */
function spellKey(w: string): string {
  if (/^\d/.test(w)) return w;
  return w
    .replace(/^grey/, 'gray')
    .replace(/our(s|ed|ing|ful|ite|ites)?$/, (m, e) => (w.length > 4 ? `or${e ?? ''}` : m))
    .replace(/isation(s)?$/, 'ization$1')
    .replace(/is(e|ed|es|ing)$/, (m, e) => (w.length > 6 ? `iz${e}` : m))
    .replace(/([^aeiou])tre(s)?$/, '$1ter$2')
    .replace(/([aeiou])ll(ed|ing|er|ers)$/, '$1l$2')
    .replace(/ogue(s)?$/, 'og$1');
}

/** Một đơn vị để so: một từ đã chuẩn hoá, kèm chỉ số từ hiển thị nó đến từ đâu */
export interface Unit {
  key: string;
  /** Từ hiển thị đầu và cuối (một số viết bằng chữ "five hundred" là một đơn vị trải 2 từ) */
  from: number;
  to: number;
  /** Đơn vị sinh ra từ viết tắt (I'll → will) */
  contracted?: boolean;
}

function expand(piece: string): { key: string; contracted?: boolean }[] {
  const p = piece;
  if (p === 'cannot') return [{ key: 'can' }, { key: 'not', contracted: true }];
  let m = /^(.+)n't$/.exec(p);
  if (m) {
    const base = m[1] === 'ca' ? 'can' : m[1] === 'wo' ? 'will' : m[1] === 'sha' ? 'shall' : m[1] === 'ai' ? 'is' : m[1];
    return [{ key: base }, { key: 'not', contracted: true }];
  }
  m = /^(.+)'(ll|re|ve|m|d|s)$/.exec(p);
  if (m) {
    const [, base, tail] = m;
    if (tail === 's') {
      if (base === 'let') return [{ key: 'let' }, { key: 'us', contracted: true }];
      if (!PRON_S.has(base)) return [{ key: p.replace(/'/g, '') }];
      return [{ key: base }, { key: 'is', contracted: true }];
    }
    const full = { ll: 'will', re: 'are', ve: 'have', m: 'am', d: 'would' }[tail]!;
    return [{ key: base }, { key: full, contracted: true }];
  }
  if (/^\d+(st|nd|rd|th)$/.test(p)) return [{ key: `#${parseInt(p, 10)}` }];
  if (p in ORD) return [{ key: `#${ORD[p]}` }];
  return [{ key: p.replace(/'/g, '') }];
}

/** Tách một câu (hoặc câu người học gõ) thành từ hiển thị và đơn vị để so */
export function toUnits(text: string): { words: string[]; units: Unit[] } {
  const words = text.trim().split(/\s+/).filter(Boolean);
  const raw: Unit[] = [];
  words.forEach((w, i) => {
    const clean = w
      .toLowerCase()
      .replace(/[‘’`´]/g, "'")
      .replace(/&/g, ' and ')
      .replace(/%/g, ' percent ')
      .replace(/(\d),(?=\d{3}\b)/g, '$1')
      .replace(/^[^a-z0-9#]+|[^a-z0-9]+$/g, '');
    for (const part of clean.split(/[-–—/]+|\s+/)) {
      const piece = part.replace(/^'+|'+$/g, '').replace(/[^a-z0-9'.]/g, '').replace(/\.$/, '');
      if (!piece) continue;
      for (const e of expand(piece)) if (e.key) raw.push({ key: e.key, from: i, to: i, contracted: e.contracted });
    }
  });
  // Gộp số viết bằng chữ thành một đơn vị chữ số; "per cent" thành "percent"
  const units: Unit[] = [];
  for (let k = 0; k < raw.length; k++) {
    const u = raw[k];
    if (u.key === 'per' && raw[k + 1]?.key === 'cent') {
      units.push({ key: 'percent', from: u.from, to: raw[k + 1].to });
      k++;
      continue;
    }
    if (isNumWord(u.key)) {
      let total = 0;
      let cur = 0;
      let j = k;
      while (j < raw.length) {
        const w = raw[j].key;
        if (w in ONES) cur += ONES[w];
        else if (w in TENS) cur += TENS[w];
        else if (w === 'hundred') cur = (cur || 1) * 100;
        else if (w in MULT) {
          total += (cur || 1) * MULT[w];
          cur = 0;
        } else if (w === 'and' && j > k && /hundred|thousand|million/.test(raw[j - 1].key) && isNumWord(raw[j + 1]?.key ?? '')) {
          // "one hundred and twenty"
        } else break;
        j++;
      }
      units.push({ key: String(total + cur), from: u.from, to: raw[j - 1].to });
      k = j - 1;
      continue;
    }
    units.push({ ...u, key: spellKey(u.key) });
  }
  return { words, units };
}

/* ---------- So khớp ---------- */

function lev(a: string, b: string): number {
  if (a === b) return 0;
  const dp = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}

const stem = (w: string) => w.replace(/(ies|es|s|ied|ed|d)$/, '').replace(/e$/, '');

/** Hai dạng chỉ khác đuôi -s/-es/-ed/-d (switch / switched, guest / guests) */
export function endingDiff(target: string, typed: string): boolean {
  if (target === typed || /^\d/.test(target) || /^\d/.test(typed)) return false;
  const a = stem(target);
  const b = stem(typed);
  return a.length >= 2 && (a === b || a === typed || b === target);
}

/** Gõ gần đúng: lệch 1 ký tự (từ 4 chữ trở lên) hoặc 2 ký tự (từ 8 chữ trở lên); số phải đúng hẳn, sai đuôi không tính */
export function isNear(target: string, typed: string): boolean {
  if (target === typed) return true;
  if (/^[\d#]/.test(target) || /^[\d#]/.test(typed)) return false;
  if (endingDiff(target, typed)) return false;
  const d = lev(target, typed);
  const n = target.length;
  return n >= 8 ? d <= 2 : n >= 4 ? d <= 1 : false;
}

export type WordState = 'ok' | 'near' | 'wrong' | 'missing';

export interface UnitResult {
  unit: Unit;
  state: WordState;
  /** Từ người học gõ ở chỗ này (sai hoặc gần đúng) */
  typed?: string;
  /** Loại lỗi (chỉ có khi sai hoặc thiếu) */
  cat?: DictCat;
}

export interface DictResult {
  words: string[];
  units: UnitResult[];
  /** Trạng thái từng từ hiển thị (xấu nhất trong các đơn vị của nó) */
  wordStates: WordState[];
  /** Từ thừa người học gõ, kèm vị trí: chèn trước từ hiển thị `at` */
  extras: { text: string; at: number }[];
  /** 0..1 */
  accuracy: number;
}

const VOWEL_START = /^[aeiou]/;
const CONSONANT_END = /[bcdfghjklmnpqrstvxz]$/;

/** Xếp loại một đơn vị của câu đích (dùng cả khi đếm số chỗ dễ hụt lẫn khi xếp lỗi) */
export function classifyUnit(words: string[], units: Unit[], k: number, typed?: string): DictCat {
  const u = units[k];
  if (/^[\d#]/.test(u.key)) return 'number';
  const shown = words[u.from].replace(/^[^A-Za-z0-9]+/, '');
  const prevWord = u.from > 0 ? words[u.from - 1] : '';
  const sentenceStart = u.from === 0 || /[.!?:"“]$/.test(prevWord);
  if (/^[A-Z]/.test(shown) && !sentenceStart && shown !== 'I' && !/^I'/.test(shown)) return 'name';
  if (typed != null && endingDiff(u.key, typed)) return 'ending';
  const prev = k > 0 ? units[k - 1] : null;
  const small = WEAK.has(u.key) || u.contracted || u.key.length <= 3;
  if (small && VOWEL_START.test(u.key) && prev && prev.to === u.from - 1 && CONSONANT_END.test(prev.key)) return 'linking';
  if (WEAK.has(u.key) || u.contracted) return 'weak';
  if (typed == null && looksInflected(u.key)) return 'ending';
  return 'other';
}

function looksInflected(w: string): boolean {
  if (w.length >= 5 && w.endsWith('ed') && !ED_EXCEPT.has(w)) return true;
  if (w.length >= 4 && w.endsWith('s') && !w.endsWith('ss') && !w.endsWith('us') && !w.endsWith('is') && !S_EXCEPT.has(w)) return true;
  return false;
}

/** So câu người học gõ với câu đích */
export function checkDictation(target: string, typed: string): DictResult {
  const T = toUnits(target);
  const U = toUnits(typed).units;
  const n = T.units.length;
  const m = U.length;
  const cost = (i: number, j: number) => {
    const a = T.units[i].key;
    const b = U[j].key;
    return a === b ? 0 : isNear(a, b) ? 0.5 : 1;
  };
  const dp: number[][] = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  for (let i = 0; i <= n; i++) dp[i][0] = i;
  for (let j = 0; j <= m; j++) dp[0][j] = j;
  for (let i = 1; i <= n; i++)
    for (let j = 1; j <= m; j++) dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost(i - 1, j - 1));

  const res: UnitResult[] = new Array(n);
  const extras: { text: string; at: number }[] = [];
  let i = n;
  let j = m;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + cost(i - 1, j - 1)) {
      const c = cost(i - 1, j - 1);
      const typedKey = U[j - 1].key;
      res[i - 1] =
        c === 0
          ? { unit: T.units[i - 1], state: 'ok' }
          : c === 0.5
          ? { unit: T.units[i - 1], state: 'near', typed: typedKey }
          : { unit: T.units[i - 1], state: 'wrong', typed: typedKey, cat: classifyUnit(T.words, T.units, i - 1, typedKey) };
      i--;
      j--;
    } else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
      res[i - 1] = { unit: T.units[i - 1], state: 'missing', cat: classifyUnit(T.words, T.units, i - 1) };
      i--;
    } else {
      extras.unshift({ text: U[j - 1].key, at: i < n ? T.units[i].from : T.words.length });
      j--;
    }
  }
  const rank: Record<WordState, number> = { ok: 0, near: 1, wrong: 2, missing: 3 };
  const wordStates: WordState[] = T.words.map(() => 'ok');
  const covered = T.words.map(() => false);
  for (const r of res)
    for (let w = r.unit.from; w <= r.unit.to; w++) {
      covered[w] = true;
      if (rank[r.state] > rank[wordStates[w]]) wordStates[w] = r.state;
    }
  // Từ hiển thị không có đơn vị nào (chỉ là dấu câu như "-") coi như đúng
  covered.forEach((c, w) => (c ? null : (wordStates[w] = 'ok')));
  const ok = res.filter((r) => r.state === 'ok').length;
  const near = res.filter((r) => r.state === 'near').length;
  const accuracy = n === 0 ? 0 : Math.max(0, Math.min(1, (ok + near * 0.5) / (n + extras.length * 0.5)));
  return { words: T.words, units: res, wordStates, extras, accuracy };
}

/* ---------- Sao ---------- */

/** Nghe tối đa chừng này lần (kể cả nghe chậm) mà không bị trừ sao */
export const DICT_FREE_PLAYS = 3;

export function accuracyStars(acc: number): number {
  return acc >= 0.95 ? 3 : acc >= 0.8 ? 2 : acc >= 0.5 ? 1 : 0;
}

/** Sao một câu: theo độ chính xác, nghe quá `DICT_FREE_PLAYS` lần thì trừ 1 sao (còn ít nhất 1 nếu đã đạt) */
export function dictStars(acc: number, plays: number): number {
  const base = accuracyStars(acc);
  if (base === 0) return 0;
  return Math.max(1, base - (plays > DICT_FREE_PLAYS ? 1 : 0));
}

/** Sao cả lượt = trung bình sao các câu, làm tròn xuống nửa sao rồi tròn thường (2,5 → 3) */
export function setStars(stars: number[]): number {
  if (!stars.length) return 0;
  return Math.round(stars.reduce((a, b) => a + b, 0) / stars.length);
}

/** XP: 2 XP mỗi sao */
export const dictXp = (stars: number[]) => stars.reduce((a, b) => a + b, 0) * 2;

/* ---------- Đi tour: chia câu thành bộ ---------- */

export interface DictItem {
  /** Chỉ số dòng thoại trong điểm dừng */
  line: number;
  /** Câu thứ mấy trong dòng */
  part: number;
  /** Số câu của dòng (để biết có cần cắt clip không) */
  parts: number;
  text: string;
}

/** Câu dài hơn chừng này từ thì quá sức để nghe một lần rồi gõ: bỏ khỏi bài chép */
export const DICT_MAX_WORDS = 24;
/** Số câu mỗi bộ */
export const DICT_SET_SIZE = 6;

/** Mọi câu chép được của một điểm dừng, theo thứ tự lời thuyết minh */
export function dictItems(lines: { en: string }[]): DictItem[] {
  const out: DictItem[] = [];
  lines.forEach((l, li) => {
    const parts = splitSentences(l.en);
    parts.forEach((text, k) => {
      const n = wc(text);
      if (n >= DICT_MIN_WORDS && n <= DICT_MAX_WORDS) out.push({ line: li, part: k, parts: parts.length, text });
    });
  });
  return out;
}

export const dictSetCount = (items: DictItem[]) => Math.max(1, Math.ceil(items.length / DICT_SET_SIZE));

/** Bộ thứ `set` (vòng lại khi hết): các câu liền nhau để giữ mạch chuyện; bộ cuối thiếu thì lấy thêm câu đầu */
export function dictSet(items: DictItem[], set: number): DictItem[] {
  if (items.length <= DICT_SET_SIZE) return items.slice();
  const count = dictSetCount(items);
  const s = ((set % count) + count) % count;
  const start = Math.min(s * DICT_SET_SIZE, items.length - DICT_SET_SIZE);
  return items.slice(start, start + DICT_SET_SIZE);
}

/** Gạch đếm số từ (mức Vừa): số từ người học cần gõ */
export const dictWordCount = (text: string) => toUnits(text).words.filter((w) => /[A-Za-z0-9]/.test(w)).length;

/* ---------- Cắt clip theo câu ---------- */

export type Segment = [number, number];

/**
 * Chọn chỗ cắt giữa các câu trong một clip. Kokoro ngừng ở cuối câu lâu hơn ở dấu phẩy, nên mỗi ranh giới câu
 * lấy một quãng lặng vừa gần vị trí ước tính (theo số ký tự) vừa dài; chọn cả bộ cùng lúc (quy hoạch động) để các
 * chỗ cắt đi theo thứ tự và không dùng chung một quãng lặng. Cắt ở giữa quãng lặng. Không có quãng lặng hợp lý
 * thì cắt ở vị trí ước tính.
 */
export function segmentsFromSilences(sentences: string[], duration: number, silences: [number, number][]): Segment[] {
  const n = sentences.length;
  if (n <= 1) return [[0, duration]];
  const total = sentences.reduce((a, s) => a + s.length + 1, 0);
  const expect: number[] = [];
  let acc = 0;
  for (let b = 0; b < n - 1; b++) {
    acc += sentences[b].length + 1;
    expect.push((acc / total) * duration);
  }
  const real = silences
    .map(([s, e]) => ({ mid: (s + e) / 2, len: e - s }))
    .filter((x) => x.mid > 0.3 && x.mid < duration - 0.3);
  // Ứng viên cho từng ranh giới: quãng lặng trong cửa sổ ±25% độ dài clip, cộng một chỗ cắt ước tính (phạt cố định)
  const cands = expect.map((ex) => {
    const list = real
      .filter((x) => Math.abs(x.mid - ex) <= duration * 0.25)
      .map((x) => ({ mid: x.mid, cost: (2.5 * Math.abs(x.mid - ex)) / duration - Math.min(x.len, 0.8) }));
    list.push({ mid: ex, cost: 0.4 });
    return list.sort((a, b) => a.mid - b.mid);
  });
  // best[b][k]: tổng chi phí nhỏ nhất khi ranh giới b dùng ứng viên k
  const best: number[][] = [];
  const from: number[][] = [];
  cands.forEach((list, b) => {
    best.push([]);
    from.push([]);
    list.forEach((c, k) => {
      if (b === 0) {
        best[b][k] = c.cost;
        from[b][k] = -1;
        return;
      }
      let v = Infinity;
      let arg = -1;
      cands[b - 1].forEach((p, j) => {
        if (p.mid < c.mid - 0.3 && best[b - 1][j] < v) {
          v = best[b - 1][j];
          arg = j;
        }
      });
      best[b][k] = v + c.cost;
      from[b][k] = arg;
    });
  });
  const last = best[n - 2];
  let k = last.indexOf(Math.min(...last));
  const cuts: number[] = new Array(n - 1);
  for (let b = n - 2; b >= 0; b--) {
    if (k < 0 || !Number.isFinite(best[b][k])) {
      // Không xếp được theo thứ tự (clip quá ngắn so với số câu): dùng vị trí ước tính
      for (let x = b; x >= 0; x--) cuts[x] = expect[x];
      break;
    }
    cuts[b] = cands[b][k].mid;
    k = from[b][k];
  }
  const out: Segment[] = [];
  let start = 0;
  for (const c of cuts) {
    out.push([round2(start), round2(c)]);
    start = c;
  }
  out.push([round2(start), round2(duration)]);
  return out;
}

const round2 = (x: number) => Math.round(x * 100) / 100;

/** Khi chưa có bản cắt sẵn: ước theo số ký tự, nới mỗi đầu một chút để không mất chữ */
export function estimateSegment(sentences: string[], part: number, duration: number, pad = 0.35): Segment {
  const total = sentences.reduce((a, s) => a + s.length + 1, 0);
  const before = sentences.slice(0, part).reduce((a, s) => a + s.length + 1, 0);
  const len = sentences[part].length + 1;
  const s = (before / total) * duration;
  const e = ((before + len) / total) * duration;
  return [round2(Math.max(0, s - pad)), round2(Math.min(duration, e + pad))];
}

/* ---------- Chép có trọng tâm: chọn ô trống ---------- */

export interface FocusGap {
  /** Chỉ số từ hiển thị bị che */
  word: number;
  /** Đáp án (từ hiển thị, bỏ dấu câu hai đầu) */
  answer: string;
  cat: DictCat;
}

const stripEdge = (w: string) => w.replace(/^[^A-Za-z0-9']+|[^A-Za-z0-9']+$/g, '').replace(/^'+|'+$/g, '');

/**
 * Chọn 2–4 ô trống cho một câu: ưu tiên viết tắt (we'll, it's), đuôi -s/-ed, số, âm nối, rồi từ đọc lướt.
 * Không che tên riêng, không che hai từ liền nhau; cố lấy nhiều loại khác nhau. `prefer`: loại người học hay hụt.
 */
export function focusGaps(text: string, prefer: DictCat[] = []): FocusGap[] {
  const { words, units } = toUnits(text);
  const cands: (FocusGap & { score: number })[] = [];
  words.forEach((w, i) => {
    const answer = stripEdge(w);
    if (!answer || !/[A-Za-z0-9]/.test(answer)) return;
    if (/[-–—/]/.test(answer)) return;
    const idx = units.findIndex((u) => u.from === i);
    if (idx < 0) return;
    const own = units.filter((u) => u.from === i);
    const cat = classifyUnit(words, units, idx);
    if (cat === 'name' || cat === 'other') return;
    let score = cat === 'ending' ? 4 : cat === 'number' ? 4 : cat === 'linking' ? 3 : 2;
    if (own.some((u) => u.contracted)) score = 5;
    if (cat === 'weak' && /^(the|a|i)$/i.test(answer)) score = 1;
    if (prefer.includes(cat)) score += 1.5;
    // Từ đầu câu và từ cuối câu dễ nghe nhất (đứng rời), ít đáng che hơn
    if (i === 0) score -= 1;
    cands.push({ word: i, answer, cat, score });
  });
  const max = words.length >= 16 ? 4 : 3;
  const picked: (FocusGap & { score: number })[] = [];
  const free = (c: FocusGap) => picked.every((p) => Math.abs(p.word - c.word) > 1);
  const sorted = cands.slice().sort((a, b) => b.score - a.score || a.word - b.word);
  // Lượt 1: mỗi loại một ô; lượt 2: lấp cho đủ
  for (const c of sorted) if (picked.length < max && free(c) && !picked.some((p) => p.cat === c.cat)) picked.push(c);
  for (const c of sorted) if (picked.length < max && free(c) && !picked.includes(c)) picked.push(c);
  return picked.sort((a, b) => a.word - b.word).map(({ word, answer, cat }) => ({ word, answer, cat }));
}

/** Chấm một ô trống */
export function checkGap(answer: string, typed: string): WordState {
  const a = toUnits(answer).units.map((u) => u.key);
  const b = toUnits(typed).units.map((u) => u.key);
  if (!b.length) return 'missing';
  if (a.join(' ') === b.join(' ')) return 'ok';
  if (a.length === 1 && b.length === 1 && isNear(a[0], b[0])) return 'near';
  return 'wrong';
}

/** Độ chính xác của một câu điền ô */
export function gapAccuracy(states: WordState[]): number {
  if (!states.length) return 0;
  return states.reduce((a, s) => a + (s === 'ok' ? 1 : s === 'near' ? 0.5 : 0), 0) / states.length;
}

/* ---------- Sổ lỗi nghe ---------- */

export interface DictLog {
  /** Số chỗ đã gặp theo loại */
  seen: Partial<Record<DictCat, number>>;
  /** Số chỗ nghe sai hoặc bỏ sót theo loại */
  miss: Partial<Record<DictCat, number>>;
  sentences: number;
}

export const emptyLog = (): DictLog => ({ seen: {}, miss: {}, sentences: 0 });

/** Ghi kết quả một câu chép (cả câu) */
export function logDict(log: DictLog, r: DictResult): DictLog {
  const seen = { ...log.seen };
  const miss = { ...log.miss };
  const units = r.units.map((x) => x.unit);
  r.units.forEach((x, k) => {
    const cat = x.cat ?? classifyUnit(r.words, units, k);
    seen[cat] = (seen[cat] ?? 0) + 1;
    if (x.state === 'wrong' || x.state === 'missing') miss[cat] = (miss[cat] ?? 0) + 1;
  });
  return { seen, miss, sentences: log.sentences + 1 };
}

/** Ghi kết quả một câu điền ô */
export function logGaps(log: DictLog, gaps: FocusGap[], states: WordState[]): DictLog {
  const seen = { ...log.seen };
  const miss = { ...log.miss };
  gaps.forEach((g, k) => {
    seen[g.cat] = (seen[g.cat] ?? 0) + 1;
    if (states[k] === 'wrong' || states[k] === 'missing') miss[g.cat] = (miss[g.cat] ?? 0) + 1;
  });
  return { seen, miss, sentences: log.sentences + 1 };
}

/** Các loại hay hụt nhất (cần gặp ít nhất `minSeen` chỗ), tỉ lệ sai giảm dần */
export function weakest(log: DictLog, minSeen = 5): { cat: DictCat; rate: number; miss: number; seen: number }[] {
  return DICT_CATS.map((c) => ({ cat: c.id, seen: log.seen[c.id] ?? 0, miss: log.miss[c.id] ?? 0 }))
    .filter((x) => x.seen >= minSeen && x.miss > 0)
    .map((x) => ({ ...x, rate: x.miss / x.seen }))
    .sort((a, b) => b.rate - a.rate || b.miss - a.miss);
}
