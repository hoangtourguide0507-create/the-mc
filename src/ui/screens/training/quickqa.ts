/**
 * Hỏi đáp nhanh (nhánh "Đời sống", tab Luyện tập; 2026-12-04): nhân vật hỏi một câu đời thường bằng giọng,
 * người học nghe rồi trả lời 20–40 giây. Chấm: đúng trọng tâm, có lý do hoặc ví dụ, đủ dài, ngữ pháp
 * (core/life.ts `scoreQa`). Mỗi lượt 5 câu của một chủ đề, hoặc 5 câu trộn từ mọi chủ đề.
 */
import './talk.css';
import './longturn.css';
import './life.css';
import '../../dictation.css';
import { SFX, Voice } from '../../../audio/audioSystem';
import { QA_FULL_WORDS, QA_MAX_SEC, qaAdvice, scoreQa, type QaItem, type QaScore } from '../../../core/life';
import { LIFE_TOPICS, QA_ITEMS, topicTitle } from '../../../data/life';
import { clear, h } from '../../dom';
import { burstConfetti } from '../../fx';
import { grammarNote } from '../../grammarNote';
import { loadLife, saveLifeResult } from '../../lifeProgress';
import { speakRecorder } from '../../speakRecorder';
import { closeWordSheet, fillPickable, modelSentence } from '../../wordpick';

const SLOW = 0.8;
const ASKER_NAME = (id: string) => id.charAt(0).toUpperCase() + id.slice(1);

function starsEl(n: number): HTMLElement {
  return h('span', { class: 'stars', ariaLabel: `${n} trên 3 sao` }, '★'.repeat(n), h('span', { class: 'off' }, '★'.repeat(3 - n)));
}

