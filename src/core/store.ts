import { addQa, noteKey, realDay, removeNote, scheduleNote, setMemo, upsertNote, type NoteInput } from './notes';
import { EMPTY_LEARN, type LearnState } from './cando';
import { newChunkCard, scheduleChunk } from './chunks';
import { createStore } from 'zustand/vanilla';
import { SCENES, SHOP } from '../data/content';
import { scheduleAfter, SRS_MAX_BOX, boxOf } from './srs';
import { objectiveMetBy } from './progress';
import { PRON_RECENT_WINDOW } from '../data/pronunciation';
import type { EvaluatedToken, GameState, WeakWord } from '../types/game';
import { dayKey, yesterdayKey } from './clock';
import { FUNCTION_WORDS } from './evaluator';
import { applyQuestProgress } from './quests';
import { chaNeed, levelTitle, MAX_LV, nextRep } from './career';
import { AudioBus, SFX, Voice } from '../audio/audioSystem';
import { isNewLessonDay, lessonCharisma, lessonLock, countsForRep, practiceCharisma } from './lesson';
import { migrateReviewDays } from './review';
import { addTime, goalOf } from './studytime';
import { performBonus } from './show';

const STORAGE_KEY_V2 = 'mclife.v2';
const STORAGE_KEY_V1 = 'mclife.v1';

/** Trường của bản cũ (thành phố, đồng hồ, năng lượng, tiền, tắt tiếng, chỉ điểm ngày đầu); bỏ khỏi bản lưu khi tải. */
const LEGACY_KEYS = ['energy', 'maxEnergy', 'cash', 'clock', 'loc', 'dayFresh', 'tour', 'muted'];

const DEFAULT_STATE: GameState = {
  v: 2,
  charisma: { lv: 1, pts: 0 },
  rep: { avg: 0, n: 0 },
  xp: 0,
  day: 0,
  dayDate: '',
  doneToday: {},
  streak: { count: 0, best: 0, last: '' },
  items: {},
  gigsDone: {},
  stats: {
    shows: 0,
    daily: 0,
    mastered: 0,
    bestStars: {},
  },
  learned: [],
  weak: [],
  quests: { phraseStars: {}, streetDone: {}, done: {}, chapterDone: {} },
  voiceURI: null,
  pron: { progress: {}, recent: [] },
  notes: {},
  noteSkip: [],
  speak: { long: {}, interp: {} },
  learn: deepClone(EMPTY_LEARN as LearnState),
  time: {},
  goalMin: 60,
  reviewReal: false,
};

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj));
}

function deepMerge<T extends Record<string, any>>(target: T, source: any): T {
  if (!source || typeof source !== 'object') return target;
  const out: any = Array.isArray(target) ? [...target] : { ...target };
  for (const key of Object.keys(source)) {
    const sVal = source[key];
    const tVal = out[key];
    if (sVal && typeof sVal === 'object' && !Array.isArray(sVal) && tVal && typeof tVal === 'object' && !Array.isArray(tVal)) {
      out[key] = deepMerge(tVal, sVal);
    } else if (sVal !== undefined) {
      out[key] = sVal;
    }
  }
  return out;
}

/** Dựng bản lưu đầy đủ từ dữ liệu thô (bản lưu trên máy hoặc bản đồng bộ từ máy khác): bù trường mặc định, bỏ trường cũ. */
export function hydrateState(raw: unknown): GameState {
  const merged = deepMerge(deepClone(DEFAULT_STATE), raw) as GameState & Record<string, unknown>;
  for (const k of LEGACY_KEYS) delete merged[k];
  // Lịch ôn từ yếu, cụm mang về và kiểm tra tuần chuyển sang ngày thật (2026-12-06)
  if (!merged.reviewReal) return { ...migrateReviewDays(merged, realDay()), reviewReal: true };
  return merged;
}

