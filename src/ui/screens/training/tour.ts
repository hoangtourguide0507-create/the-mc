/**
 * Đi tour: hướng dẫn viên Linh dẫn người học (vai khách) qua từng điểm dừng ở các địa danh Việt Nam.
 * Mỗi điểm dừng: nghe thuyết minh (không chữ, lùi/lặp/chậm) → hỏi hướng dẫn viên (bấm câu gợi ý hoặc tự nói)
 * → 2–3 câu hỏi nghe hiểu (chấm như Podcast) → đọc lời thuyết minh. Bản đồ lộ trình ở đầu tour.
 * Luật ở core/tour.ts (và core/podcast.ts cho phần chấm), nội dung ở data/tours.ts.
 */
import './tour.css';
import { SFX, Voice } from '../../../audio/audioSystem';
import { gameStore } from '../../../core/store';
import {
  gapFor,
  answerPod,
  evidenceLines,
  newQuiz,
  nextQuestion,
  podMax,
  podStars,
  podXp,
  replaySpan,
  type PodQuiz,
} from '../../../core/podcast';
import {
  TOUR_GUEST,
  TOUR_GUIDES,
  guideOf,
  doneCount,
  matchAsk,
  hasGrammarError,
  nextStopIndex,
  recordAsk,
  recordDict,
  recordStopStars,
  stopDone,
  stopProgress,
  stopQuiz,
  tourMinutes,
  type Tour,
  type TourLine,
  type TourProgress,
} from '../../../core/tour';
import { TOURS, TOURS_CN } from '../../../data/tours';

/** Cấu hình một danh sách tour (Việt Nam hoặc Trung Quốc) */
export interface TourListConfig {
  tours: Tour[];
  eyebrow: string;
  lead: string;
}

const VN_CONFIG: TourListConfig = {
  tours: TOURS,
  eyebrow: 'Đi tour · Việt Nam',
  lead: 'Bạn là khách du lịch. Hướng dẫn viên Linh dẫn bạn đi từng điểm dừng và thuyết minh từng chi tiết nhỏ. Ở mỗi điểm, bạn hỏi Linh bằng cách bấm hoặc tự nói câu hỏi, rồi trả lời vài câu hỏi nghe hiểu.',
};

const CN_CONFIG: TourListConfig = {
  tours: TOURS_CN,
  eyebrow: 'Đi tour · Trung Quốc',
  lead: 'Hướng dẫn viên Owen dẫn bạn qua 20 địa danh Trung Quốc, đi từ cổng vào theo đúng lộ trình tham quan, tả những gì bạn nhìn thấy và kể chuyện có nguồn kiểm chứng. Ở mỗi điểm dừng, bạn hỏi Owen rồi trả lời vài câu hỏi nghe hiểu.',
};

/** Danh sách 20 tour Trung Quốc (thay cho Podcast "Hidden Corners" cũ) */
export const mountTourCn = (root: HTMLElement): (() => void) => mountTour(root, CN_CONFIG);
import { answerBar, type AnswerBar } from '../../answer';
import { append, clear, h } from '../../dom';
import { grammarNote } from '../../grammarNote';
import { closeWordSheet, fillPickable, modelSentence } from '../../wordpick';
import { sourceList } from '../../sourceList';
import { speedPicker } from '../../speedPicker';
import { DICT_FREE_PLAYS, DICT_SET_SIZE, dictItems, dictSet, dictSetCount, splitSentences } from '../../../core/dictation';
import { dictationRun } from '../../dictation';
import '../../dictation.css';

const PROGRESS_KEY = 'mclife.tour.progress';
const LETTERS = ['A', 'B', 'C', 'D'];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function loadProgress(): TourProgress {
  try {
    return JSON.parse(localStorage.getItem(PROGRESS_KEY) ?? '{}') as TourProgress;
  } catch {
    return {};
  }
}
function saveProgress(p: TourProgress) {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
  } catch {
    // bỏ qua
  }
}
function starsEl(n: number): HTMLElement {
  return h('span', { class: 'stars', ariaLabel: `${n} trên 3 sao` }, '★'.repeat(n), h('span', { class: 'off' }, '★'.repeat(3 - n)));
}
const minutesLabel = (t: Tour) => `~${Math.round(tourMinutes(t))} phút`;