function shuffle<T>(a: T[]): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export function mountQuickQa(root: HTMLElement): () => void {
  const box = h('div', { class: 'lt life' });
  root.append(box);
  let disposed = false;
  let cleanupView: (() => void) | null = null;

  const go = (view: () => void) => {
    cleanupView?.();
    cleanupView = null;
    Voice.stop();
    closeWordSheet();
    clear(box);
    view();
    box.scrollIntoView({ block: 'start' });
  };

  /* ---------- Danh sách chủ đề ---------- */
  function renderList() {
    const done = loadLife().qa ?? {};
    box.append(
      h(
        'section',
        { class: 'panel tk-card' },
        h('div', { class: 'eyebrow' }, 'Hỏi đáp nhanh'),
        h('p', { class: 'tk-lead' }, 'Nghe một câu hỏi đời thường rồi trả lời ngay, 20–40 giây, như nói chuyện thật hay thi nói IELTS. Máy chấm: đúng trọng tâm, có lý do hoặc ví dụ, đủ dài, đúng ngữ pháp.'),
        h('p', { class: 'vi' }, 'Câu trả lời tốt có 3 phần: trả lời thẳng, giải thích vì sao, cho một ví dụ.'),
        h(
          'button',
          {
            class: 'btn',
            type: 'button',
            onclick: () => {
              SFX.unlock();
              SFX.play('page');
              const items = shuffle(QA_ITEMS).slice(0, 5);
              go(() => renderQ(items, 0, 'Trộn mọi chủ đề', []));
            },
          },
          '5 câu ngẫu nhiên'
        )
      )
    );
    for (const tp of LIFE_TOPICS) {
      const items = QA_ITEMS.filter((x) => x.topic === tp.id);
      const total = items.reduce((a, x) => a + (done[x.id]?.stars ?? 0), 0);
      const levels = [...new Set(items.map((x) => x.cefr))].join('–');
      box.append(
        h(
          'button',
          {
            class: 'panel tk-persona',
            onclick: () => {
              SFX.unlock();
              SFX.play('page');
              go(() => renderQ(items, 0, tp.title, []));
            },
          },
          h('div', { class: 'tk-top' }, h('span', { class: 'pill' }, tp.title), h('span', { class: 'tk-meta' }, `${levels} · ${total}/${items.length * 3}★`)),
          h('span', { class: 'tk-goal' }, items.map((x) => x.q).slice(0, 2).join(' · ') + ' …')
        )
      );
    }
  }

  const head = (label: string, k: number, n: number) =>
    h(
      'section',
      { class: 'panel tk-head' },
      h(
        'div',
        { class: 'tk-row tk-between' },
        h('div', { class: 'tk-title' }, h('strong', null, `Hỏi đáp nhanh · ${label}`), h('span', { class: 'vi' }, `Câu ${Math.min(k + 1, n)}/${n}`)),
        h('button', { class: 'link', onclick: () => go(renderList) }, 'Rời')
      )
    );

  /* ---------- Một câu hỏi ---------- */
  function renderQ(items: QaItem[], k: number, label: string, stars: number[]) {
    const it = items[k];
    let playing = 0;
    let stopRec: (() => void) | null = null;
    const wave = h('span', { class: 'wave' }, h('i'), h('i'), h('i'), h('i'), h('i'));
    async function ask(rate: number) {
      SFX.unlock();
      const mine = ++playing;
      wave.classList.add('on');
      await Voice.speak(it.q, { npcId: it.asker, rate });
      if (mine === playing && !disposed) wave.classList.remove('on');
    }
    const qBox = h('div', { class: 'life-q' });
    const showBtn = h(
      'button',
      {
        class: 'link',
        type: 'button',
        onclick: () => {
          clear(qBox);
          const p = h('p', { class: 'life-qtext' });
          fillPickable(p, it.q, { npcId: it.asker, scene: `qa:${it.id}`, vi: it.qVi });
          qBox.append(p, h('p', { class: 'vi' }, it.qVi));
          showBtn.remove();
        },
      },
      'Chưa nghe rõ? Hiện câu hỏi'
    );
    const framesBox = h('div', { class: 'life-frames' });
    const frameBtn = h(
      'button',
      {
        class: 'btn quiet',
        type: 'button',
        onclick: () => {
          clear(framesBox);
          for (const f of it.frames) framesBox.append(h('p', { class: 'lt-key' }, `“${f}”`));
          frameBtn.remove();
        },
      },
      'Bí? Xem câu mở đầu'
    );
    const recBox = h('div', { class: 'life-rec' });
    box.append(
      head(label, k, items.length),
      h(
        'div',
        { class: 'dc-dots', ariaHidden: 'true' },
        ...items.map((_, j) => h('i', { class: j < k ? `s${stars[j]}` : j === k ? 'cur' : '' }))
      ),
      h(
        'section',
        { class: 'panel tk-card' },
        h('div', { class: 'eyebrow' }, `${ASKER_NAME(it.asker)} hỏi bạn · ${topicTitle(it.topic)} · ${it.cefr}`),
        h(
          'div',
          { class: 'dc-play' },
          h('button', { class: 'btn', type: 'button', onclick: () => void ask(1) }, '▶ Nghe câu hỏi'),
          h('button', { class: 'btn quiet', type: 'button', onclick: () => void ask(SLOW) }, 'Chậm'),
          wave
        ),
        showBtn,
        qBox
      ),
      h(
        'section',
        { class: 'panel tk-card' },
        h('div', { class: 'eyebrow' }, 'Trả lời'),
        h('p', { class: 'lt-brief' }, `Trả lời thẳng, giải thích vì sao, cho một ví dụ. Từ ${QA_FULL_WORDS} từ trở lên.`),
        frameBtn,
        framesBox,
        recBox
      )
    );
    stopRec = speakRecorder(recBox, {
      maxSec: QA_MAX_SEC,
      target: '20–40 giây',
      startLabel: 'Bấm để trả lời',
      onStart: () => {
        playing++;
        Voice.stop();
      },
      onDone: (cands) => {
        const s = scoreQa(it, cands);
        const xp = saveLifeResult('qa', it.id, s.stars);
        SFX.play(s.stars >= 2 ? 'star' : 'page');
        go(() => renderAnswer(items, k, label, [...stars.slice(0, k), s.stars], s, xp));
      },
    });
    cleanupView = () => {
      playing++;
      stopRec?.();
    };
    void ask(1);
  }

  /* ---------- Kết quả một câu ---------- */
  function renderAnswer(items: QaItem[], k: number, label: string, stars: number[], s: QaScore, xp: number) {
    const it = items[k];
    const last = k === items.length - 1;
    const check = (ok: boolean, text: string) => h('li', { class: ok ? 'ok' : 'miss' }, text);
    const advice = qaAdvice(it, s);
    const qLine = h('p', { class: 'life-qtext' });
    fillPickable(qLine, it.q, { npcId: it.asker, scene: `qa:${it.id}`, vi: it.qVi });
    box.append(
      head(label, k, items.length),
      h(
        'section',
        { class: 'panel tk-card' },
        h('div', { class: 'tk-row tk-between' }, h('div', { class: 'eyebrow' }, 'Kết quả'), starsEl(s.stars)),
        qLine,
        h('p', { class: 'vi' }, it.qVi),
        h(
          'ul',
          { class: 'life-checks' },
          check(s.direct, s.direct ? 'Đúng trọng tâm câu hỏi' : 'Chưa đúng trọng tâm câu hỏi'),
          check(s.extend.length > 0, s.extend.length ? `Có mở rộng: ${s.extend.slice(0, 3).join(', ')}` : 'Chưa có lý do hay ví dụ'),
          check(s.words >= QA_FULL_WORDS, `${s.words} từ (cần ${QA_FULL_WORDS})`),
          check(s.grammar.filter((g) => (g.kind ?? 'grammar') === 'grammar').length === 0, s.grammar.some((g) => (g.kind ?? 'grammar') === 'grammar') ? 'Còn lỗi ngữ pháp (tối đa 2★)' : 'Không thấy lỗi ngữ pháp')
        ),
        xp ? h('p', { class: 'vi' }, `+${xp} XP.`) : null,
        advice.length ? h('div', { class: 'note-box focus' }, 'Lần sau:', h('ul', { class: 'lt-advice' }, ...advice.map((a) => h('li', null, a)))) : null,
        grammarNote(s.grammar.slice(0, 4)),
        s.transcript ? h('p', { class: 'lt-heard' }, 'Máy nghe được: ', h('i', null, `“${s.transcript}”`)) : null
      ),
      h(
        'section',
        { class: 'panel tk-card' },
        modelSentence(it.sample, { npcId: 'coach', scene: `qa:${it.id}`, vi: `Trả lời mẫu cho câu hỏi: ${it.qVi}` }, 'Câu trả lời mẫu', () => void Voice.speak(it.sample, { npcId: 'coach' }))
      ),
      h(
        'div',
        { class: 'tk-row' },
        h('button', { class: 'btn quiet', onclick: () => { SFX.unlock(); go(() => renderQ(items, k, label, stars.slice(0, k))); } }, 'Trả lời lại'),
        h(
          'button',
          {
            class: 'btn',
            onclick: () => {
              SFX.unlock();
              go(() => (last ? renderEnd(items, label, stars) : renderQ(items, k + 1, label, stars)));
            },
          },
          last ? 'Xem kết quả' : 'Câu tiếp ›'
        )
      )
    );
  }

  /* ---------- Tổng kết ---------- */
  function renderEnd(items: QaItem[], label: string, stars: number[]) {
    const total = stars.reduce((a, b) => a + b, 0);
    const card = h(
      'section',
      { class: 'panel tk-card' },
      h('div', { class: 'eyebrow' }, `Hỏi đáp nhanh · ${label}`),
      h('h2', { class: 'tk-h' }, `${total}/${items.length * 3} sao`),
      h(
        'ul',
        { class: 'life-sum' },
        ...items.map((x, j) => h('li', null, starsEl(stars[j] ?? 0), ' ', x.q))
      ),
      h(
        'div',
        { class: 'tk-row' },
        h('button', { class: 'btn quiet', onclick: () => go(() => renderQ(items, 0, label, [])) }, 'Làm lại 5 câu'),
        h('button', { class: 'btn', onclick: () => go(renderList) }, 'Chọn chủ đề khác')
      )
    );
    box.append(card);
    if (total === items.length * 3) burstConfetti(card, 50);
  }

  go(renderList);
  return () => {
    disposed = true;
    cleanupView?.();
    Voice.stop();
    closeWordSheet();
    box.remove();
  };
}