function loadInitialState(): GameState {
  const base = deepClone(DEFAULT_STATE);
  if (typeof window === 'undefined') return base;
  try {
    const rawV2 = window.localStorage.getItem(STORAGE_KEY_V2);
    if (rawV2) return hydrateState(JSON.parse(rawV2));
    // Chuyển bản lưu v1 (bản một file HTML) sang v2
    const rawV1 = window.localStorage.getItem(STORAGE_KEY_V1);
    if (rawV1) {
      const v1 = JSON.parse(rawV1);
      if (typeof v1.xp === 'number') base.xp = v1.xp;
      if (typeof v1.day === 'number') base.day = v1.day;
      if (typeof v1.voiceURI === 'string') base.voiceURI = v1.voiceURI;
      if (v1.charisma && typeof v1.charisma.lv === 'number') {
        base.charisma = { lv: v1.charisma.lv, pts: v1.charisma.pts || 0 };
      }
      if (v1.gigsDone && typeof v1.gigsDone === 'object') {
        for (const [k, count] of Object.entries(v1.gigsDone)) {
          if (k !== 'cafe' && k !== 'coffee' && typeof count === 'number') base.stats.shows += count;
        }
      }
      window.localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(base));
    }
  } catch {
    // Bỏ qua lỗi bộ nhớ (chế độ riêng tư, bản lưu hỏng)
  }
  return base;
}

let saveTimer: number | null = null;

function persistStateNow(st: GameState) {
  if (typeof window === 'undefined') return;
  if (saveTimer) {
    window.clearTimeout(saveTimer);
    saveTimer = null;
  }
  try {
    window.localStorage.setItem(STORAGE_KEY_V2, JSON.stringify(st));
  } catch {
    // Hết dung lượng hoặc chế độ riêng tư
  }
}

function persistStateDebounced(st: GameState) {
  if (typeof window === 'undefined') return;
  if (saveTimer) window.clearTimeout(saveTimer);
  saveTimer = window.setTimeout(() => {
    persistStateNow(st);
  }, 120);
}

export interface ToastItem {
  id: number;
  msg: string;
  tone: 'info' | 'success' | 'warn' | 'error' | 'pink';
}

/** Kết quả bài vừa xong, hiện ở màn kết quả. */
export interface StageFinishSummary {
  sceneId: string;
  avgStars: number;
  roundedStars: number;
  charismaEarned: number;
  xpEarned: number;
  listeningXpEarned: number;
  /** Buổi diễn này có đạt mục tiêu CEFR của cảnh không. */
  objectiveMet: boolean;
}

export interface GameStore {
  state: GameState;
  toasts: ToastItem[];
  activeSceneId: string | null;
  resultSummary: StageFinishSummary | null;
  /** Tình huống Phản xạ nhanh đã làm trong phiên này (ưu tiên câu chưa làm). */
  streetTalkDoneIds: Record<string, boolean>;
  /** Bài người học tự chọn (khóa của scriptList); null = bài theo ngày */
  lessonScriptKey: string | null;

  // Tiện ích
  /** Thưởng từ món đồ đã mua ở bản cũ (bản lưu cũ vẫn giữ). */
  bonusOf: (key: 'cash' | 'cha' | 'xp') => number;
  toast: (msg: string, tone?: ToastItem['tone'], ms?: number) => void;
  saveNow: () => void;
  /** Cộng XP/Charisma. `practice`: hoạt động ở tab Luyện tập, Đi tour, Sổ tay: Charisma tính từ XP (practiceCharisma). Có thưởng thì tính là đã học hôm nay (chuỗi ngày). */
  gain: (deltas: { xp?: number; charisma?: number; practice?: boolean }) => void;
  /** Cộng thời gian học / mở mic (giây) vào ngày thật hôm nay (core/studytime.ts). */
  addStudyTime: (studySec: number, speakSec?: number) => void;
  /** Đổi mục tiêu phút học mỗi ngày. */
  setGoalMin: (min: number) => void;

