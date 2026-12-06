/**
 * Màn chép chính tả dùng chung (2026-12-04): Đi tour (gõ cả câu, mức "Vừa") và "Chép có trọng tâm" (điền ô).
 * Mỗi câu: nghe (tự phát lần đầu) → gõ → Kiểm tra → câu đáp án tô màu từng từ (xanh đúng, vàng gần đúng, đỏ sai,
 * xám thiếu, gạch đỏ là từ thừa), chạm từ để mở thẻ từ (nghe chậm, lưu Sổ tay). Nghe quá 3 lần thì trừ 1 sao.
 * Lỗi được ghi vào Sổ lỗi nghe (`localStorage['mclife.dict.log']`, có đồng bộ). Luật ở core/dictation.ts.
 */
import './dictation.css';
import { SFX, Voice } from '../audio/audioSystem';
import {
  DICT_CATS,
  DICT_FREE_PLAYS,
  catLabel,
  checkDictation,
  checkGap,
  dictStars,
  dictWordCount,
  dictXp,
  emptyLog,
  gapAccuracy,
  logDict,
  logGaps,
  setStars,
  weakest,
  type DictCat,
  type DictLog,
  type DictResult,
  type FocusGap,
  type WordState,
} from '../core/dictation';
import { gameStore } from '../core/store';
import { append, clear, h } from './dom';
import { burstConfetti } from './fx';
import { closeWordSheet, fillPickable, sentenceActions, type PickCtx } from './wordpick';

export const DICT_LOG_KEY = 'mclife.dict.log';

export function loadDictLog(): DictLog {
  try {
    const j = JSON.parse(localStorage.getItem(DICT_LOG_KEY) ?? 'null') as DictLog | null;
    return j && typeof j === 'object' ? { ...emptyLog(), ...j } : emptyLog();
  } catch {
    return emptyLog();
  }
}
export function saveDictLog(log: DictLog) {
  try {
    localStorage.setItem(DICT_LOG_KEY, JSON.stringify(log));
  } catch {
    // bỏ qua
  }
}

export interface DictTask {
  text: string;
  vi?: string;
  /** Phát câu ở tốc độ `rate` (1 hoặc chậm) */
  play: (rate: number) => Promise<void>;
  /** Có thì là chế độ điền ô (Chép có trọng tâm); không có thì gõ cả câu */
  gaps?: FocusGap[];
  /** Dòng nhỏ dưới số câu: bối cảnh, người nói */
  label?: string;
  ctx: Omit<PickCtx, 'sentence'>;
}

export interface DictRunOpts {
  eyebrow: string;
  tasks: DictTask[];
  /** Gọi khi xong câu cuối (trước khi hiện thẻ tổng kết); trả về dòng phụ cho thẻ tổng kết nếu muốn */
  onFinish: (r: { stars: number[]; setStars: number; xp: number }) => string | void;
  /** Nút ở thẻ tổng kết */
  endActions: { label: string; quiet?: boolean; onclick: () => void }[];
  /** Nút thoát giữa chừng */
  onExit: () => void;
}

const SLOW = 0.75;

function starsEl(n: number): HTMLElement {
  return h('span', { class: 'stars', ariaLabel: `${n} trên 3 sao` }, '★'.repeat(n), h('span', { class: 'off' }, '★'.repeat(3 - n)));
}

const STATE_VI: Record<WordState, string> = { ok: 'đúng', near: 'gần đúng', wrong: 'sai', missing: 'thiếu' };

/** Tô màu câu đáp án theo kết quả; từ chạm được (thẻ từ) */
function paintAnswer(text: string, states: WordState[], typedAt: Map<number, string>, extras: { text: string; at: number }[], ctx: DictTask['ctx'], vi?: string): HTMLElement {
  const line = h('p', { class: 'dc-answer' });
  fillPickable(line, text, { ...ctx, vi });
  const spans = [...line.querySelectorAll<HTMLElement>('.wp-w')];
  spans.forEach((sp, i) => {
    const st = states[i] ?? 'ok';
    sp.classList.add(`dc-${st}`);
    sp.title = STATE_VI[st];
    const typed = typedAt.get(i);
    if (typed && st !== 'ok') sp.before(h('s', { class: 'dc-typed', ariaLabel: `bạn gõ ${typed}` }, typed), ' ');
  });
  for (const x of extras) {
    const el = h('s', { class: 'dc-extra', title: 'từ thừa' }, x.text);
    const at = spans[x.at];
    if (at) at.before(el, ' ');
    else line.append(' ', el);
  }
  return line;
}