/** Bản đồ lộ trình: các điểm dừng nối bằng đường đứt nét, đi zíc zắc trái sang phải */
function routeMap(tour: Tour, progress: TourProgress, current: number, onPick: (i: number) => void): SVGSVGElement {
  const NS = 'http://www.w3.org/2000/svg';
  const n = tour.stops.length;
  const W = 340;
  const H = 128;
  const pts = tour.stops.map((_, i) => ({ x: 28 + (i * (W - 56)) / Math.max(1, n - 1), y: i % 2 === 0 ? 44 : 96 }));
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
  svg.setAttribute('class', 'tr-map');
  svg.setAttribute('role', 'group');
  svg.setAttribute('aria-label', 'Bản đồ lộ trình');
  const d = pts.map((p, i) => {
    if (i === 0) return `M${p.x},${p.y}`;
    const prev = pts[i - 1];
    const mx = (prev.x + p.x) / 2;
    return `C${mx},${prev.y} ${mx},${p.y} ${p.x},${p.y}`;
  });
  const path = document.createElementNS(NS, 'path');
  path.setAttribute('d', d.join(' '));
  path.setAttribute('class', 'tr-path');
  svg.append(path);
  pts.forEach((p, i) => {
    const done = stopDone(stopProgress(progress, tour.id, tour.stops[i].id));
    const g = document.createElementNS(NS, 'g');
    g.setAttribute('class', `tr-node${done ? ' done' : ''}${i === current ? ' cur' : ''}`);
    g.setAttribute('tabindex', '0');
    g.setAttribute('role', 'button');
    g.setAttribute('aria-label', `Điểm dừng ${i + 1}: ${tour.stops[i].nameVi}${done ? ', đã xong' : ''}`);
    // Vùng chạm lớn (44px) quanh chấm
    const hit = document.createElementNS(NS, 'circle');
    hit.setAttribute('cx', String(p.x));
    hit.setAttribute('cy', String(p.y));
    hit.setAttribute('r', '22');
    hit.setAttribute('class', 'tr-hit');
    const ring = document.createElementNS(NS, 'circle');
    ring.setAttribute('cx', String(p.x));
    ring.setAttribute('cy', String(p.y));
    ring.setAttribute('r', '17');
    ring.setAttribute('class', 'tr-ring');
    const dot = document.createElementNS(NS, 'circle');
    dot.setAttribute('cx', String(p.x));
    dot.setAttribute('cy', String(p.y));
    dot.setAttribute('r', '13');
    dot.setAttribute('class', 'tr-dot');
    const label = document.createElementNS(NS, 'text');
    label.setAttribute('x', String(p.x));
    label.setAttribute('y', String(p.y + 5));
    label.setAttribute('text-anchor', 'middle');
    label.setAttribute('class', 'tr-num');
    label.textContent = done ? '✓' : String(i + 1);
    g.append(hit, ring, dot, label);
    g.addEventListener('click', () => onPick(i));
    g.addEventListener('keydown', (e) => {
      if ((e as KeyboardEvent).key === 'Enter' || (e as KeyboardEvent).key === ' ') onPick(i);
    });
    svg.append(g);
  });
  // Lá cờ ở điểm cuối
  const last = pts[n - 1];
  const flag = document.createElementNS(NS, 'text');
  flag.setAttribute('x', String(last.x + 4));
  flag.setAttribute('y', String(last.y - 22));
  flag.setAttribute('class', 'tr-flag');
  flag.textContent = '⚑';
  svg.append(flag);
  return svg;
}

