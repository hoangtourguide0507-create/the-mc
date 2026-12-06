import './warmup.css';
import { SFX, SpeechEngine, Voice } from '../../../audio/audioSystem';
import { evaluateChunkUse, masteredChunks } from '../../../core/chunks';
import { wordSim } from '../../../core/evaluator';
import { grammarErrors, type GrammarIssue } from '../../../core/grammar';
import { evaluateNoteSay, evaluateNoteUse, realDay } from '../../../core/notes';
import { reviewCounts, todayReview, type ReviewItem } from '../../../core/review';
import { gameStore } from '../../../core/store';
import { CHUNKS } from '../../../data/chunks';
import { answerBar, type AnswerBar } from '../../answer';
import { clear, h } from '../../dom';
import { grammarNote } from '../../grammarNote';
import { closeWordSheet, modelSentence } from '../../wordpick';

/**
 * Ôn hôm nay (trước là Khởi động): một hàng đợi chung cho mọi thứ đến hạn theo NGÀY THẬT
 * (core/review.ts): cụm mang về, sổ từ tự chọn (từ mới: tự đặt câu; phát âm: đọc từ) và từ đọc yếu.
 * Giữ luật cũ: chỉ lần nói đầu tiên quyết định lịch ôn; xem trước thì coi như chưa thuộc.
 */

/** XP cho mỗi mục đúng ngay lần đầu (Charisma tính theo luật luyện tập, core/lesson.ts). */
const REVIEW_XP = 4;

interface Verdict {
  ok: boolean;
  heard: string;
  text: string;
  grammar: GrammarIssue[];
}

const KIND_LABEL: Record<ReviewItem['kind'], string> = { chunk: 'Cụm mang về', note: 'Sổ từ của bạn', weak: 'Từ đọc chưa chuẩn' };