  // Ngày học và bài học
  touchStreak: () => number;
  rollLessonDay: () => void;
  startLesson: (sceneId: string, scriptKey?: string | null) => boolean;
  closeLesson: () => void;
  finishScene: (
    turnStars: number[],
    speakingXpTotal: number,
    listeningXpTotal: number,
    /** Buổi diễn sống: `perform` = chế độ Diễn (tính danh tiếng), `heat` = độ nóng khán phòng cuối show */
    live?: { perform: boolean; heat: number }
  ) => void;
  addWeakWordsFromTokens: (sceneId: string, cueText: string, tokens: EvaluatedToken[]) => void;
  resolveWeakWord: (key: string, status: 'ok' | 'near') => void;
  /** Sổ từ tự chọn: thêm hoặc đổi nhãn; bỏ cả hai nhãn là xoá mục. */
  saveNote: (input: NoteInput) => void;
  dropNote: (key: string) => void;
  memoNote: (key: string, memo: string) => void;
  /** Lưu hỏi đáp với AI vào sổ; chưa có mục thì ghi mục mới với nhãn Từ mới. */
  qaNote: (input: NoteInput, q: string, a: string) => void;
  reviewNote: (key: string, correct: boolean) => void;
  skipNoteSuggest: (key: string) => void;
  /** Ghi kết quả một lượt nói dài; trả về XP vừa cộng. */
  recordLong: (id: string, stars: number, wpm: number | null, blind: boolean) => number;
  /** Ghi kết quả một bộ dịch nối tiếp; trả về XP vừa cộng. */
  recordInterp: (id: string, stars: number, bucket?: 'interp' | 'register') => number;
  unlockPhrase: (phraseId: string) => void;

  // Phản xạ nhanh, nhiệm vụ, phát âm
  markStreetTalkUsed: (itemId: string) => void;
  recordPhraseStars: (phraseId: string, stars: number) => void;
  evaluateQuests: () => void;
  recordPron: (drillId: string, ok: boolean) => void;

  // Phòng luyện: khởi động bằng cụm, nhịp ngắt nghỉ, năng lực, kiểm tra tuần
  /** Ghi nhận sau khi hoàn thành một kịch bản: +1 lần gặp, lượt tự nói đạt, cụm mới vào hộp ôn. */
  recordStageLearning: (p: { scriptKey: string; sceneId: string; unsupportedPasses: number; chunkIds: string[] }) => number;
  gradeChunk: (chunkId: string, correct: boolean) => void;
  recordRhythm: (drillId: string, ok: boolean) => void;
  recordWeekly: (score: number) => void;
}

let toastSeq = 1;

