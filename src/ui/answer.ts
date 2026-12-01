/**
 * Nút mic kèm ô gõ thay, dùng chung cho các màn luyện tập (bản thuần của useSpeak + AnswerBar cũ).
 * onAnswer nhận các phương án máy nghe được. Gọi dispose() khi rời màn để huỷ lượt thu đang chạy.
 */
import { SpeechEngine, Voice } from '../audio/audioSystem';
import { h } from './dom';

export interface AnswerBar {
  el: HTMLElement;
  /** Xoá dòng chữ máy đang nghe (gọi khi sang câu mới) */
  reset: () => void;
  dispose: () => void;
}

/** Lời báo khi mic không nghe được, theo mã lỗi của trình duyệt */
export function micProblem(reason: string, error?: string): string {
  if (error === 'unsupported') return 'Trình duyệt này không nhận được giọng nói. Hãy gõ câu vào ô bên dưới.';
  if (error === 'not-allowed' || error === 'service-not-allowed')
    return 'Máy chưa cho dùng micro hoặc nhận giọng nói. Trên iPhone: mở Cài đặt › Safari › Micro (chọn Cho phép) và bật Cài đặt › Chung › Bàn phím › Bật Đọc chính tả. Trong lúc chờ, hãy gõ câu bên dưới.';
  if (error === 'audio-capture') return 'Không mở được micro (có thể ứng dụng khác đang dùng). Bấm lại, hoặc gõ câu bên dưới.';
  if (error === 'network') return 'Nhận giọng nói cần mạng. Kiểm tra kết nối rồi bấm lại, hoặc gõ câu bên dưới.';
  if (error === 'start-timeout') return 'Micro không mở được. Bấm lại, hoặc gõ câu bên dưới.';
  if (reason === 'aborted') return 'Micro vừa bị ngắt. Bấm lại để nói, hoặc gõ câu bên dưới.';
  if (reason === 'error') return `Micro gặp lỗi${error ? ` (${error})` : ''}. Bấm lại, hoặc gõ câu bên dưới.`;
  return 'Máy chưa nghe được gì. Bấm lại rồi nói to, rõ hơn, hoặc gõ câu bên dưới.';
}

export function answerBar(opts: {
  label?: string;
  onAnswer: (candidates: string[]) => void;
  /** Gọi ngay khi bấm mic, trước khi nghe (ví dụ: dừng lời thuyết minh đang phát) */
  onBegin?: () => void;
}): AnswerBar {
  const label = opts.label ?? 'Nói câu của bạn';
  let listening = false;
  let token = 0;

  const btn = h('button', { class: 'btn', type: 'button' }, label);
  const interim = h('p', { class: 'vi', style: { fontStyle: 'italic', display: 'none' } });
  const note = h('p', { class: 'answer-note', role: 'status', style: { display: 'none' } });
  const input = h('input', { type: 'text', placeholder: 'Gõ câu tiếng Anh vào đây', autocomplete: 'off', autocapitalize: 'off' });
  const form = h(
    'form',
    {
      class: 'answer-form',
      style: { display: 'none' },
      onsubmit: (e: Event) => {
        e.preventDefault();
        const v = input.value.trim();
        if (v) {
          showNote('');
          opts.onAnswer([v]);
        }
        input.value = '';
      },
    },
    input,
    h('button', { class: 'btn', type: 'submit', style: { width: 'auto' } }, 'Chấm')
  );
  const typeLink = h(
    'button',
    {
      class: 'link answer-type',
      type: 'button',
      onclick: () => {
        const show = form.style.display === 'none';
        form.style.display = show ? '' : 'none';
        if (show) input.focus();
      },
    },
    '⌨ Không nói được? Gõ thay'
  );

  function showNote(text: string) {
    note.textContent = text;
    note.style.display = text ? '' : 'none';
  }
  const paint = () => {
    btn.className = `btn${listening ? ' rec' : ''}`;
    btn.textContent = listening ? 'Dừng và chấm' : label;
    if (!listening) interim.style.display = 'none';
  };

  btn.onclick = async () => {
    if (listening) return SpeechEngine.stop();
    const mine = ++token;
    listening = true;
    interim.textContent = '';
    paint();
    showNote('Đang mở micro…');
    try {
      opts.onBegin?.();
      Voice.stop();
    } catch {
      // dừng tiếng không được thì vẫn nghe
    }
    let res: Awaited<ReturnType<typeof SpeechEngine.listen>>;
    try {
      res = await SpeechEngine.listen({
        onStart: () => {
          if (token === mine) showNote('Đang nghe… nói xong thì dừng một chút, hoặc bấm "Dừng và chấm".');
        },
        onInterim: (t) => {
          if (token !== mine) return;
          interim.textContent = `“${t}”`;
          interim.style.display = t ? '' : 'none';
        },
      });
    } catch (e) {
      res = { transcript: '', alternatives: [], reason: 'error', error: e instanceof Error ? e.message : 'unknown' };
    }
    if (token !== mine) return;
    listening = false;
    paint();
    const heard = (res.alternatives.length > 0 ? res.alternatives : [res.transcript]).map((t) => t.trim()).filter(Boolean);
    if (heard.length === 0) {
      showNote(micProblem(res.reason, res.error));
      form.style.display = '';
      return;
    }
    showNote('');
    opts.onAnswer(heard);
  };

  return {
    el: h('div', { class: 'answer' }, btn, note, interim, typeLink, form),
    reset: () => {
      interim.textContent = '';
      interim.style.display = 'none';
      showNote('');
    },
    dispose: () => {
      token++;
      if (listening) SpeechEngine.abort();
      listening = false;
    },
  };
}
