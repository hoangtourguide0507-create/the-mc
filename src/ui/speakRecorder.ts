/**
 * Khung thu một lượt nói tự do (Nghe rồi kể lại, Hỏi đáp nhanh; 2026-12-04). Cùng cách thu với Nói dài:
 * SpeechEngine.listen({ long: true }) không tự dừng khi ngắt nghỉ; trình duyệt tự đóng phiên thì hiện "Nói tiếp".
 * Người học bấm nút mic để bắt đầu (không tự mở mic). Luôn có đường "Gõ thay mic".
 */
import { SFX, SpeechEngine, Voice } from '../audio/audioSystem';
import { clear, h } from './dom';

export interface RecorderOpts {
  /** Giới hạn một lượt, giây */
  maxSec: number;
  /** Mục tiêu hiện cạnh đồng hồ, ví dụ "30–60 giây" */
  target: string;
  /** Nhãn nút bắt đầu */
  startLabel?: string;
  /** Xong lượt: các phương án máy nghe được (hoặc chữ đã gõ) và số giây nói thật (0 khi gõ) */
  onDone: (candidates: string[], seconds: number) => void;
  /** Được gọi trước khi mở mic (dừng âm thanh đang phát ở màn ngoài) */
  onStart?: () => void;
}

const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;

export function speakRecorder(host: HTMLElement, opts: RecorderOpts): () => void {
  const box = h('div', { class: 'sr' });
  host.append(box);
  const segments: string[] = [];
  let alternatives: string[] = [];
  let spoken = 0;
  let segStart = 0;
  let userStopped = false;
  let token = 0;
  let ticker = 0;
  let disposed = false;

  const elapsed = () => spoken + (segStart ? (Date.now() - segStart) / 1000 : 0);
  const tail = (parts: string[]) => {
    const words = parts.join(' ').trim().split(/\s+/).filter(Boolean);
    return words.length ? `“${words.length > 22 ? '… ' : ''}${words.slice(-22).join(' ')}”` : '';
  };

  const timeEl = h('span', { class: 'lt-time' }, '0:00', h('small', null, `mục tiêu ${opts.target}`));
  const fill = h('i');
  const liveEl = h('p', { class: 'lt-live' });
  const actions = h('div', { class: 'tk-row sr-actions' });
  const clockBox = h('div', { class: 'lt-clock' }, timeEl, h('div', { class: 'lt-bar' }, fill));

  const paintClock = () => {
    const sec = elapsed();
    timeEl.firstChild!.textContent = clock(sec);
    fill.style.width = `${Math.min(100, (sec / opts.maxSec) * 100)}%`;
  };

  function idle() {
    clear(box);
    box.append(
      h(
        'button',
        {
          class: 'btn sr-mic',
          type: 'button',
          onclick: () => {
            SFX.unlock();
            opts.onStart?.();
            box.replaceChildren(clockBox, actions, liveEl);
            ticker = window.setInterval(paintClock, 250);
            void listen();
          },
        },
        h('span', { class: 'sr-dot', ariaHidden: 'true' }),
        opts.startLabel ?? 'Bấm để nói'
      ),
      h('button', { class: 'link', type: 'button', onclick: typed }, 'Mic không dùng được? Gõ câu trả lời')
    );
  }

  function typed() {
    token++;
    window.clearInterval(ticker);
    SpeechEngine.abort();
    clear(box);
    const area = h('textarea', { placeholder: 'Gõ câu trả lời tiếng Anh của bạn', autocapitalize: 'sentences' }) as HTMLTextAreaElement;
    box.append(
      area,
      h('p', { class: 'vi' }, 'Gõ thì không đo được tốc độ nói, nhưng vẫn chấm ý, độ dài và ngữ pháp.'),
      h(
        'div',
        { class: 'tk-row' },
        h('button', { class: 'btn', type: 'button', onclick: () => { if (area.value.trim()) opts.onDone([area.value.trim()], 0); } }, 'Chấm'),
        h('button', { class: 'btn quiet', type: 'button', onclick: idle }, 'Dùng mic')
      )
    );
    area.focus();
  }

  const paintActions = (mode: 'rec' | 'paused') => {
    clear(actions);
    if (mode === 'rec') actions.append(h('button', { class: 'btn rec', type: 'button', onclick: stop }, 'Dừng và chấm'));
    else
      actions.append(
        h('button', { class: 'btn', type: 'button', onclick: () => void listen() }, 'Nói tiếp'),
        h('button', { class: 'btn quiet', type: 'button', onclick: grade }, 'Chấm luôn')
      );
  };

  function stop() {
    userStopped = true;
    SpeechEngine.stop();
  }
  function grade() {
    window.clearInterval(ticker);
    const whole = segments.join(' ').trim();
    const candidates = segments.length === 1 && alternatives.length > 0 ? alternatives : [whole];
    opts.onDone(candidates, Math.round(elapsed()));
  }

  async function listen() {
    const mine = ++token;
    Voice.stop();
    userStopped = false;
    liveEl.textContent = tail(segments) || 'Đang mở mic…';
    paintActions('rec');
    const left = Math.max(5, opts.maxSec - elapsed());
    const res = await SpeechEngine.listen({
      long: true,
      maxMs: left * 1000,
      onStart: () => {
        if (mine !== token) return;
        segStart = Date.now();
        if (!segments.length) liveEl.textContent = 'Mic đã mở. Bắt đầu nói…';
      },
      onInterim: (text) => {
        if (mine !== token) return;
        liveEl.textContent = tail([...segments, text]);
      },
    });
    if (mine !== token || disposed) return;
    if (segStart) spoken += (Date.now() - segStart) / 1000;
    segStart = 0;
    if (res.reason === 'aborted') return;
    if (res.transcript) {
      segments.push(res.transcript);
      alternatives = res.alternatives;
    }
    paintClock();
    if (segments.length === 0) {
      window.clearInterval(ticker);
      liveEl.textContent = res.reason === 'error' ? 'Mic không dùng được trên trình duyệt này. Bạn có thể gõ câu trả lời.' : 'Chưa nghe thấy tiếng. Thử lại, hoặc gõ câu trả lời.';
      clear(actions);
      actions.append(
        h('button', { class: 'btn', type: 'button', onclick: () => { ticker = window.setInterval(paintClock, 250); void listen(); } }, 'Thử lại'),
        h('button', { class: 'btn quiet', type: 'button', onclick: typed }, 'Gõ thay mic')
      );
      return;
    }
    if (userStopped || res.reason === 'max-time' || elapsed() >= opts.maxSec - 1) return grade();
    liveEl.textContent = `Mic vừa tự ngắt. ${tail(segments)}`;
    SFX.play('ting');
    paintActions('paused');
  }

  idle();
  return () => {
    disposed = true;
    token++;
    window.clearInterval(ticker);
    SpeechEngine.abort();
    box.remove();
  };
}
