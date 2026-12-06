import './handsfree.css';
import { SpeechEngine, Voice } from '../../../audio/audioSystem';
import {
  buildSession,
  chunkItems,
  interpItems,
  mcItems,
  pickItems,
  repeatGapMs,
  sessionSeconds,
  thinkGapMs,
  type HfItem,
  type HfSource,
  type HfStep,
  type HfThink,
} from '../../../core/handsfree';
import { realDay } from '../../../core/notes';
import { gameStore } from '../../../core/store';
import { append, clear, h } from '../../dom';
import { markActive } from '../../studyClock';

/**
 * Nghe–nói rảnh tay (kiểu Pimsleur): máy đọc gợi ý tiếng Việt, chừa khoảng lặng để bạn tự nói to
 * câu tiếng Anh, rồi phát giọng mẫu để bạn so và nói theo. Câu mới được gọi lại nhiều lần trong buổi.
 * Không chấm, không cần mic, không cần nhìn màn hình. Luật ở core/handsfree.ts.
 */

const SOURCES: { id: HfSource; label: string; desc: string }[] = [
  { id: 'mc', label: 'Câu MC đã học', desc: 'Lời dẫn trong các bài Sân khấu bạn đã học' },
  { id: 'chunk', label: 'Cụm mang về', desc: 'Cụm MC dùng nhiều nhất' },
  { id: 'interp', label: 'Dịch Việt → Anh', desc: 'Câu phát biểu cần dịch nối tiếp' },
];
const LENGTHS = [10, 20, 30];
const THINKS: { id: HfThink; label: string }[] = [
  { id: 'short', label: 'Nhanh' },
  { id: 'normal', label: 'Vừa' },
  { id: 'long', label: 'Thong thả' },
];
const PREF_KEY = 'mclife.hf.prefs';
/** XP cho mỗi phút nghe–nói rảnh tay (Charisma theo luật luyện tập) */
const XP_PER_MIN = 2;

interface Prefs {
  source: HfSource;
  minutes: number;
  think: HfThink;
  viVoice: boolean;
  showEn: boolean;
}

function loadPrefs(): Prefs {
  const def: Prefs = { source: 'mc', minutes: 20, think: 'normal', viVoice: true, showEn: false };
  try {
    return { ...def, ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') };
  } catch {
    return def;
  }
}

function savePrefs(p: Prefs) {
  try {
    localStorage.setItem(PREF_KEY, JSON.stringify(p));
  } catch {
    // chế độ riêng tư
  }
}

/** Giọng tiếng Việt của máy (iPhone có sẵn giọng "Linh"). */
function viVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const all = window.speechSynthesis.getVoices();
  return all.find((v) => v.lang?.toLowerCase().startsWith('vi')) ?? null;
}

