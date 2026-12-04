/**
 * Chép có trọng tâm (tab Luyện tập, nhóm Nghe; 2026-12-04): nghe một câu nhân vật trong các bài Sân khấu và
 * Trò chuyện (giọng thu sẵn của đúng vai), rồi điền 2–4 ô trống. Ô che ưu tiên chỗ người Việt hay nghe hụt:
 * từ đọc lướt, âm nối, đuôi -s/-ed, số (`focusGaps`). Chọn "Theo lỗi của bạn" thì ưu tiên loại hay sai nhất trong
 * Sổ lỗi nghe. Mỗi lượt 8 câu. Màn chạy dùng chung `dictationRun` (src/ui/dictation.ts).
 */
import { Clips, SFX, Voice } from '../../../audio/audioSystem';
import { roleFor } from '../../../audio/audioSystem';
import { DICT_CATS, focusGaps, weakest, type DictCat } from '../../../core/dictation';
import { focusPool, type FocusLine } from '../../../data/focusDictation';
import { dictationRun, loadDictLog } from '../../dictation';
import { append, clear, h } from '../../dom';

const RUN_SIZE = 8;
const CHOICES: { id: DictCat | 'auto' | 'mix'; label: string }[] = [
  { id: 'auto', label: 'Theo lỗi của bạn' },
  { id: 'weak', label: 'Từ đọc lướt' },
  { id: 'linking', label: 'Âm nối' },
  { id: 'ending', label: 'Đuôi -s/-ed' },
  { id: 'number', label: 'Số' },
  { id: 'mix', label: 'Trộn đều' },
];
const CHOICE_KEY = 'mclife.dict.focus';

function shuffle<T>(a: T[]): T[] {
  const b = a.slice();
  for (let i = b.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [b[i], b[j]] = [b[j], b[i]];
  }
  return b;
}

