/**
 * Nghe rồi kể lại (nhánh "Đời sống", tab Luyện tập; 2026-12-04): nghe một đoạn khoảng 1 phút bằng giọng nhân vật,
 * rồi tự kể lại bằng lời của mình. Chấm theo 5 ý chính, số từ, ngữ pháp (core/life.ts `scoreRetell`).
 * Nghe quá 2 lần thì tối đa 2 sao; xem lời thì tối đa 1 sao. Luồng: danh sách → nghe → kể lại → kết quả.
 */
import './talk.css';
import './longturn.css';
import './life.css';
import '../../dictation.css';
import { SFX, Voice } from '../../../audio/audioSystem';
import { RETELL_FREE_PLAYS, RETELL_FULL_WORDS, RETELL_MAX_SEC, retellAdvice, retellModel, scoreRetell, type RetellScore, type RetellTask } from '../../../core/life';
import { LIFE_TOPICS, RETELLS, topicTitle } from '../../../data/life';
import { clear, h } from '../../dom';
import { grammarNote } from '../../grammarNote';
import { loadLife, saveLifeResult } from '../../lifeProgress';
import { speakRecorder } from '../../speakRecorder';
import { closeWordSheet, fillPickable } from '../../wordpick';

const SLOW = 0.8;
const TOPIC_KEY = 'mclife.life.topic.retell';

function starsEl(n: number): HTMLElement {
  return h('span', { class: 'stars', ariaLabel: `${n} trên 3 sao` }, '★'.repeat(n), h('span', { class: 'off' }, '★'.repeat(3 - n)));
}

/** Hàng chip chọn chủ đề (dùng chung với Hỏi đáp nhanh) */
export function topicChips(current: string, onPick: (id: string) => void, counts?: Record<string, string>): HTMLElement {
  const row = h('div', { class: 'life-chips', role: 'radiogroup', ariaLabel: 'Chủ đề' });
  for (const t of [{ id: 'all', title: 'Tất cả' }, ...LIFE_TOPICS]) {
    row.append(
      h(
        'button',
        {
          class: `life-chip${t.id === current ? ' on' : ''}`,
          type: 'button',
          role: 'radio',
          ariaChecked: String(t.id === current),
          onclick: () => {
            SFX.play('tap');
            onPick(t.id);
          },
        },
        t.title,
        counts?.[t.id] ? h('small', null, counts[t.id]) : null
      )
    );
  }
  return row;
}

export function loadTopic(key: string): string {
  try {
    const v = localStorage.getItem(key);
    return v && (v === 'all' || LIFE_TOPICS.some((t) => t.id === v)) ? v : 'all';
  } catch {
    return 'all';
  }
}
export function saveTopic(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    // bỏ qua
  }
}