export function mountTour(root: HTMLElement, cfg: TourListConfig = VN_CONFIG): () => void {
  const box = h('div', { class: 'tour' });
  root.append(box);
  let disposed = false;
  let first = true;
  let cleanupView: (() => void) | null = null;
  let progress = loadProgress();

  const go = (view: () => void) => {
    cleanupView?.();
    cleanupView = null;
    Voice.stop();
    closeWordSheet();
    clear(box);
    view();
    if (!first) box.scrollIntoView({ block: 'start' });
    first = false;
  };

  const setProgress = (p: TourProgress) => {
    progress = p;
    saveProgress(p);
  };

  /* ---------- Danh sách tour ---------- */
  function renderList() {
    box.append(
      h(
        'section',
        { class: 'panel tr-card' },
        h('div', { class: 'eyebrow' }, cfg.eyebrow),
        h('p', { class: 'tr-lead' }, cfg.lead)
      )
    );
    cfg.tours.forEach((t, i) => {
      const done = doneCount(t, progress);
      box.append(
        h(
          'button',
          {
            class: 'panel tr-item',
            onclick: () => {
              SFX.unlock();
              SFX.play('page');
              go(() => renderTour(t, nextStopIndex(t, progress)));
            },
          },
          h('span', { class: 'tr-top' }, h('span', { class: 'pill' }, `Tour ${i + 1}`), h('span', { class: 'tr-meta' }, `${t.level} · ${t.stops.length} điểm dừng · ${minutesLabel(t)}`)),
          h('span', { class: 'tr-name' }, t.placeVi),
          h('span', { class: 'vi' }, `${t.place} · ${t.region}`),
          h('span', { class: 'tr-hook' }, t.hookVi),
          h(
            'span',
            { class: 'tr-progress' },
            h('span', { class: 'tr-bar' }, h('span', { class: 'tr-fill', style: { width: `${Math.round((done / t.stops.length) * 100)}%` } })),
            h('span', { class: 'tr-meta' }, done === t.stops.length ? 'Đã đi hết' : `${done}/${t.stops.length} điểm`)
          )
        )
      );
    });
  }

  /* ---------- Một tour, đang ở điểm dừng `si` ---------- */
  function renderTour(tour: Tour, si: number) {
    const stop = tour.stops[si];
    const GUIDE = guideOf(tour);
    const GNAME = TOUR_GUIDES[GUIDE].name;
    const quizSrc = stopQuiz(stop);
    const speed = speedPicker();
    let pos = 0;
    let playing = false;
    let token = 0;
    let heardAll = false;
    let peeked = false;
    let quiz: PodQuiz = newQuiz(quizSrc);
    let bar: AnswerBar | null = null;

    /** Phát một danh sách câu, mỗi câu kèm vai; chỉ cập nhật trình phát khi phát lời thuyết minh */
    async function playList(list: { en: string; who: string; idx?: number }[], main = false) {
      SFX.unlock();
      const mine = ++token;
      Voice.stop();
      playing = main;
      for (const item of list) {
        if (mine !== token || disposed) return;
        if (main && item.idx != null) {
          pos = item.idx;
          paintPlayer();
          markLine(item.idx);
        }
        await Voice.speak(item.en, { npcId: item.who, rate: speed.rate() });
        if (mine !== token || disposed) return;
        await sleep(gapFor(item.who === TOUR_GUEST ? 380 : 160, speed.speed()));
      }
      if (mine !== token || disposed) return;
      playing = false;
      markLine(-1);
      paintPlayer();
    }

    const mainItems = (from: number) => stop.lines.slice(from).map((l, k) => ({ en: l.en, who: GUIDE, idx: from + k }));
    async function playMain(from: number) {
      await playList(mainItems(from), true);
      if (!playing && pos >= stop.lines.length - 1 && !disposed) {
        pos = stop.lines.length;
        if (!heardAll) {
          heardAll = true;
          SFX.play('page');
          if (quizBox.dataset.state === 'idle') openQuizPrompt();
        }
        paintPlayer();
      }
    }
    const playSpan = (idxs: number[]) => playList(idxs.map((i) => ({ en: stop.lines[i].en, who: GUIDE, idx: i })), true);
    function pause() {
      token++;
      playing = false;
      Voice.stop();
      markLine(-1);
      paintPlayer();
    }

    /* Đầu trang: tên tour, bản đồ */
    const head = h(
      'div',
      { class: 'panel tr-head' },
      h('div', { class: 'tr-row tr-between' }, h('button', { class: 'link', onclick: () => go(renderList) }, '‹ Danh sách tour'), h('span', { class: 'tr-meta' }, `${tour.level} · ${minutesLabel(tour)}`)),
      h('h2', { class: 'tr-h' }, tour.placeVi),
      h('div', { class: 'vi' }, `${tour.place} · ${tour.region}`),
      routeMap(tour, progress, si, (i) => {
        if (i !== si) go(() => renderTour(tour, i));
      }),
      h('div', { class: 'tr-stopname' }, h('span', { class: 'pill' }, `Điểm dừng ${si + 1}/${tour.stops.length}`), h('strong', null, stop.nameVi), h('span', { class: 'vi' }, stop.name))
    );

    /* Trình phát lời thuyết minh */
    const count = h('span', { class: 'tr-meta' });
    const fill = h('div', { class: 'tr-pfill' });
    const wave = h('span', { class: 'wave' }, h('i'), h('i'), h('i'), h('i'), h('i'));
    const playBtn = h('button', { class: 'btn', onclick: () => (playing ? pause() : void playMain(pos >= stop.lines.length ? 0 : pos)) });
    const statusEl = h('p', { class: 'tr-status' });
    function paintPlayer() {
      wave.classList.toggle('on', playing);
      count.textContent = `Câu ${Math.min(pos + 1, stop.lines.length)}/${stop.lines.length}`;
      fill.style.width = `${Math.round((Math.min(pos, stop.lines.length) / stop.lines.length) * 100)}%`;
      playBtn.textContent = playing ? '⏸ Tạm dừng' : pos === 0 ? `▶ Nghe ${GNAME} thuyết minh` : pos >= stop.lines.length ? '▶ Nghe lại từ đầu' : '▶ Nghe tiếp';
      statusEl.textContent = heardAll
        ? `Đã nghe hết điểm này. Hỏi ${GNAME} điều bạn tò mò, rồi trả lời câu hỏi.`
        : 'Nghe không có chữ, như đang đứng cạnh hướng dẫn viên. Chưa rõ thì lùi lại hoặc chọn tốc độ "Chậm", "Rất chậm".';
    }
    const player = h(
      'section',
      { class: 'panel tr-player' },
      h('div', { class: 'tr-row tr-between' }, h('div', { class: 'tr-guide' }, h('strong', null, GNAME), h('span', { class: 'vi' }, 'hướng dẫn viên'), wave), count),
      h('div', { class: 'tr-pbar' }, fill),
      playBtn,
      h(
        'div',
        { class: 'tr-row' },
        h('button', { class: 'btn quiet tr-mini', onclick: () => void playMain(Math.max(0, (playing ? pos : Math.min(pos, stop.lines.length)) - 1)) }, '⟲ Lùi lại'),
        h('button', { class: 'btn quiet tr-mini', onclick: () => void playSpan([Math.max(0, Math.min(pos, stop.lines.length - 1))]) }, 'Lặp câu')
      ),
      speed.el,
      statusEl
    );

    /* Hỏi hướng dẫn viên */
    const askOut = h('div', { class: 'tr-askout', ariaLive: 'polite' });
    function showAnswer(ai: number, opts: { heard?: string; spoken?: boolean; question?: boolean; grammar?: ReturnType<typeof matchAsk> }) {
      const ask = stop.asks[ai];
      const r = recordAsk(progress, tour.id, stop.id, ai, !!opts.spoken);
      setProgress(r.progress);
      if (r.xp > 0) gameStore.getState().gain({ xp: r.xp, practice: true });
      clear(askOut);
      if (opts.heard) {
        askOut.append(h('div', { class: 'tr-heard' }, h('span', { class: 'vi' }, 'Bạn hỏi:'), ` “${opts.heard}”`));
        if (opts.question === false) askOut.append(h('p', { class: 'tr-warn' }, `${GNAME} hiểu ý bạn, nhưng lần sau hãy nói thành câu hỏi, ví dụ câu mẫu bên dưới.`));
        const gn = opts.grammar ? grammarNote(opts.grammar.grammar) : null;
        if (gn) askOut.append(gn);
        if (opts.grammar && (hasGrammarError(opts.grammar) || opts.question === false)) {
          askOut.append(modelSentence(ask.q, { vi: ask.qVi, npcId: TOUR_GUEST, scene: `tour:${tour.id}` }, 'Câu hỏi mẫu', () => void Voice.speak(ask.q, { npcId: TOUR_GUEST })));
        }
        if (r.xp > 0) askOut.append(h('div', { class: 'tr-ok' }, `+${r.xp} XP · tự hỏi được bằng giọng`));
      }
      const ans = h('div', { class: 'tr-answer' }, h('span', { class: 'tr-host' }, `${GNAME} trả lời`));
      for (const l of ask.a) {
        const p = h('p', { class: 'tr-text' });
        fillPickable(p, l.en, { vi: l.vi, npcId: GUIDE, scene: `tour:${tour.id}` });
        const vi = h('p', { class: 'vi', style: { display: 'none' } }, l.vi);
        ans.append(p, vi);
      }
      ans.append(
        h(
          'div',
          { class: 'tr-row' },
          h('button', { class: 'btn quiet tr-mini', onclick: () => void playList(ask.a.map((l) => ({ en: l.en, who: GUIDE }))) }, '▶ Nghe lại'),
          h('button', { class: 'btn quiet tr-mini', onclick: () => ans.querySelectorAll<HTMLElement>('p.vi').forEach((e) => (e.style.display = e.style.display ? '' : 'none')) }, 'Dịch')
        )
      );
      askOut.append(ans);
      paintChips();
      const seq = [...(opts.heard ? [] : [{ en: ask.q, who: TOUR_GUEST }]), ...ask.a.map((l) => ({ en: l.en, who: GUIDE }))];
      void playList(seq);
    }

    const chips = h('div', { class: 'tr-chips' });
    function paintChips() {
      clear(chips);
      const asked = stopProgress(progress, tour.id, stop.id).asked;
      stop.asks.forEach((a, i) =>
        chips.append(
          h(
            'button',
            { class: `tr-chip${asked.includes(i) ? ' asked' : ''}`, onclick: () => showAnswer(i, {}) },
            h('span', null, a.q),
            h('span', { class: 'vi' }, a.qVi)
          )
        )
      );
    }
    paintChips();

    bar = answerBar({
      label: `🎤 Tự hỏi ${GNAME} bằng giọng`,
      // Bấm mic thì dừng hẳn lời thuyết minh, để Owen/Linh không nói tiếp khi đang nghe
      onBegin: () => {
        if (!playing) token++;
        else pause();
      },
      onAnswer: (cands) => {
        const m = matchAsk(stop.asks, cands);
        if (!m) {
          clear(askOut);
          askOut.append(
            h('div', { class: 'tr-heard' }, h('span', { class: 'vi' }, 'Máy nghe được:'), ` “${cands[0] ?? ''}”`),
            h('p', { class: 'tr-warn' }, `${GNAME} chưa hiểu bạn muốn hỏi gì. Hãy hỏi về một chi tiết ở điểm dừng này, hoặc nói một trong các câu gợi ý.`)
          );
          SFX.play('pop');
          return;
        }
        SFX.play('correct');
        showAnswer(m.index, { heard: m.transcript, spoken: true, question: m.question, grammar: m });
      },
    });
    const speakHint = h('p', { class: 'vi' }, 'Nói một câu hỏi bằng tiếng Anh (ví dụ như các câu gợi ý). Lần đầu tự hỏi được mỗi câu: +5 XP.');
    const askBox = h(
      'section',
      { class: 'panel tr-ask' },
      h('div', { class: 'eyebrow' }, 'Hỏi hướng dẫn viên'),
      h('p', { class: 'vi' }, 'Bấm một câu khách hay hỏi để nghe câu hỏi và câu trả lời, hoặc tự nói câu hỏi của bạn.'),
      chips,
      bar.el,
      speakHint,
      askOut
    );

    /* Lời thuyết minh (mở sau khi làm câu hỏi, hoặc mở sớm thì tối đa 2 sao) */
    const lineEls: HTMLElement[] = [];
    const transcript = h('section', { class: 'panel tr-transcript', style: { display: 'none' } });
    const markLine = (i: number) => lineEls.forEach((el, k) => el.classList.toggle('now', k === i));
    const evidenceOf = new Map<number, number[]>();
    stop.quiz.forEach((q, qi) => evidenceLines(quizSrc, q).forEach((li) => evidenceOf.set(li, [...(evidenceOf.get(li) ?? []), qi + 1])));
    function buildTranscript() {
      clear(transcript);
      lineEls.length = 0;
      transcript.append(h('div', { class: 'eyebrow' }, 'Lời thuyết minh'), h('p', { class: 'vi' }, 'Chạm một từ để xem nghĩa và ghi vào Sổ tay. Dòng có nhãn là chỗ chứa đáp án.'));
      stop.lines.forEach((l: TourLine, i) => {
        const text = h('p', { class: 'tr-text' });
        fillPickable(text, l.en, { vi: l.vi, npcId: GUIDE, scene: `tour:${tour.id}` });
        const vi = h('p', { class: 'vi', style: { display: 'none' } }, l.vi);
        const tags = evidenceOf.get(i);
        const el = h(
          'div',
          { class: 'tr-line' },
          h(
            'div',
            { class: 'tr-row tr-between' },
            tags ? h('span', { class: 'pill tr-tag' }, `Câu hỏi ${tags.join(', ')}`) : h('span'),
            h(
              'span',
              { class: 'tr-row' },
              h('button', { class: 'btn quiet tr-mini', ariaLabel: 'Nghe câu này', onclick: () => void playSpan([i]) }, '▶'),
              h('button', { class: 'btn quiet tr-mini', onclick: () => (vi.style.display = vi.style.display ? '' : 'none') }, 'Dịch')
            )
          ),
          text,
          vi
        );
        lineEls.push(el);
        transcript.append(el);
      });
      transcript.append(sourceList(tour.sources));
    }
    const peekBtn = h(
      'button',
      {
        class: 'link',
        onclick: () => {
          if (transcript.style.display !== 'none') {
            transcript.style.display = 'none';
            peekBtn.textContent = quiz.done ? 'Xem lời thuyết minh' : 'Hiện lời thuyết minh (tối đa 2★)';
            return;
          }
          if (!quiz.done) peeked = true;
          if (!lineEls.length) buildTranscript();
          transcript.style.display = '';
          peekBtn.textContent = 'Ẩn lời thuyết minh';
        },
      },
      'Hiện lời thuyết minh (tối đa 2★)'
    );

    /* Câu hỏi nghe hiểu */
    const quizBox = h('section', { class: 'panel tr-quiz', dataset: { state: 'idle' } });
    function openQuizPrompt() {
      clear(quizBox);
      quizBox.dataset.state = 'idle';
      const prev = stopProgress(progress, tour.id, stop.id).stars;
      append(quizBox, [
        h('div', { class: 'tr-row tr-between' }, h('div', { class: 'eyebrow' }, `Câu hỏi nghe hiểu (${stop.quiz.length})`), prev != null ? starsEl(prev) : null),
        h('p', { class: 'tr-lead' }, heardAll ? 'Bạn đã nghe hết điểm dừng này. Trả lời câu hỏi để đánh dấu điểm đã đi.' : 'Nên nghe hết điểm dừng trước. Sai câu nào sẽ được nghe lại đúng đoạn đó.'),
        h('button', { class: heardAll ? 'btn' : 'btn quiet', onclick: () => { pause(); renderQuestion(); } }, 'Trả lời câu hỏi'),
      ]);
    }
    function renderQuestion() {
      clear(quizBox);
      quizBox.dataset.state = 'quiz';
      if (quiz.done) return renderStopResult();
      const q = stop.quiz[quiz.qi];
      const qText = h('p', { class: 'tr-q' });
      fillPickable(qText, q.q, { vi: q.qVi, npcId: 'coach', scene: `tour:${tour.id}` });
      const qVi = h('p', { class: 'vi', style: { display: 'none' } }, q.qVi);
      const feedback = h('div', { class: 'tr-feedback', ariaLive: 'polite' });
      const optBtns = q.options.map((o, k) => h('button', { class: 'tr-opt', onclick: () => choose(k) }, h('span', { class: 'tr-letter' }, LETTERS[k]), h('span', null, o)));
      const nextBtn = h(
        'button',
        { class: 'btn', style: { display: 'none' }, onclick: () => { quiz = nextQuestion(quizSrc, quiz); renderQuestion(); } },
        quiz.qi + 1 >= stop.quiz.length ? 'Xem kết quả' : 'Câu tiếp'
      );
      function choose(k: number) {
        const res = answerPod(quizSrc, quiz, k);
        if (res.state === quiz) return;
        quiz = res.state;
        clear(feedback);
        optBtns[k].classList.add(res.correct ? 'ok' : 'bad');
        optBtns[k].disabled = true;
        if (res.correct) {
          SFX.play('correct');
          feedback.append(h('div', { class: 'tr-ok' }, `✓ Đúng · +${res.gained} điểm${res.gained === 1 ? ' (sau khi nghe lại)' : ''}`), h('p', { class: 'tr-why' }, q.whyVi));
        } else if (res.retry) {
          SFX.play('pop');
          const span = replaySpan(quizSrc, q);
          feedback.append(h('div', { class: 'tr-warn' }, 'Chưa đúng. Nghe lại đoạn có đáp án rồi chọn lại.'), h('button', { class: 'btn quiet', onclick: () => void playSpan(span) }, '▶ Nghe lại đoạn này'));
          void playSpan(span);
        } else if (res.reveal) {
          SFX.play('error');
          optBtns[q.answer].classList.add('ok');
          const ev = evidenceLines(quizSrc, q);
          const said = h('div', { class: 'tr-said' });
          for (const li of ev) {
            const p = h('p', { class: 'tr-text' });
            fillPickable(p, stop.lines[li].en, { vi: stop.lines[li].vi, npcId: GUIDE, scene: `tour:${tour.id}` });
            said.append(p);
          }
          feedback.append(h('div', { class: 'tr-warn' }, `Đáp án đúng là ${LETTERS[q.answer]}.`), h('p', { class: 'tr-why' }, q.whyVi), said, h('button', { class: 'btn quiet', onclick: () => void playSpan(ev) }, '▶ Nghe câu có đáp án'));
        }
        if (res.settled) {
          optBtns.forEach((b) => (b.disabled = true));
          nextBtn.style.display = '';
        }
      }
      quizBox.append(
        h('div', { class: 'tr-row tr-between' }, h('div', { class: 'eyebrow' }, `Câu ${quiz.qi + 1}/${stop.quiz.length}`), h('span', { class: 'tr-meta' }, `${quiz.points} điểm`)),
        qText,
        h('button', { class: 'link', onclick: () => (qVi.style.display = qVi.style.display ? '' : 'none') }, 'Dịch câu hỏi'),
        qVi,
        h('div', { class: 'tr-opts' }, ...optBtns),
        feedback,
        nextBtn
      );
    }
    function renderStopResult() {
      const max = podMax(quizSrc);
      const stars = podStars(quiz.points, max, peeked);
      const xp = podXp(quiz.points, max, peeked);
      setProgress(recordStopStars(progress, tour.id, stop.id, stars));
      if (xp > 0) gameStore.getState().gain({ xp, practice: true });
      SFX.play(stars >= 2 ? 'star' : 'page');
      const next = tour.stops[si + 1];
      const allDone = doneCount(tour, progress) === tour.stops.length;
      clear(quizBox);
      quizBox.dataset.state = 'done';
      append(quizBox, [
        h('div', { class: 'tr-row tr-between' }, h('div', { class: 'eyebrow' }, `Xong điểm ${si + 1}`), starsEl(stars)),
        h('p', { class: 'tr-lead' }, `${quiz.points}/${max} điểm · +${xp} XP${peeked ? ' · đã mở lời thuyết minh nên tối đa 2 sao' : ''}`),
        h(
          'div',
          { class: 'tr-row' },
          h('button', { class: 'btn quiet', onclick: () => retry() }, 'Làm lại'),
          next ? h('button', { class: 'btn', onclick: () => go(() => renderTour(tour, si + 1)) }, `Đi tiếp: ${next.nameVi} ›`) : null
        ),
      ]);
      if (!next || allDone) quizBox.append(endCard(tour));
      if (!lineEls.length) buildTranscript();
      transcript.style.display = '';
      peekBtn.textContent = 'Ẩn lời thuyết minh';
      refreshMap();
    }
    function retry() {
      quiz = newQuiz(quizSrc);
      peeked = false;
      transcript.style.display = 'none';
      peekBtn.textContent = 'Hiện lời thuyết minh (tối đa 2★)';
      renderQuestion();
    }
    /* Chép chính tả (mức Vừa): nghe từng câu thuyết minh rồi gõ lại cả câu */
    const dictBox = h('section', { class: 'panel tr-dict' });
    const dItems = dictItems(stop.lines);
    let stopDict: (() => void) | null = null;
    function renderDictIntro() {
      stopDict?.();
      stopDict = null;
      clear(dictBox);
      dictBox.classList.remove('running');
      const sp = stopProgress(progress, tour.id, stop.id);
      const count = dictSetCount(dItems);
      const setNo = (sp.dictSets ?? 0) % count;
      append(dictBox, [
        h('div', { class: 'tr-row tr-between' }, h('div', { class: 'eyebrow' }, 'Chép chính tả · mức Vừa'), sp.dict != null ? starsEl(sp.dict) : null),
        h(
          'p',
          { class: 'tr-lead' },
          `Nghe từng câu ${GNAME} thuyết minh ở điểm này rồi gõ lại cả câu. Có gạch đếm số từ. Nghe tối đa ${DICT_FREE_PLAYS} lần không bị trừ sao.`
        ),
        h('p', { class: 'vi' }, `Nên làm sau phần câu hỏi nghe hiểu: nghe lấy ý trước, chép chi tiết sau. Điểm này có ${dItems.length} câu, chia ${count} bộ.`),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: () => {
              SFX.unlock();
              SFX.play('page');
              startDict(setNo);
            },
          },
          `Chép bộ ${setNo + 1}/${count} (${Math.min(DICT_SET_SIZE, dItems.length)} câu)`
        ),
      ]);
    }
    function startDict(setNo: number) {
      pause();
      closeWordSheet();
      stopDict?.();
      clear(dictBox);
      dictBox.classList.add('running');
      const items = dictSet(dItems, setNo);
      stopDict = dictationRun(dictBox, {
        eyebrow: `Chép chính tả · ${stop.nameVi}`,
        tasks: items.map((it) => {
          const line = stop.lines[it.line];
          const parts = it.parts > 1 ? splitSentences(line.en) : null;
          return {
            text: it.text,
            vi: it.parts > 1 ? undefined : line.vi,
            ctx: { npcId: GUIDE, scene: `tour:${tour.id}` },
            play: (rate: number) => Voice.speak(line.en, { npcId: GUIDE, rate, part: parts ? { index: it.part, of: parts } : undefined }),
          };
        }),
        onFinish: ({ setStars }) => {
          setProgress(recordDict(progress, tour.id, stop.id, setStars));
          return dictSetCount(dItems) > 1 ? 'Lần sau sẽ sang bộ câu kế tiếp của điểm này.' : undefined;
        },
        endActions: [
          { label: 'Bộ câu khác', quiet: true, onclick: () => startDict((stopProgress(progress, tour.id, stop.id).dictSets ?? 0) % dictSetCount(dItems)) },
          { label: 'Xong', onclick: () => { renderDictIntro(); dictBox.scrollIntoView({ block: 'nearest' }); } },
        ],
        onExit: () => renderDictIntro(),
      });
      dictBox.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }

    function refreshMap() {
      const old = head.querySelector('svg.tr-map');
      if (old) old.replaceWith(routeMap(tour, progress, si, (i) => { if (i !== si) go(() => renderTour(tour, i)); }));
    }

    append(box, [
      head,
      player,
      askBox,
      h('div', { class: 'tr-row tr-between tr-links' }, h('span'), peekBtn),
      quizBox,
      dItems.length ? dictBox : null,
      transcript,
    ]);
    paintPlayer();
    openQuizPrompt();
    renderDictIntro();

    cleanupView = () => {
      stopDict?.();
      token++;
      Voice.stop();
      bar?.dispose();
    };
  }

  /** Thẻ tổng kết: những câu dẫn tour đáng học của tour này */
  function endCard(tour: Tour): HTMLElement {
    const GUIDE = guideOf(tour);
    const GNAME = TOUR_GUIDES[GUIDE].name;
    const card = h(
      'div',
      { class: 'tr-end' },
      h('div', { class: 'eyebrow' }, 'Ngôn ngữ dẫn tour mang về'),
      h('p', { class: 'vi' }, `Những câu ${GNAME} dùng để dẫn khách. Bấm "Lưu câu" để ôn trong Sổ tay, dùng được khi bạn dẫn khách hoặc làm MC.`)
    );
    for (const p of tour.phrases) {
      card.append(modelSentence(p.en, { vi: p.vi, npcId: GUIDE, scene: `tour:${tour.id}` }, p.vi, () => void Voice.speak(p.en, { npcId: GUIDE })));
    }
    return card;
  }

  go(renderList);

  return () => {
    disposed = true;
    cleanupView?.();
    Voice.stop();
    box.remove();
  };
}