export function mountFocusDictation(root: HTMLElement): () => void {
  const box = h('div', { class: 'dc' });
  root.append(box);
  let disposed = false;
  let stopRun: (() => void) | null = null;
  let choice: (typeof CHOICES)[number]['id'] = 'auto';
  try {
    const saved = localStorage.getItem(CHOICE_KEY);
    if (saved && CHOICES.some((c) => c.id === saved)) choice = saved as typeof choice;
  } catch {
    // bỏ qua
  }

  function preferFor(): DictCat[] {
    if (choice === 'mix') return [];
    if (choice !== 'auto') return [choice];
    const w = weakest(loadDictLog()).filter((x) => x.cat !== 'name' && x.cat !== 'other');
    return w.length ? [w[0].cat] : [];
  }

  function renderIntro() {
    stopRun?.();
    stopRun = null;
    clear(box);
    const log = loadDictLog();
    const weak = weakest(log).slice(0, 3);
    const chips = h('div', { class: 'dc-choices', role: 'radiogroup', ariaLabel: 'Trọng tâm' });
    const paintChips = () => {
      clear(chips);
      for (const c of CHOICES) {
        chips.append(
          h(
            'button',
            {
              class: `btn quiet tr-mini${choice === c.id ? ' on' : ''}`,
              type: 'button',
              role: 'radio',
              ariaChecked: String(choice === c.id),
              onclick: () => {
                choice = c.id;
                try {
                  localStorage.setItem(CHOICE_KEY, c.id);
                } catch {
                  // bỏ qua
                }
                SFX.play('tap');
                paintChips();
              },
            },
            c.label
          )
        );
      }
    };
    paintChips();
    const startBtn = h('button', { class: 'btn', type: 'button', onclick: () => void start(startBtn) }, `Bắt đầu (${RUN_SIZE} câu)`);
    append(box, [
      h(
        'section',
        { class: 'panel dc-card' },
        h('div', { class: 'eyebrow' }, 'Chép có trọng tâm'),
        h(
          'p',
          { class: 'tr-lead' },
          'Nghe nhân vật nói một câu rồi điền vài ô trống. Ô trống rơi đúng vào chỗ người Việt hay nghe hụt: từ đọc lướt, âm nối, đuôi -s/-ed và số.'
        ),
        h('p', { class: 'vi' }, 'Gõ bằng số hay bằng chữ đều được, viết tắt (we’ll) hay đầy đủ (we will) đều được. Nghe tối đa 3 lần không bị trừ sao.'),
        h('div', { class: 'dc-sumhead' }, 'Trọng tâm'),
        chips,
        startBtn
      ),
      h(
        'section',
        { class: 'panel dc-card' },
        h('div', { class: 'eyebrow' }, 'Sổ lỗi nghe'),
        log.sentences === 0
          ? h('p', { class: 'vi' }, 'Chưa có dữ liệu. Sau vài lượt chép (ở đây hoặc ở Đi tour), máy cho biết bạn hay hụt loại nào.')
          : weak.length === 0
          ? h('p', { class: 'vi' }, `Đã chép ${log.sentences} câu, chưa thấy loại nào hay sai. Tiếp tục nhé.`)
          : h(
              'div',
              { class: 'dc-sum' },
              h('p', { class: 'vi' }, `Từ ${log.sentences} câu đã chép, bạn hay hụt nhất:`),
              h(
                'ul',
                null,
                ...weak.map((w) =>
                  h(
                    'li',
                    null,
                    h('strong', null, DICT_CATS.find((c) => c.id === w.cat)!.label),
                    ` · sai ${w.miss}/${w.seen} chỗ (${Math.round(w.rate * 100)}%)`,
                    h('div', { class: 'vi' }, DICT_CATS.find((c) => c.id === w.cat)!.tip)
                  )
                )
              )
            )
      ),
    ]);
  }

  async function start(btn: HTMLButtonElement) {
    SFX.unlock();
    btn.disabled = true;
    btn.textContent = 'Đang chọn câu…';
    const prefer = preferFor();
    const pool = focusPool();
    const withGaps = shuffle(pool).map((l) => ({ l, gaps: focusGaps(l.text, prefer) }));
    // Có trọng tâm: ưu tiên câu có ô thuộc loại đó
    const ranked = prefer.length ? [...withGaps.filter((x) => x.gaps.some((g) => prefer.includes(g.cat))), ...withGaps] : withGaps;
    const picked: { l: FocusLine; gaps: ReturnType<typeof focusGaps> }[] = [];
    const seen = new Set<string>();
    // Chỉ lấy câu đã có giọng thu sẵn (đúng giọng vai); thử tối đa 60 câu
    for (const x of ranked.slice(0, 60)) {
      if (picked.length >= RUN_SIZE || disposed) break;
      if (seen.has(x.l.id)) continue;
      seen.add(x.l.id);
      if (await Clips.find(roleFor(x.l.npcId, x.l.speaker), x.l.text)) picked.push(x);
    }
    // Chưa đủ (máy chưa tải được danh sách clip): dùng giọng trình duyệt cho phần còn thiếu
    for (const x of ranked) {
      if (picked.length >= RUN_SIZE) break;
      if (!picked.includes(x)) picked.push(x);
    }
    if (disposed) return;
    clear(box);
    stopRun = dictationRun(box, {
      eyebrow: 'Chép có trọng tâm',
      tasks: picked.map(({ l, gaps }) => ({
        text: l.text,
        vi: l.vi,
        gaps,
        label: l.where,
        ctx: { npcId: l.npcId, speaker: l.speaker },
        play: (rate: number) => Voice.speak(l.text, { npcId: l.npcId, speaker: l.speaker, rate }),
      })),
      onFinish: () => undefined,
      endActions: [
        { label: 'Về trang đầu', quiet: true, onclick: () => renderIntro() },
        { label: 'Lượt mới', onclick: () => { renderIntro(); const b = box.querySelector<HTMLButtonElement>('.dc-card .btn:not(.quiet)'); if (b) void start(b); } },
      ],
      onExit: () => renderIntro(),
    });
  }

  renderIntro();
  return () => {
    disposed = true;
    stopRun?.();
    Voice.stop();
    box.remove();
  };
}