export function mountRetell(root: HTMLElement): () => void {
  const box = h('div', { class: 'lt life' });
  root.append(box);
  let disposed = false;
  let cleanupView: (() => void) | null = null;
  let topic = loadTopic(TOPIC_KEY);

  const go = (view: () => void) => {
    cleanupView?.();
    cleanupView = null;
    Voice.stop();
    closeWordSheet();
    clear(box);
    view();
    box.scrollIntoView({ block: 'start' });
  };

  /* ---------- Danh sách ---------- */
  function renderList() {
    const done = loadLife().retell ?? {};
    box.append(
      h(
        'section',
        { class: 'panel tk-card' },
        h('div', { class: 'eyebrow' }, 'Nghe rồi kể lại'),
        h('p', { class: 'tk-lead' }, 'Nghe một đoạn khoảng một phút: tin nhắn thoại, chuyện bạn bè kể, thông báo. Rồi tự kể lại bằng lời của bạn. Máy chấm theo 5 ý chính, độ dài và ngữ pháp.'),
        h('p', { class: 'vi' }, `Nghe tối đa ${RETELL_FREE_PLAYS} lần để giữ 3 sao. Không có chữ, chỉ có tai của bạn.`)
      ),
      topicChips(topic, (id) => {
        topic = id;
        saveTopic(TOPIC_KEY, id);
        go(renderList);
      })
    );
    for (const t of RETELLS.filter((x) => topic === 'all' || x.topic === topic)) {
      const d = done[t.id];
      box.append(
        h(
          'button',
          {
            class: 'panel tk-persona',
            onclick: () => {
              SFX.unlock();
              SFX.play('page');
              go(() => renderTask(t));
            },
          },
          h('div', { class: 'tk-top' }, h('span', { class: 'pill' }, topicTitle(t.topic)), h('span', { class: 'tk-meta' }, `${t.cefr} · ${t.speakerName} · `, starsEl(d?.stars ?? 0))),
          h('span', { class: 'tk-name' }, t.title),
          h('span', { class: 'tk-goal' }, t.brief)
        )
      );
    }
  }

  const head = (t: RetellTask) =>
    h(
      'section',
      { class: 'panel tk-head' },
      h(
        'div',
        { class: 'tk-row tk-between' },
        h('div', { class: 'tk-title' }, h('strong', null, t.title), h('span', { class: 'vi' }, `${topicTitle(t.topic)} · ${t.cefr} · ${t.speakerName}`)),
        h('button', { class: 'link', onclick: () => go(renderList) }, 'Rời')
      )
    );

  /* ---------- Nghe và kể ---------- */
  function renderTask(t: RetellTask) {
    let plays = 0;
    let peeked = false;
    let playing = 0;
    let rate = 1;
    let stopRec: (() => void) | null = null;

    const status = h('p', { class: 'life-status' });
    const counter = h('span', { class: 'dc-plays' });
    const paintCounter = () => {
      counter.textContent = plays === 0 ? 'Chưa nghe' : `Đã nghe ${plays} lần${plays > RETELL_FREE_PLAYS ? ' · tối đa 2★' : plays === RETELL_FREE_PLAYS ? ' · lần sau tối đa 2★' : ''}`;
      counter.classList.toggle('warn', plays > RETELL_FREE_PLAYS);
    };
    const wave = h('span', { class: 'wave' }, h('i'), h('i'), h('i'), h('i'), h('i'));
    const playBtn = h('button', { class: 'btn', type: 'button' }, '▶ Nghe');
    const slowBtn = h('button', { class: 'btn quiet', type: 'button' }, 'Chậm');

    const stopPlay = () => {
      playing++;
      Voice.stop();
      wave.classList.remove('on');
      playBtn.textContent = '▶ Nghe';
      status.textContent = '';
    };
    async function play(r: number) {
      SFX.unlock();
      stopRec?.();
      stopRec = null;
      paintSpeak();
      const mine = ++playing;
      rate = r;
      plays++;
      paintCounter();
      wave.classList.add('on');
      playBtn.textContent = '■ Dừng';
      for (let k = 0; k < t.lines.length; k++) {
        if (mine !== playing || disposed) return;
        status.textContent = `Đang nghe ${k + 1}/${t.lines.length}`;
        await Voice.speak(t.lines[k].en, { npcId: t.speaker, rate });
        if (mine !== playing || disposed) return;
        await new Promise((res) => window.setTimeout(res, 250));
      }
      if (mine !== playing) return;
      wave.classList.remove('on');
      playBtn.textContent = '▶ Nghe lại';
      status.textContent = 'Hết đoạn. Sẵn sàng thì bấm nói và kể lại.';
    }
    playBtn.onclick = () => (wave.classList.contains('on') ? stopPlay() : void play(1));
    slowBtn.onclick = () => void play(SLOW);

    /* Lời đoạn nghe (xem thì tối đa 1 sao) */
    const scriptBox = h('div', { class: 'life-script' });
    const peekBtn = h(
      'button',
      {
        class: 'link',
        type: 'button',
        onclick: () => {
          if (!peeked) {
            peeked = true;
            for (const x of t.lines) {
              const p = h('p', { class: 'life-line' });
              fillPickable(p, x.en, { npcId: t.speaker, scene: `retell:${t.id}`, vi: x.vi });
              scriptBox.append(p, h('p', { class: 'vi' }, x.vi));
            }
            peekBtn.textContent = 'Đang xem lời (tối đa 1★)';
          }
        },
      },
      'Xem lời (tối đa 1★)'
    );

    /* Kể lại */
    let showIdeas = false;
    const ideasBox = h('ol', { class: 'lt-ideas' });
    const ideaBtn = h(
      'button',
      {
        class: 'btn quiet',
        type: 'button',
        onclick: () => {
          showIdeas = !showIdeas;
          ideaBtn.textContent = showIdeas ? 'Ẩn gợi ý ý chính' : 'Bí? Xem gợi ý 5 ý chính';
          clear(ideasBox);
          if (showIdeas) for (const i of t.ideas) ideasBox.append(h('li', { class: 'lt-idea' }, h('div', null, h('b', null, i.label))));
        },
      },
      'Bí? Xem gợi ý 5 ý chính'
    );
    const recBox = h('div', { class: 'life-rec' });
    function paintSpeak() {
      clear(recBox);
      stopRec = speakRecorder(recBox, {
        maxSec: RETELL_MAX_SEC,
        target: '30–90 giây',
        startLabel: 'Bấm để kể lại',
        onStart: () => stopPlay(),
        onDone: (cands, sec) => finish(t, cands, sec, plays, peeked),
      });
    }

    box.append(
      head(t),
      h(
        'section',
        { class: 'panel tk-card' },
        h('div', { class: 'eyebrow' }, '1 · Nghe'),
        h('p', { class: 'lt-brief' }, t.brief),
        h('div', { class: 'tk-row tk-between' }, status, counter),
        h('div', { class: 'dc-play' }, playBtn, slowBtn, wave),
        peekBtn,
        scriptBox
      ),
      h(
        'section',
        { class: 'panel tk-card' },
        h('div', { class: 'eyebrow' }, '2 · Kể lại'),
        h('p', { class: 'lt-brief' }, `Kể lại bằng lời của bạn, khoảng ${RETELL_FULL_WORDS} từ trở lên. Dùng ngôi thứ ba: “${t.speakerName} said that…”, “The problem was…”, “In the end…”.`),
        ideaBtn,
        ideasBox,
        recBox
      )
    );
    paintCounter();
    paintSpeak();
    cleanupView = () => {
      playing++;
      stopRec?.();
    };
  }

  /* ---------- Kết quả ---------- */
  function finish(t: RetellTask, cands: string[], sec: number, plays: number, peeked: boolean) {
    const s = scoreRetell(t, cands, sec, plays, peeked);
    const xp = saveLifeResult('retell', t.id, s.stars);
    SFX.play(s.stars >= 2 ? 'star' : 'page');
    go(() => renderResult(t, s, xp));
  }

  function renderResult(t: RetellTask, s: RetellScore, xp: number) {
    let playing = 0;
    const list = h('ol', { class: 'lt-ideas' });
    t.ideas.forEach((idea, k) => {
      const hit = s.covered[k];
      const body = h('div', null, h('b', null, idea.label));
      if (!hit) {
        const say = h('p', { class: 'lt-say' });
        fillPickable(say, idea.say, { npcId: 'coach', scene: `retell:${t.id}` });
        body.append(say, h('button', { class: 'btn quiet tk-mini', onclick: () => { playing++; void Voice.speak(idea.say, { npcId: 'coach' }); } }, 'Nghe câu mẫu'));
      }
      list.append(h('li', { class: `lt-idea ${hit ? 'hit' : 'miss'}` }, body));
    });
    const model = h('p', { class: 'lt-say' });
    fillPickable(model, retellModel(t), { npcId: 'coach', scene: `retell:${t.id}` });
    const script = h('div', { class: 'life-script' });
    for (const x of t.lines) {
      const p = h('p', { class: 'life-line' });
      fillPickable(p, x.en, { npcId: t.speaker, scene: `retell:${t.id}`, vi: x.vi });
      script.append(p, h('p', { class: 'vi' }, x.vi));
    }
    const playModel = async () => {
      const mine = ++playing;
      for (const idea of t.ideas) {
        if (mine !== playing || disposed) return;
        await Voice.speak(idea.say, { npcId: 'coach' });
      }
    };
    const advice = retellAdvice(t, s);
    const title = s.stars === 3 ? 'Kể lại trọn vẹn!' : s.stars === 2 ? 'Gần đủ rồi' : s.stars === 1 ? 'Mới nắm được một phần' : 'Chưa thành bài';
    box.append(
      head(t),
      h(
        'section',
        { class: 'panel tk-card' },
        h('div', { class: 'eyebrow' }, 'Kết quả kể lại'),
        h('h2', { class: 'tk-h' }, title),
        h('div', { class: 'tk-bigstars' }, starsEl(s.stars)),
        h(
          'div',
          { class: 'lt-stats' },
          h('div', null, h('strong', null, `${s.hit}/${t.ideas.length}`), h('span', null, 'ý chính')),
          h('div', null, h('strong', null, String(s.words)), h('span', null, `từ (cần ${RETELL_FULL_WORDS})`)),
          h('div', null, h('strong', null, s.wpm === null ? '—' : String(s.wpm)), h('span', null, 'từ mỗi phút'))
        ),
        s.capped.length || xp ? h('p', { class: 'vi' }, [...s.capped, xp ? `+${xp} XP.` : ''].filter(Boolean).join(' ')) : null,
        advice.length ? h('div', { class: 'note-box focus' }, 'Lần sau:', h('ul', { class: 'lt-advice' }, ...advice.map((a) => h('li', null, a)))) : null,
        grammarNote(s.grammar.slice(0, 6)),
        h('div', { class: 'eyebrow' }, 'Ý chính'),
        list,
        s.transcript ? h('p', { class: 'lt-heard' }, 'Máy nghe được: ', h('i', null, `“${s.transcript}”`)) : null
      ),
      h(
        'section',
        { class: 'panel tk-card' },
        h('div', { class: 'eyebrow' }, 'Bài kể lại mẫu (chạm một từ để ghi vào sổ)'),
        model,
        h('button', { class: 'btn quiet', onclick: () => void playModel() }, 'Nghe bài kể mẫu'),
        h('details', { class: 'life-details' }, h('summary', null, 'Lời đoạn nghe và bản dịch'), script)
      ),
      h(
        'div',
        { class: 'tk-row' },
        h('button', { class: 'btn', onclick: () => { SFX.unlock(); go(() => renderTask(t)); } }, 'Kể lại lần nữa'),
        h('button', { class: 'btn quiet', onclick: () => go(renderList) }, 'Bài khác')
      )
    );
    cleanupView = () => {
      playing++;
    };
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