export function mountHandsfree(root: HTMLElement): () => void {
  const prefs = loadPrefs();
  const host = h('div', { class: 'hf' });
  root.append(host);

  let run = 0; // mã lượt chạy: đổi là mọi bước đang chờ tự dừng
  let paused = false;
  let running = false;
  let items: HfItem[] = [];
  let steps: HfStep[] = [];
  let pos = 0;
  let phase = '';
  let shownEn = false;
  let startedAt = 0;
  let activeMs = 0;
  let lock: { release: () => Promise<void> } | null = null;
  let variant = 0;
  let disposed = false;

  const alive = (id: number) => id === run && !disposed;

  /** Chờ `ms`, dừng khi tạm dừng (không tính) và thoát khi đổi lượt chạy. */
  let pausedMs = 0;

  /** Chờ `ms`, dừng khi tạm dừng (không tính) và thoát khi đổi lượt chạy. `bar`: tô thanh khoảng lặng. */
  async function wait(ms: number, id: number, bar = false): Promise<boolean> {
    let left = ms;
    while (left > 0) {
      if (!alive(id)) return false;
      await new Promise((r) => setTimeout(r, 100));
      if (paused) pausedMs += 100;
      else {
        left -= 100;
        if (bar) host.querySelector<HTMLElement>('.hf-gap')?.style.setProperty('--p', `${Math.max(0, (1 - left / ms) * 100)}%`);
      }
    }
    return alive(id);
  }

  async function holdWhilePaused(id: number): Promise<boolean> {
    while (paused) {
      if (!alive(id)) return false;
      await new Promise((r) => setTimeout(r, 150));
      pausedMs += 150;
    }
    return alive(id);
  }

  function speakVi(text: string, id: number): Promise<void> {
    const voice = viVoice();
    if (!prefs.viVoice || !voice) return wait(Math.min(6000, 1200 + text.length * 45), id).then(() => undefined);
    return new Promise((resolve) => {
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = 1;
      let done = false;
      const end = () => {
        if (done) return;
        done = true;
        resolve();
      };
      u.onend = end;
      u.onerror = end;
      window.setTimeout(end, 2500 + text.length * 120);
      window.speechSynthesis.cancel();
      window.speechSynthesis.speak(u);
    });
  }

  async function playEn(en: string, id: number) {
    if (!(await holdWhilePaused(id))) return;
    shownEn = true;
    paint();
    await Voice.speak(en, { npcId: 'coach' });
  }

  async function doStep(step: HfStep, id: number): Promise<boolean> {
    const it = items[step.item];
    markActive();
    shownEn = false;
    phase = step.kind === 'intro' ? 'Câu mới: nghe gợi ý' : 'Nhớ lại: nghe gợi ý';
    paint();
    if (!(await holdWhilePaused(id))) return false;
    await speakVi(step.kind === 'intro' ? `Câu mới. ${it.vi}` : it.vi, id);
    if (!alive(id)) return false;
    if (step.kind === 'recall') {
      // Đoán trước: tự nói câu tiếng Anh trong khoảng lặng, rồi mới nghe mẫu
      phase = 'Nói to câu tiếng Anh';
      paint(true);
      if (!(await wait(thinkGapMs(it.en, prefs.think), id, true))) return false;
    }
    phase = 'Nghe mẫu';
    paint();
    await playEn(it.en, id);
    if (!alive(id)) return false;
    phase = 'Nói theo';
    paint(true);
    if (!(await wait(repeatGapMs(it.en), id, true))) return false;
    if (step.kind === 'intro') {
      // Câu mới: nghe và nói theo thêm một lần
      phase = 'Nghe lại mẫu';
      paint();
      await playEn(it.en, id);
      if (!alive(id)) return false;
      phase = 'Nói theo lần nữa';
      paint(true);
      if (!(await wait(repeatGapMs(it.en), id, true))) return false;
    }
    return true;
  }

  async function loop(id: number) {
    while (alive(id) && pos < steps.length) {
      const t0 = Date.now();
      const p0 = pausedMs;
      const ok = await doStep(steps[pos], id);
      if (!ok) return;
      activeMs += Math.max(0, Date.now() - t0 - (pausedMs - p0));
      pos += 1;
    }
    if (alive(id)) finish(true);
  }

  async function keepAwake() {
    try {
      const wl = (navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock;
      if (wl) lock = await wl.request('screen');
    } catch {
      lock = null;
    }
  }

  function pool(): HfItem[] {
    const st = gameStore.getState().state;
    if (prefs.source === 'chunk') return chunkItems(Object.keys(st.learn.chunks));
    if (prefs.source === 'interp') return interpItems();
    return mcItems(Object.keys(st.learn.exposure), st.charisma.lv);
  }

  function start() {
    // Mở khoá âm thanh trên iOS: phải gọi trong thao tác chạm
    if ('speechSynthesis' in window) window.speechSynthesis.speak(new SpeechSynthesisUtterance(''));
    items = pickItems(pool(), prefs.minutes, realDay() * 7 + variant, prefs.think);
    if (items.length === 0) return;
    steps = buildSession(items.length);
    pos = 0;
    paused = false;
    running = true;
    startedAt = Date.now();
    activeMs = 0;
    run += 1;
    void keepAwake();
    paint();
    void loop(run);
  }

  function stopAudio() {
    Voice.stop();
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  }

  function finish(completed: boolean) {
    run += 1;
    running = false;
    stopAudio();
    void lock?.release().catch(() => undefined);
    lock = null;
    const minutes = Math.floor(activeMs / 60000);
    const xp = minutes * XP_PER_MIN;
    if (xp > 0) gameStore.getState().gain({ xp, practice: true });
    renderSetup(completed || pos > 0 ? { minutes, xp, said: new Set(steps.slice(0, pos).map((s) => s.item)).size, completed } : null);
  }

  function chip<T extends string | number>(label: string, value: T, cur: T, set: (v: T) => void) {
    return h('button', { class: `chip${value === cur ? ' on' : ''}`, type: 'button', ariaPressed: String(value === cur), onclick: () => set(value) }, label);
  }

  function renderSetup(last: { minutes: number; xp: number; said: number; completed: boolean } | null) {
    clear(host);
    const update = (p: Partial<Prefs>) => {
      Object.assign(prefs, p);
      savePrefs(prefs);
      renderSetup(last);
    };
    const avail = pool();
    const preview = pickItems(avail, prefs.minutes, realDay() * 7 + variant, prefs.think);
    const est = Math.round(sessionSeconds(buildSession(preview.length), preview, prefs.think) / 60);
    const noVi = prefs.viVoice && !viVoice();
    append(host, [
      last
        ? h(
            'section',
            { class: 'panel card hf-done' },
            h('p', { class: 'npc-line' }, last.completed ? 'Xong buổi nghe–nói!' : 'Đã dừng buổi nghe–nói.'),
            h('p', { class: 'vi' }, `${last.said} câu · ${last.minutes} phút luyện${last.xp > 0 ? ` · +${last.xp} XP` : ''}. Mai nghe lại một buổi khác để câu đi vào trí nhớ dài hạn.`)
          )
        : null,
      h(
        'section',
        { class: 'panel card hf-setup' },
        h('span', { class: 'eyebrow' }, 'Nội dung'),
        h('div', { class: 'chips' }, ...SOURCES.map((s) => chip(s.label, s.id, prefs.source, (v) => update({ source: v })))),
        h('p', { class: 'vi hf-sub' }, `${SOURCES.find((s) => s.id === prefs.source)?.desc ?? ''} · ${avail.length} câu có sẵn`),
        h('span', { class: 'eyebrow' }, 'Độ dài buổi'),
        h('div', { class: 'chips' }, ...LENGTHS.map((m) => chip(`${m} phút`, m, prefs.minutes, (v) => update({ minutes: v })))),
        h('span', { class: 'eyebrow' }, 'Thời gian nghĩ trước khi nghe mẫu'),
        h('div', { class: 'chips' }, ...THINKS.map((t) => chip(t.label, t.id, prefs.think, (v) => update({ think: v })))),
        h(
          'div',
          { class: 'chips' },
          chip(prefs.viVoice ? 'Đọc gợi ý tiếng Việt: bật' : 'Đọc gợi ý tiếng Việt: tắt', 'x', prefs.viVoice ? 'x' : 'y', () => update({ viVoice: !prefs.viVoice })),
          chip(prefs.showEn ? 'Hiện chữ tiếng Anh: bật' : 'Hiện chữ tiếng Anh: tắt', 'x', prefs.showEn ? 'x' : 'y', () => update({ showEn: !prefs.showEn }))
        ),
        noVi ? h('p', { class: 'note-box warn' }, 'Máy này chưa có giọng đọc tiếng Việt, nên gợi ý chỉ hiện chữ (cần nhìn màn hình). Trên iPhone: Cài đặt › Trợ năng › Nội dung được đọc › Giọng nói › Tiếng Việt để tải giọng.') : null,
        h('p', { class: 'vi hf-sub' }, `Buổi này: ${preview.length} câu, khoảng ${est} phút. Giữ màn hình sáng (máy tự giữ nếu trình duyệt hỗ trợ); khoá máy thì buổi nghe tạm dừng.`),
        h(
          'div',
          { class: 'chips' },
          h('button', { class: 'btn', type: 'button', disabled: preview.length === 0, onclick: start }, 'Bắt đầu nghe–nói'),
          h(
            'button',
            {
              class: 'btn quiet',
              type: 'button',
              onclick: () => {
                variant += 1;
                renderSetup(last);
              },
            },
            'Đổi bộ câu khác'
          )
        )
      ),
    ]);
  }

  function paint(gap = false) {
    if (!running || disposed) return;
    clear(host);
    const step = steps[pos];
    const it = step ? items[step.item] : null;
    const pct = steps.length ? Math.round((pos / steps.length) * 100) : 0;
    const mins = Math.floor((Date.now() - startedAt) / 60000);
    host.append(
      h(
        'section',
        { class: 'panel card hf-run' },
        h('div', { class: 'hf-top' }, h('span', { class: 'eyebrow' }, `Bước ${Math.min(pos + 1, steps.length)}/${steps.length}`), h('span', { class: 'eyebrow' }, `${mins} phút`)),
        h('div', { class: 'hf-prog', style: { ['--p' as any]: `${pct}%` } }, h('i')),
        h('p', { class: `hf-phase${gap ? ' speak' : ''}` }, paused ? 'Đang tạm dừng' : phase),
        it ? h('p', { class: 'hf-vi' }, it.vi) : null,
        gap ? h('div', { class: 'hf-gap', style: { ['--p' as any]: '0%' } }, h('i')) : null,
        it && (shownEn || prefs.showEn) ? h('p', { class: 'hf-en' }, it.en) : it ? h('p', { class: 'hf-en hidden' }, '· · ·') : null,
        h(
          'div',
          { class: 'chips hf-ctl' },
          h(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: () => {
                paused = !paused;
                if (paused) stopAudio();
                paint(gap);
              },
            },
            paused ? 'Tiếp tục' : 'Tạm dừng'
          ),
          h(
            'button',
            {
              class: 'btn quiet',
              type: 'button',
              onclick: () => {
                // Làm lại bước hiện tại
                stopAudio();
                run += 1;
                paused = false;
                void loop(run);
              },
            },
            'Nghe lại'
          ),
          h(
            'button',
            {
              class: 'btn quiet',
              type: 'button',
              onclick: () => {
                stopAudio();
                run += 1;
                paused = false;
                pos = Math.min(steps.length, pos + 1);
                void loop(run);
              },
            },
            'Bỏ qua'
          ),
          h('button', { class: 'btn quiet', type: 'button', onclick: () => finish(false) }, 'Dừng')
        )
      )
    );
  }

  // Giọng tiếng Việt có thể nạp chậm trên một số trình duyệt
  const onVoices = () => !running && renderSetup(null);
  if ('speechSynthesis' in window) window.speechSynthesis.addEventListener?.('voiceschanged', onVoices);
  renderSetup(null);

  return () => {
    disposed = true;
    run += 1;
    if (running) {
      const minutes = Math.floor(activeMs / 60000);
      if (minutes > 0) gameStore.getState().gain({ xp: minutes * XP_PER_MIN, practice: true });
    }
    stopAudio();
    SpeechEngine.abort();
    void lock?.release().catch(() => undefined);
    if ('speechSynthesis' in window) window.speechSynthesis.removeEventListener?.('voiceschanged', onVoices);
    host.remove();
  };
}