export function mountWarmup(root: HTMLElement): () => void {
  const store = () => gameStore.getState();
  const hasChunk = (id: string) => Boolean(CHUNKS[id]);
  // Chốt danh sách lúc mở, để chấm xong một mục thì hàng đợi không tự xáo lại
  const queue = todayReview(store().state, realDay(), hasChunk);
  const counts = reviewCounts(store().state, realDay(), hasChunk);

  let idx = 0;
  let peeked = false;
  let result: Verdict | null = null;
  let graded = false;
  let right = 0;
  let disposed = false;
  let bar: AnswerBar | null = null;
  let barKey = '';

  const host = h('div', { class: 'warmup' });
  const sum =
    queue.length > 0
      ? h(
          'div',
          { class: 'note-box review-sum' },
          h('b', null, `Đến hạn hôm nay: ${counts.total} mục`),
          h('span', null, `${counts.chunk} cụm mang về · ${counts.note} mục sổ từ · ${counts.weak} từ đọc chưa chuẩn${counts.total > queue.length ? ` · lượt này ôn ${queue.length} mục` : ''}`)
        )
      : null;
  if (sum) root.append(sum);
  root.append(host);

  const dropBar = () => {
    bar?.dispose();
    bar = null;
    barKey = '';
  };

  const noteOf = (key: string) => store().state.notes?.[key];
  const weakOf = (key: string) => store().state.weak.find((w) => w.key === key);

  /** Mục còn tồn tại không (người học có thể đã xoá từ trong Sổ tay). */
  const alive = (it: ReviewItem) => (it.kind === 'chunk' ? hasChunk(it.id) : it.kind === 'note' ? Boolean(noteOf(it.key)) : Boolean(weakOf(it.key)));

  function grade(it: ReviewItem, ok: boolean) {
    const correct = ok && !peeked;
    if (it.kind === 'chunk') store().gradeChunk(it.id, correct);
    else if (it.kind === 'note') store().reviewNote(it.key, correct);
    else store().resolveWeakWord(it.key, correct ? 'ok' : 'near');
    if (correct) {
      right += 1;
      // Từ yếu đã tự cộng XP trong resolveWeakWord
      if (it.kind !== 'weak') store().gain({ xp: REVIEW_XP, practice: true });
    }
  }

  function judge(it: ReviewItem, candidates: string[]): Verdict {
    const first = candidates[0] || '';
    if (it.kind === 'chunk') {
      const chunk = CHUNKS[it.id];
      let best: Verdict & { hasChunk: boolean } = { ok: false, hasChunk: false, heard: first, text: '', grammar: [] };
      for (const c of candidates) {
        const r = evaluateChunkUse(chunk.en, c);
        if (r.ok || (r.hasChunk && !best.hasChunk)) best = { ok: r.ok, hasChunk: r.hasChunk, heard: c, grammar: r.grammar, text: '' };
        if (r.ok) break;
      }
      best.text = best.ok
        ? 'Chuẩn! Cụm này sẽ quay lại sau vài ngày.'
        : best.hasChunk && grammarErrors(best.grammar).length > 0
          ? 'Có cụm rồi, nhưng câu còn sai ngữ pháp. Sửa theo gợi ý; mai cụm này quay lại.'
          : best.hasChunk
            ? 'Có cụm rồi, nhưng hãy nói thành một câu trọn vẹn.'
            : 'Chưa nghe thấy cụm này trong câu của bạn.';
      return best;
    }
    if (it.kind === 'note') {
      const n = noteOf(it.key)!;
      if (it.mode === 'say') {
        const ok = evaluateNoteSay(n.text, candidates);
        return { ok, heard: first, grammar: [], text: ok ? 'Máy nghe rõ rồi. Mục này giãn ra lâu hơn.' : `Máy chưa nghe ra “${n.text}”. Nghe mẫu rồi đọc lại.` };
      }
      const best = candidates.map((c) => ({ c, r: evaluateNoteUse(n.text, c) })).sort((a, b) => Number(b.r.ok) - Number(a.r.ok) || Number(b.r.hasNote) - Number(a.r.hasNote))[0];
      const r = best?.r;
      const text = r?.ok
        ? 'Đặt câu chuẩn! Mục này giãn ra lâu hơn.'
        : r?.hasNote && !r.fullSentence
          ? 'Có từ rồi, nhưng hãy nói thành một câu trọn vẹn.'
          : r?.hasNote
            ? 'Có từ rồi, nhưng câu còn sai ngữ pháp.'
            : `Chưa nghe thấy “${n.text}” trong câu của bạn.`;
      return { ok: Boolean(r?.ok), heard: best?.c ?? first, grammar: r?.grammar ?? [], text };
    }
    const w = weakOf(it.key)!;
    const ok = candidates.some((c) =>
      c
        .toLowerCase()
        .split(/[^a-z']+/)
        .some((tok) => {
          const s = wordSim(w.key, tok.replace(/[^a-z]/g, ''));
          return s.sim >= 0.85 || s.phonetic;
        })
    );
    return { ok, heard: first, grammar: [], text: ok ? 'Đọc rõ rồi!' : `Máy nghe thành “${first}”. Nghe mẫu rồi đọc lại; từ này quay lại ngày mai.` };
  }

  function answer(candidates: string[]) {
    if (disposed) return;
    const it = queue[idx];
    if (!alive(it)) return next();
    const v = judge(it, candidates);
    SFX.play(v.ok ? 'ting' : 'error');
    result = v;
    if (!graded) {
      grade(it, v.ok);
      graded = true;
    }
    render();
  }

  function next() {
    idx += 1;
    while (idx < queue.length && !alive(queue[idx])) idx += 1;
    peeked = false;
    result = null;
    graded = false;
    render();
  }

  function renderDone() {
    dropBar();
    const { learn } = store().state;
    const total = Object.keys(learn.chunks).length;
    const left = reviewCounts(store().state, realDay(), hasChunk).total;
    host.append(
      h(
        'section',
        { class: 'panel card warmup-done' },
        h('p', { class: 'npc-line' }, queue.length === 0 ? 'Hôm nay chưa có mục nào đến hạn ôn.' : `Xong lượt ôn: đúng ${right}/${queue.length} mục ngay lần đầu.`),
        left > 0 ? h('p', { class: 'vi' }, `Còn ${left} mục đến hạn. Mở lại mục này để ôn tiếp.`) : null,
        h(
          'p',
          { class: 'vi' },
          total === 0
            ? 'Học một bài Sân khấu để nhận cụm mang về; chạm một từ bất kỳ để ghi vào sổ. Chúng sẽ quay lại đây đúng lúc sắp quên.'
            : `Bạn đang giữ ${total} cụm (${masteredChunks(learn.chunks)} cụm đã vững) và ${Object.keys(store().state.notes ?? {}).length} mục trong sổ từ. Mục nói sai sẽ quay lại vào ngày mai.`
        )
      )
    );
  }

  function promptOf(it: ReviewItem, card: HTMLElement) {
    const box = h('div', { class: 'warmup-situation' });
    const peekBtn = (label: string) =>
      h(
        'button',
        {
          class: 'btn quiet warmup-peek',
          type: 'button',
          onclick: () => {
            peeked = true;
            render();
          },
        },
        label
      );
    if (it.kind === 'chunk') {
      const chunk = CHUNKS[it.id];
      box.append(
        h('span', { class: 'eyebrow' }, 'Tình huống mới'),
        h('p', { class: 'warmup-use' }, chunk.useVi),
        h('p', { class: 'vi' }, 'Dùng cụm có nghĩa: ', h('b', { class: 'warmup-meaning' }, `“${chunk.vi}”`)),
        peeked || result ? h('p', { class: 'warmup-chunk' }, chunk.en) : peekBtn('Quên rồi, cho xem cụm (mai ôn lại)')
      );
    } else if (it.kind === 'note') {
      const n = noteOf(it.key)!;
      const play = () => void Voice.speak(n.text, { npcId: n.npcId ?? 'coach', speaker: n.speaker });
      box.append(
        h('span', { class: 'eyebrow' }, it.mode === 'use' ? 'Từ mới: tự đặt một câu có từ này' : 'Phát âm: đọc rõ từ này'),
        h('p', { class: 'warmup-chunk' }, n.text),
        h('button', { class: 'btn quiet', type: 'button', onclick: play }, 'Nghe mẫu')
      );
      if (n.ctxVi) box.append(h('p', { class: 'vi' }, `Gặp trong: ${n.ctxVi}`));
      if (it.mode === 'use') {
        if (peeked || result) box.append(h('p', { class: 'vi' }, 'Câu gốc: ', h('i', null, `“${n.ctx}”`)));
        else box.append(peekBtn('Quên nghĩa, cho xem câu gốc (mai ôn lại)'));
      }
    } else {
      const w = weakOf(it.key)!;
      box.append(
        h('span', { class: 'eyebrow' }, 'Đọc lại từ bạn từng đọc chưa chuẩn'),
        h('p', { class: 'warmup-chunk' }, w.word),
        h('p', { class: 'vi' }, 'Trong câu: ', h('i', null, `“${w.ctx}”`)),
        h(
          'div',
          { class: 'chips' },
          h('button', { class: 'btn quiet', type: 'button', onclick: () => void Voice.speak(w.word, { preferredURI: store().state.voiceURI }) }, 'Nghe'),
          h('button', { class: 'btn quiet', type: 'button', onclick: () => void Voice.speak(w.word, { slow: true, preferredURI: store().state.voiceURI }) }, 'Chậm')
        )
      );
    }
    card.append(box);
  }

  function render() {
    if (disposed) return;
    clear(host);
    while (idx < queue.length && !alive(queue[idx])) idx += 1;
    if (queue.length === 0 || idx >= queue.length) {
      renderDone();
      return;
    }
    const it = queue[idx];
    const card = h('section', { class: 'panel card warmup-card' });
    card.append(
      h(
        'div',
        { class: 'head' },
        h('span', { class: 'eyebrow' }, `Mục ${idx + 1}/${queue.length}`),
        h('span', { class: `review-kind k-${it.kind}` }, KIND_LABEL[it.kind])
      )
    );
    promptOf(it, card);

    if (result) {
      const r = result;
      const verdict = r.ok && peeked ? 'Đúng rồi. Vì đã xem trước nên mai mục này quay lại.' : r.text;
      const extra: (HTMLElement | null)[] = [];
      if (it.kind === 'chunk') {
        const chunk = CHUNKS[it.id];
        extra.push(modelSentence(chunk.sample, { vi: chunk.vi, npcId: 'coach', scene: 'warmup' }, 'Câu mẫu', () => void Voice.speak(chunk.sample, { npcId: 'coach' })));
      }
      card.append(
        h(
          'div',
          { class: `warmup-result ${r.ok ? 'ok' : 'miss'}` },
          h('p', { class: 'warmup-verdict' }, verdict),
          r.heard ? h('p', { class: 'vi' }, 'Máy nghe được: ', h('i', null, `“${r.heard}”`)) : null,
          grammarNote(r.grammar),
          ...extra
        )
      );
    }

    // Mic/ô gõ: tạo lại khi đổi mục hoặc đổi pha (lần đầu / nói lại), giữ nguyên khi chỉ vẽ lại
    const key = `${idx}-${result ? 'retry' : 'first'}`;
    if (key !== barKey) {
      dropBar();
      const label = result ? 'Nói lại cho quen miệng' : it.kind === 'chunk' || (it.kind === 'note' && it.mode === 'use') ? 'Nói câu của bạn' : 'Đọc từ này';
      bar = answerBar({ label, onAnswer: answer });
      barKey = key;
    }
    card.append(bar!.el);
    if (result) card.append(h('button', { class: 'btn warmup-next', type: 'button', onclick: next }, idx + 1 >= queue.length ? 'Hoàn thành' : 'Mục tiếp'));
    host.append(card);
  }

  render();

  return () => {
    closeWordSheet();
    disposed = true;
    dropBar();
    Voice.stop();
    SpeechEngine.abort();
    host.remove();
    sum?.remove();
  };
}