/** Store thuần (Zustand vanilla). */
export const gameStore = createStore<GameStore>((set, get) => ({
  state: loadInitialState(),
  toasts: [],
  activeSceneId: null,
  resultSummary: null,
  streetTalkDoneIds: {},
  lessonScriptKey: null,

  bonusOf: (key) => {
    const items = get().state.items;
    let sum = 0;
    for (const shopItem of SHOP) {
      if (items[shopItem.id] && shopItem.bonus && typeof shopItem.bonus[key] === 'number') {
        sum += shopItem.bonus[key]!;
      }
    }
    return sum;
  },

  toast: (msg, tone = 'info', ms = 2400) => {
    const id = toastSeq++;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { id, msg, tone }] }));
    if (typeof window !== 'undefined') {
      window.setTimeout(() => {
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
      }, ms);
    }
  },

  saveNow: () => {
    persistStateNow(get().state);
  },

  gain: ({ xp = 0, charisma: chaIn = 0, practice = false }) => {
    const st = deepClone(get().state);
    const charisma = chaIn + (practice ? practiceCharisma(xp) : 0);
    if (xp !== 0) st.xp = Math.max(0, Math.round(st.xp + xp));

    let leveledUpTo: number | null = null;
    if (charisma !== 0) {
      st.charisma.pts = Math.max(0, st.charisma.pts + Math.round(charisma));
      while (st.charisma.lv < MAX_LV && st.charisma.pts >= chaNeed(st.charisma.lv)) {
        st.charisma.pts -= chaNeed(st.charisma.lv);
        st.charisma.lv += 1;
        leveledUpTo = st.charisma.lv;
      }
      if (st.charisma.lv >= MAX_LV) st.charisma.pts = 0;
    }

    set({ state: st });
    persistStateDebounced(st);
    // Chuỗi ngày chỉ tăng khi thật sự học (có thưởng), không phải chỉ mở app
    if (xp > 0 || charisma > 0) get().touchStreak();

    if (leveledUpTo !== null && typeof window !== 'undefined') {
      const lv = leveledUpTo;
      window.setTimeout(() => {
        SFX.play('levelUp');
        const unlocked = Object.values(SCENES)
          .filter((sc) => sc.reqLv === lv)
          .map((sc) => sc.title);
        get().toast(`✨ Lên Lv.${lv} · ${levelTitle(lv)}!` + (unlocked.length ? ` Mở khoá: ${unlocked.join(', ')}` : ''), 'pink', 4200);
      }, 650);
    }
  },

  touchStreak: () => {
    const st = deepClone(get().state);
    const today = dayKey();
    const yesterday = yesterdayKey();

    if (st.streak.last === today) {
      // unchanged
    } else if (st.streak.last === yesterday) {
      st.streak.count += 1;
    } else {
      st.streak.count = 1;
    }
    st.streak.last = today;
    st.streak.best = Math.max(st.streak.best, st.streak.count);

    set({ state: st });
    persistStateDebounced(st);
    return st.streak.count;
  },

  /** Sang ngày thật mới: tăng ngày học (kịch bản xoay theo ngày), xoá dấu "đã làm hôm nay", tính chuỗi ngày. */
  rollLessonDay: () => {
    const st = deepClone(get().state);
    const today = dayKey();
    if (isNewLessonDay(st.dayDate, today)) {
      st.day += 1;
      st.dayDate = today;
      st.doneToday = {};
      set({ state: st });
      persistStateNow(st);
    }
  },

  addStudyTime: (studySec, speakSec = 0) => {
    if (studySec <= 0 && speakSec <= 0) return;
    const st = get().state;
    const today = dayKey();
    const next = { ...st, time: addTime(st.time, today, studySec, speakSec) };
    set({ state: next });
    persistStateDebounced(next);
    // Học thật từ 1 phút trở lên trong ngày cũng giữ chuỗi ngày (cả khi chưa có thưởng XP)
    if (st.streak.last !== today && (next.time[today]?.study ?? 0) >= 60) get().touchStreak();
  },

  setGoalMin: (min) => {
    const next = { ...get().state, goalMin: goalOf(min) };
    set({ state: next });
    persistStateNow(next);
  },

  /** Vào bài: chỉ xét cấp MC và danh tiếng. Gọi từ một thao tác chạm để mở khoá âm thanh. */

  startLesson: (sceneId, scriptKey = null) => {
    const scene = SCENES[sceneId];
    if (!scene) return false;
    const st = get().state;
    if (lessonLock(scene, st.charisma.lv, st.rep)) {
      SFX.play('error');
      return false;
    }
    SFX.unlock();
    AudioBus.reset();
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      try {
        const u = new SpeechSynthesisUtterance('');
        u.volume = 0;
        window.speechSynthesis.speak(u);
      } catch {
        // ignore
      }
    }
    set({ lessonScriptKey: scriptKey, activeSceneId: sceneId, resultSummary: null });
    return true;
  },

  closeLesson: () => {
    Voice.stop();
    set({ resultSummary: null, activeSceneId: null, lessonScriptKey: null });
  },
  finishScene: (turnStars, speakingXpTotal, listeningXpTotal, live) => {
    const { activeSceneId, state } = get();
    if (!activeSceneId) return;
    const scene = SCENES[activeSceneId];
    if (!scene) return;

    const avg = turnStars.length > 0 ? turnStars.reduce((a, b) => a + b, 0) / turnStars.length : 0;
    const perform = Boolean(live?.perform);
    const charismaEarned = Math.round(
      lessonCharisma(scene.reward.charisma, avg, {
        isShow: scene.type === 'show',
        repeatToday: Boolean(state.doneToday[activeSceneId]),
        bonusCha: get().bonusOf('cha'),
      }) * (perform ? performBonus(live?.heat ?? 0) : 1)
    );
    const next = deepClone(state);
    next.gigsDone[activeSceneId] = (next.gigsDone[activeSceneId] || 0) + 1;
    next.doneToday[activeSceneId] = true;
    if (scene.type === 'show') {
      next.stats.shows += 1;
      // Danh tiếng chỉ đổi khi Diễn; Tập thì luyện thoải mái, không ảnh hưởng
      if (countsForRep(scene.type, perform)) next.rep = nextRep(next.rep || { avg: 0, n: 0 }, avg);
    } else {
      next.stats.daily += 1;
    }
    const rounded = Math.round(avg);
    next.stats.bestStars[activeSceneId] = Math.max(next.stats.bestStars[activeSceneId] || 0, rounded);
    set({
      state: next,
      resultSummary: {
        sceneId: activeSceneId,
        avgStars: avg,
        roundedStars: rounded,
        charismaEarned,
        xpEarned: speakingXpTotal + listeningXpTotal,
        listeningXpEarned: listeningXpTotal,
        objectiveMet: objectiveMetBy(avg),
      },
    });
    get().gain({ charisma: charismaEarned });
    get().evaluateQuests();
    persistStateNow(get().state);
  },

  addWeakWordsFromTokens: (sceneId, cueText, tokens) => {
    const st = deepClone(get().state);
    let changed = false;

    for (const tok of tokens) {
      if (tok.status === 'ok') continue;
      const clean = tok.clean;
      if (!clean || clean.length < 3 || FUNCTION_WORDS.has(clean)) continue;

      const existingIdx = st.weak.findIndex((w) => w.key === clean);
      if (existingIdx >= 0) {
        const ex = st.weak[existingIdx];
        ex.misses += 1;
        if (tok.status === 'bad') ex.status = 'bad';
        ex.ctx = cueText;
        ex.scene = sceneId;
        ex.at = Date.now();
        ex.box = 1;
        ex.due = realDay();
        // Move to front
        st.weak.splice(existingIdx, 1);
        st.weak.unshift(ex);
      } else {
        const item: WeakWord = {
          key: clean,
          word: tok.word.replace(/[^a-zA-Z'-]/g, '') || clean,
          ctx: cueText,
          status: tok.status,
          misses: 1,
          scene: sceneId,
          at: Date.now(),
          box: 1,
          due: realDay(),
        };
        st.weak.unshift(item);
        if (st.weak.length > 60) st.weak.length = 60;
      }
      changed = true;
    }

    if (changed) {
      set({ state: st });
      persistStateDebounced(st);
    }
  },

  resolveWeakWord: (key, status) => {
    const st = deepClone(get().state);
    const idx = st.weak.findIndex((w) => w.key === key);
    if (idx < 0) return;

    const item = st.weak[idx];
    const bonusXp = get().bonusOf('xp');

    if (status === 'ok') {
      const baseXp = item.status === 'bad' ? 10 : 6;
      const earned = Math.round(baseXp * (1 + bonusXp));
      const today = realDay();
      const reviewed = scheduleAfter(item, true, today);
      if (boxOf(item) >= SRS_MAX_BOX) {
        // Đúng ở hộp cao nhất: coi như đã làm chủ từ này
        st.weak.splice(idx, 1);
        st.stats.mastered += 1;
        set({ state: st });
        get().gain({ xp: earned, practice: true });
        SFX.play('correct');
        get().toast(`🎉 Đã làm chủ từ "${item.word}" (+${earned} XP)!`, 'success');
      } else {
        st.weak[idx] = reviewed;
        set({ state: st });
        persistStateDebounced(st);
        get().gain({ xp: earned, practice: true });
        SFX.play('correct');
        const gap = (reviewed.due ?? today) - today;
        get().toast(`Đúng! "${item.word}" sẽ ôn lại sau ${gap} ngày (+${earned} XP)`, 'success');
      }
    } else {
      const again = scheduleAfter(item, false, realDay());
      st.weak[idx] = again;
      set({ state: st });
      persistStateDebounced(st);
      SFX.play('ting');
      get().toast(`Gần chuẩn rồi! "${item.word}" sẽ ôn lại ngày mai.`, 'info');
    }
  },

  saveNote: (input) => {
    const st = get().state;
    const notes = upsertNote(st.notes ?? {}, input, realDay());
    if (notes === st.notes) return;
    const next = { ...st, notes };
    set({ state: next });
    persistStateNow(next);
  },

  dropNote: (key) => {
    const st = get().state;
    const next = { ...st, notes: removeNote(st.notes ?? {}, key) };
    set({ state: next });
    persistStateNow(next);
  },

  qaNote: (input, q, a) => {
    const st = get().state;
    const key = noteKey(input.text);
    let notes = st.notes ?? {};
    if (!notes[key]) notes = upsertNote(notes, { ...input, vocab: true }, realDay());
    notes = addQa(notes, key, q, a);
    if (notes === st.notes) return;
    const next = { ...st, notes };
    set({ state: next });
    persistStateNow(next);
  },

  memoNote: (key, memo) => {
    const st = get().state;
    const next = { ...st, notes: setMemo(st.notes ?? {}, key, memo) };
    set({ state: next });
    persistStateDebounced(next);
  },

  reviewNote: (key, correct) => {
    const st = get().state;
    const note = st.notes?.[key];
    if (!note) return;
    const next = { ...st, notes: { ...st.notes, [key]: scheduleNote(note, correct, realDay()) } };
    set({ state: next });
    persistStateDebounced(next);
  },

  skipNoteSuggest: (key) => {
    const st = get().state;
    if (st.noteSkip?.includes(key)) return;
    const next = { ...st, noteSkip: [...(st.noteSkip ?? []), key].slice(-200) };
    set({ state: next });
    persistStateDebounced(next);
  },

  recordLong: (id, stars, wpm, blind) => {
    const st = get().state;
    const old = st.speak?.long?.[id];
    const better = stars > (old?.stars ?? 0);
    const entry = {
      stars: Math.max(stars, old?.stars ?? 0),
      tries: (old?.tries ?? 0) + 1,
      wpm: better || old?.wpm === undefined ? wpm ?? old?.wpm : old.wpm,
      blind: old?.blind || (blind && stars >= 2) || undefined,
    };
    const next = { ...st, speak: { ...(st.speak ?? {}), long: { ...(st.speak?.long ?? {}), [id]: entry }, interp: st.speak?.interp ?? {} } };
    set({ state: next });
    persistStateNow(next);
    // Nói dài là việc khó nhất: 15 XP mỗi sao, thêm 10 nếu không nhìn dàn ý
    const xp = stars * 15 + (blind && stars >= 2 ? 10 : 0);
    if (xp > 0) get().gain({ xp, practice: true });
    return xp;
  },

  recordInterp: (id, stars, bucket = 'interp') => {
    const st = get().state;
    const speak = st.speak ?? { long: {}, interp: {} };
    const old = speak[bucket]?.[id];
    const entry = { stars: Math.max(stars, old?.stars ?? 0), tries: (old?.tries ?? 0) + 1 };
    const next = { ...st, speak: { ...speak, long: speak.long ?? {}, interp: speak.interp ?? {}, [bucket]: { ...(speak[bucket] ?? {}), [id]: entry } } };
    set({ state: next });
    persistStateNow(next);
    const xp = stars * 10;
    if (xp > 0) get().gain({ xp, practice: true });
    return xp;
  },

  unlockPhrase: (phraseId) => {
    const st = get().state;
    if (st.learned.includes(phraseId)) return;
    const next = deepClone(st);
    next.learned.push(phraseId);
    set({ state: next });
    persistStateDebounced(next);
  },

  markStreetTalkUsed: (itemId) => {
    set((s) => ({
      streetTalkDoneIds: { ...s.streetTalkDoneIds, [itemId]: true },
    }));
    const st = get().state;
    if (st.quests.streetDone[itemId]) return;
    const next = deepClone(st);
    next.quests.streetDone[itemId] = true;
    set({ state: next });
    persistStateDebounced(next);
    get().evaluateQuests();
  },

  recordStageLearning: ({ scriptKey, sceneId, unsupportedPasses, chunkIds }) => {
    const next = deepClone(get().state);
    const learn = next.learn;
    learn.exposure[scriptKey] = (learn.exposure[scriptKey] ?? 0) + 1;
    if (unsupportedPasses > 0) {
      learn.unsupported[sceneId] = (learn.unsupported[sceneId] ?? 0) + unsupportedPasses;
    }
    let added = 0;
    for (const id of chunkIds) {
      if (!learn.chunks[id]) {
        learn.chunks[id] = newChunkCard(realDay());
        added++;
      }
    }
    set({ state: next });
    persistStateDebounced(next);
    return added;
  },

  gradeChunk: (chunkId, correct) => {
    const next = deepClone(get().state);
    next.learn.chunks[chunkId] = scheduleChunk(next.learn.chunks[chunkId], correct, realDay());
    set({ state: next });
    persistStateDebounced(next);
  },

  recordRhythm: (drillId, ok) => {
    if (!ok) return;
    const next = deepClone(get().state);
    next.learn.rhythm[drillId] = (next.learn.rhythm[drillId] ?? 0) + 1;
    set({ state: next });
    persistStateDebounced(next);
  },

  recordWeekly: (score) => {
    const next = deepClone(get().state);
    next.learn.weekly.lastDay = realDay();
    next.learn.weekly.history = [...next.learn.weekly.history, { day: realDay(), score: Math.round(score) }].slice(-12);
    set({ state: next });
    persistStateDebounced(next);
  },

  recordPhraseStars: (phraseId, stars) => {
    const next = deepClone(get().state);
    next.quests.phraseStars[phraseId] = Math.max(next.quests.phraseStars[phraseId] || 0, stars);
    set({ state: next });
    persistStateDebounced(next);
    get().evaluateQuests();
  },

  evaluateQuests: () => {
    const st = get().state;
    const res = applyQuestProgress(st);
    if (res.newQuests.length === 0 && res.newChapters.length === 0) return;
    const next = deepClone(st);
    next.quests = res.quests;
    set({ state: next });
    persistStateDebounced(next);
    for (const d of res.newQuests) {
      get().toast(`✅ Hoàn thành nhiệm vụ: ${d.title}`, 'success', 3200);
    }
    for (const c of res.newChapters) {
      get().toast(`🏆 Hoàn thành ${c.title}!`, 'success', 3800);
    }
    if (res.xp > 0 || res.charisma > 0) {
      get().gain({ xp: res.xp, charisma: res.charisma });
    }
  },

  recordPron: (drillId, ok) => {
    const next = deepClone(get().state);
    const prev = next.pron.progress[drillId] || { tries: 0, ok: 0 };
    next.pron.progress[drillId] = { tries: prev.tries + 1, ok: prev.ok + (ok ? 1 : 0) };
    next.pron.recent = [...next.pron.recent, drillId].slice(-PRON_RECENT_WINDOW);
    set({ state: next });
    persistStateDebounced(next);
    if (ok) get().gain({ xp: 5, practice: true });
  },
}));