export function dictationRun(host: HTMLElement, opts: DictRunOpts): () => void {
  const box = h('div', { class: 'dc' });
  host.append(box);
  let disposed = false;
  let idx = 0;
  const stars: number[] = [];
  const runMiss: Partial<Record<DictCat, number>> = {};
  let log = loadDictLog();

  function renderTask() {
    closeWordSheet();
    clear(box);
    const task = opts.tasks[idx];
    const gapMode = Boolean(task.gaps?.length);
    let plays = 0;
    let checked = false;

    const counter = h('span', { class: 'dc-plays' });
    const paintCounter = () => {
      counter.textContent =
        plays === 0 ? 'Chưa nghe' : `Đã nghe ${plays} lần${plays > DICT_FREE_PLAYS && !checked ? ' · bị trừ 1★' : plays === DICT_FREE_PLAYS && !checked ? ' · lần sau trừ 1★' : ''}`;
      counter.classList.toggle('warn', plays > DICT_FREE_PLAYS);
    };
    const wave = h('span', { class: 'wave' }, h('i'), h('i'), h('i'), h('i'), h('i'));
    let playing = 0;
    async function play(rate: number, count: boolean) {
      SFX.unlock();
      if (count && !checked) plays++;
      paintCounter();
      const mine = ++playing;
      wave.classList.add('on');
      await task.play(rate);
      if (disposed) return;
      if (mine === playing) wave.classList.remove('on');
    }

    const head = h(
      'div',
      { class: 'tr-row tr-between' },
      h('div', { class: 'eyebrow' }, opts.eyebrow),
      h('button', { class: 'link', type: 'button', onclick: () => { Voice.stop(); opts.onExit(); } }, 'Thoát')
    );
    const dots = h(
      'div',
      { class: 'dc-dots', ariaHidden: 'true' },
      ...opts.tasks.map((_, k) => h('i', { class: k < idx ? `s${stars[k]}` : k === idx ? 'cur' : '' }))
    );
    const playRow = h(
      'div',
      { class: 'dc-play' },
      h('button', { class: 'btn', type: 'button', onclick: () => void play(1, true) }, '▶ Nghe'),
      h('button', { class: 'btn quiet', type: 'button', onclick: () => void play(SLOW, true) }, 'Chậm'),
      wave
    );

    /* Ô gõ */
    const inputArea = h('div', { class: 'dc-input' });
    const inputs: HTMLInputElement[] = [];
    let area: HTMLTextAreaElement | null = null;
    const noFix = { autocomplete: 'off', autocorrect: 'off', autocapitalize: 'none', spellcheck: 'false', enterkeyhint: 'done' } as const;
    if (gapMode) {
      const words = task.text.split(/\s+/).filter(Boolean);
      const line = h('p', { class: 'dc-gapline' });
      words.forEach((w, i) => {
        if (i > 0) line.append(' ');
        const g = task.gaps!.find((x) => x.word === i);
        if (!g) {
          line.append(h('span', null, w));
          return;
        }
        const k = w.indexOf(g.answer);
        const pre = k > 0 ? w.slice(0, k) : '';
        const post = k >= 0 ? w.slice(k + g.answer.length) : '';
        const inp = h('input', { class: 'dc-gap', type: 'text', ariaLabel: `Ô trống ${inputs.length + 1}` }) as HTMLInputElement;
        for (const [a, v] of Object.entries(noFix)) inp.setAttribute(a, v);
        inp.addEventListener('keydown', (ev) => {
          if (ev.key !== 'Enter') return;
          ev.preventDefault();
          const next = inputs[inputs.indexOf(inp) + 1];
          if (next) next.focus();
          else check();
        });
        inputs.push(inp);
        line.append(pre, inp, post);
      });
      inputArea.append(h('p', { class: 'vi' }, `Nghe rồi điền ${task.gaps!.length} ô trống.`), line);
    } else {
      const n = dictWordCount(task.text);
      area = h('textarea', { class: 'dc-area', rows: 3, placeholder: 'Gõ lại câu vừa nghe…', ariaLabel: 'Câu bạn nghe được' }) as HTMLTextAreaElement;
      for (const [a, v] of Object.entries(noFix)) area.setAttribute(a, v);
      area.addEventListener('keydown', (ev) => {
        if (ev.key === 'Enter' && !ev.shiftKey) {
          ev.preventDefault();
          check();
        }
      });
      inputArea.append(
        h('div', { class: 'dc-dashes', ariaLabel: `${n} từ` }, ...Array.from({ length: n }, () => h('i')), h('span', { class: 'tr-meta' }, `${n} từ`)),
        area
      );
    }
    const checkBtn = h('button', { class: 'btn', type: 'button', onclick: () => check() }, 'Kiểm tra');
    const out = h('div', { class: 'dc-out', ariaLive: 'polite' });

    function check() {
      if (checked) return;
      const typedAll = gapMode ? inputs.map((x) => x.value.trim()).join(' ') : (area?.value ?? '').trim();
      if (!typedAll && !gapMode) {
        gameStore.getState().toast('Gõ những gì bạn nghe được rồi bấm Kiểm tra. Không chắc thì cứ đoán.', 'info', 2400);
        return;
      }
      checked = true;
      Voice.stop();
      let acc: number;
      let states: WordState[];
      const typedAt = new Map<number, string>();
      let extras: { text: string; at: number }[] = [];
      const missCats: DictCat[] = [];
      if (gapMode) {
        const gs = task.gaps!.map((g, k) => checkGap(g.answer, inputs[k].value));
        acc = gapAccuracy(gs);
        const words = task.text.split(/\s+/).filter(Boolean);
        states = words.map(() => 'ok' as WordState);
        task.gaps!.forEach((g, k) => {
          states[g.word] = gs[k];
          const v = inputs[k].value.trim();
          if (v && gs[k] !== 'ok') typedAt.set(g.word, v);
          if (gs[k] === 'wrong' || gs[k] === 'missing') missCats.push(g.cat);
          inputs[k].disabled = true;
          inputs[k].classList.add(`dc-${gs[k]}`);
        });
        log = logGaps(log, task.gaps!, gs);
      } else {
        const r: DictResult = checkDictation(task.text, typedAll);
        acc = r.accuracy;
        states = r.wordStates;
        extras = r.extras;
        for (const u of r.units) {
          if (u.typed && u.state !== 'ok') typedAt.set(u.unit.from, u.typed);
          if (u.cat && (u.state === 'wrong' || u.state === 'missing')) missCats.push(u.cat);
        }
        if (area) area.disabled = true;
        log = logDict(log, r);
      }
      saveDictLog(log);
      for (const c of missCats) runMiss[c] = (runMiss[c] ?? 0) + 1;
      const s = dictStars(acc, plays);
      stars[idx] = s;
      SFX.play(s === 3 ? 'star' : s >= 1 ? 'pop' : 'error');
      checkBtn.remove();
      paintCounter();

      // Mẹo cho loại lỗi nhiều nhất trong câu này
      const top = DICT_CATS.map((c) => ({ c, n: missCats.filter((x) => x === c.id).length })).filter((x) => x.n > 0).sort((a, b) => b.n - a.n)[0];
      const last = idx === opts.tasks.length - 1;
      append(out, [
        h(
          'div',
          { class: 'tr-row tr-between' },
          h('strong', { class: 'dc-score' }, `${Math.round(acc * 100)}% đúng`),
          starsEl(s)
        ),
        plays > DICT_FREE_PLAYS && s > 0 ? h('p', { class: 'vi' }, `Nghe ${plays} lần nên bị trừ 1 sao.`) : null,
        paintAnswer(task.text, states, typedAt, extras, task.ctx, task.vi),
        h(
          'p',
          { class: 'dc-legend' },
          h('span', { class: 'dc-ok' }, 'đúng'),
          h('span', { class: 'dc-near' }, 'gần đúng'),
          h('span', { class: 'dc-wrong' }, 'sai'),
          h('span', { class: 'dc-missing' }, 'thiếu'),
          extras.length ? h('s', { class: 'dc-extra' }, 'thừa') : null
        ),
        task.vi ? h('p', { class: 'vi' }, task.vi) : null,
        top ? h('div', { class: 'dc-tip' }, h('strong', null, `${top.c.label}: `), top.c.tip) : null,
        h('p', { class: 'vi' }, 'Chạm một từ để nghe chậm và lưu vào Sổ tay.'),
        sentenceActions(task.text, { ...task.ctx, vi: task.vi }),
        h(
          'div',
          { class: 'dc-play' },
          h('button', { class: 'btn quiet', type: 'button', onclick: () => void play(1, false) }, '▶ Nghe lại'),
          h('button', { class: 'btn quiet', type: 'button', onclick: () => void play(SLOW, false) }, 'Chậm'),
          h(
            'button',
            {
              class: 'btn',
              type: 'button',
              onclick: () => {
                Voice.stop();
                idx++;
                if (last) renderEnd();
                else renderTask();
              },
            },
            last ? 'Xem kết quả' : 'Câu tiếp ›'
          )
        ),
      ]);
      out.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }

    append(box, [
      h(
        'section',
        { class: 'panel dc-card' },
        head,
        h('div', { class: 'tr-row tr-between' }, h('strong', null, `Câu ${idx + 1}/${opts.tasks.length}`), counter),
        dots,
        task.label ? h('p', { class: 'vi' }, task.label) : null,
        playRow,
        inputArea,
        checkBtn,
        out
      ),
    ]);
    paintCounter();
    void play(1, true);
  }

  function renderEnd() {
    closeWordSheet();
    clear(box);
    const total = setStars(stars);
    const xp = dictXp(stars);
    if (xp > 0) gameStore.getState().gain({ xp, practice: true });
    const extra = opts.onFinish({ stars: stars.slice(), setStars: total, xp });
    SFX.play(total >= 2 ? 'star' : 'page');
    const runTop = DICT_CATS.filter((c) => runMiss[c.id]).sort((a, b) => (runMiss[b.id] ?? 0) - (runMiss[a.id] ?? 0));
    const weak = weakest(log).slice(0, 3);
    const card = h(
      'section',
      { class: 'panel dc-card dc-end' },
      h('div', { class: 'tr-row tr-between' }, h('div', { class: 'eyebrow' }, opts.eyebrow), starsEl(total)),
      h('p', { class: 'tr-lead' }, `Xong ${stars.length} câu · ${stars.filter((s) => s === 3).length} câu trọn 3★ · +${xp} XP`),
      extra ? h('p', { class: 'vi' }, extra) : null,
      h(
        'div',
        { class: 'dc-sum' },
        h('div', { class: 'dc-sumhead' }, 'Lượt này bạn hụt'),
        runTop.length
          ? h('ul', null, ...runTop.map((c) => h('li', null, h('strong', null, c.label), ` · ${runMiss[c.id]} chỗ`)))
          : h('p', { class: 'vi' }, 'Không sót chỗ nào. Thử bộ khác hoặc nghe nhanh hơn.')
      ),
      weak.length
        ? h(
            'div',
            { class: 'dc-sum' },
            h('div', { class: 'dc-sumhead' }, `Sổ lỗi nghe (${log.sentences} câu đã chép)`),
            h(
              'ul',
              null,
              ...weak.map((w) =>
                h('li', null, h('strong', null, catLabel(w.cat)), ` · sai ${w.miss}/${w.seen} chỗ (${Math.round(w.rate * 100)}%)`, h('div', { class: 'vi' }, DICT_CATS.find((c) => c.id === w.cat)!.tip))
              )
            )
          )
        : null,
      h('div', { class: 'dc-play' }, ...opts.endActions.map((a) => h('button', { class: `btn${a.quiet ? ' quiet' : ''}`, type: 'button', onclick: a.onclick }, a.label)))
    );
    box.append(card);
    if (total === 3) burstConfetti(card, 50);
    card.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }

  renderTask();
  return () => {
    disposed = true;
    Voice.stop();
    closeWordSheet();
    box.remove();
  };
}
