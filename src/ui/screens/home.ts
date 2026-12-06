/**
 * Màn chính: thang nghề + danh sách tình huống. Không còn thành phố, đồng hồ, năng lượng, tiền, shop.
 * Khoá tình huống chỉ theo cấp MC (reqLv) và danh tiếng (minRep).
 */
import { chaNeed, fmtRep, levelTitle, MAX_LV } from '../../core/career';
import { lessonLock, liveStreak } from '../../core/lesson';
import { dayKey, yesterdayKey } from '../../core/clock';
import { realDay } from '../../core/notes';
import { reviewCounts } from '../../core/review';
import { goalOf, goalRatio, minutesOf, nextGoal } from '../../core/studytime';
import { CHUNKS } from '../../data/chunks';
import { gameStore } from '../../core/store';
import { SCENES, scriptList } from '../../data/content';
import { EVENT_UI } from '../../data/events';
import { watch } from '../../engine/watch';
import type { StageTheme } from '../../scenes/StageBackdrop';
import type { SceneData } from '../../types/game';
import { append, clear, h, svgIcon } from '../dom';
import { helpStrip, openGuide } from '../guide';
import { art, icon } from '../icons';
import { QUESTS } from '../../data/quests';
import { syncButton } from '../sync';

/** Nhãn thể loại và bối cảnh 3D của các tình huống gốc; sự kiện mới tự khai trong gói (EVENT_UI) */
const SCENE_INFO: Record<string, { kind: string; theme: StageTheme }> = {
  coffee: { kind: 'Khởi động', theme: 'lounge' },
  market: { kind: 'Khởi động', theme: 'lounge' },
  backstage: { kind: 'Tổng duyệt', theme: 'conference' },
  wedding: { kind: 'Tiệc cưới', theme: 'wedding' },
  beach: { kind: 'Tiệc cưới', theme: 'wedding' },
  gala: { kind: 'Gala', theme: 'gala' },
  interview: { kind: 'Toạ đàm', theme: 'conference' },
  ...EVENT_UI,
};
/** Nhóm để lọc danh sách trên màn chính */
const GROUPS: { id: string; label: string; scenes: string[] }[] = [
  { id: 'all', label: 'Tất cả', scenes: [] },
  { id: 'warm', label: 'Khởi động', scenes: ['coffee', 'market', 'backstage'] },
  { id: 'wedding', label: 'Cưới', scenes: ['wedding', 'beach', 'banquet', 'tradwedding'] },
  { id: 'brand', label: 'Thương hiệu và triển lãm', scenes: ['launch', 'opening', 'expo', 'brand', 'fashion', 'customer'] },
  { id: 'formal', label: 'Hội nghị và nghi thức', scenes: ['summit', 'signing', 'press', 'interview'] },
  { id: 'show', label: 'Giải trí và tiệc', scenes: ['fanmeet', 'awards', 'gala', 'auction', 'yearend', 'teambuilding'] },
];
/** Nhóm đang chọn, giữ lại khi quay về màn chính */
let activeGroup = 'all';
/** Poster đang mở, giữ lại khi quay về màn chính */
let selectedScene: string | null = null;
/** Bài vừa học xong: quay về thì mở đúng poster, cuộn tới bài này và đánh dấu */
let justPlayed: { sceneId: string; scriptKey: string; perform: boolean } | null = null;

/** Bài học gần nhất, lưu qua phiên để nút "Học tiếp" mở đúng bài kế (không phải tiến độ học nên không đồng bộ) */
const LAST_KEY = 'mclife.ui.last';
/** Mục tiêu mỗi ngày của vòng tròn ở thẻ Hôm nay: số tình huống học trong ngày */
/** Phút luyện nói đã có trong ngày, mục tiêu theo phút (core/studytime.ts). */
function todayMinutes() {
  const st = gameStore.getState().state;
  const day = dayKey();
  const m = minutesOf(st.time, day);
  const goal = goalOf(st.goalMin);
  return { ...m, goal, ratio: goalRatio(st.time, day, st.goalMin) };
}

function readLast(): { sceneId: string; scriptKey: string } | null {
  try {
    const v = JSON.parse(localStorage.getItem(LAST_KEY) ?? 'null');
    return v && typeof v.sceneId === 'string' && typeof v.scriptKey === 'string' ? v : null;
  } catch {
    return null;
  }
}

export function markJustPlayed(sceneId: string, scriptKey: string, perform: boolean): void {
  try {
    localStorage.setItem(LAST_KEY, JSON.stringify({ sceneId, scriptKey }));
  } catch {
    // bỏ qua
  }
  justPlayed = { sceneId, scriptKey, perform };
  selectedScene = sceneId;
  const group = GROUPS.find((g) => g.id === activeGroup);
  if (group && group.id !== 'all' && !group.scenes.includes(sceneId)) activeGroup = 'all';
}

/** Bài kế tiếp trong danh sách của một tình huống (null nếu là bài cuối) */
export function nextScript(sceneId: string, scriptKey: string): { key: string; title: string } | null {
  const all = scriptList(sceneId);
  const i = all.findIndex((s) => s.key === scriptKey);
  return i >= 0 && i + 1 < all.length ? { key: all[i + 1].key, title: all[i + 1].title } : null;
}

/** Khởi động trước, rồi các sự kiện theo cấp mở khoá tăng dần */
const ORDER = Object.values(SCENES)
  .sort((a, b) => Number(a.type === 'show') - Number(b.type === 'show') || a.reqLv - b.reqLv || (a.minRep ?? 0) - (b.minRep ?? 0))
  .map((s) => s.id);

/**
 * Bài cho nút "Học tiếp": bài vừa rời mà chưa xong thì học lại bài đó; xong rồi thì bài kế cùng sự kiện;
 * hết bài hoặc chưa học gì thì bài đầu tiên chưa luyện của sự kiện đầu tiên còn mở khoá.
 */
export function continueTarget(): { sceneId: string; scriptKey: string; title: string; sceneTitle: string; resume: boolean } | null {
  const { charisma, rep, learn } = gameStore.getState().state;
  const open = (id: string) => SCENES[id] && !lessonLock(SCENES[id], charisma.lv, rep);
  const pack = (sceneId: string, key: string, resume: boolean) => {
    const all = scriptList(sceneId);
    const i = all.findIndex((x) => x.key === key);
    if (i < 0) return null;
    const kind = SCENE_INFO[sceneId]?.kind;
    const where = all[i].title === SCENES[sceneId].title ? kind ?? 'Tình huống' : SCENES[sceneId].title;
    return { sceneId, scriptKey: key, title: all[i].title, sceneTitle: `${where} · bài ${i + 1}/${all.length}`, resume };
  };
  const last = readLast();
  if (last && open(last.sceneId)) {
    if (!(learn.exposure[last.scriptKey] > 0)) {
      const t = pack(last.sceneId, last.scriptKey, true);
      if (t) return t;
    }
    const n = nextScript(last.sceneId, last.scriptKey);
    if (n) return pack(last.sceneId, n.key, false);
  }
  for (const id of ORDER) {
    if (!open(id)) continue;
    const fresh = scriptList(id).find((x) => !(learn.exposure[x.key] > 0));
    if (fresh) return pack(id, fresh.key, false);
  }
  const first = ORDER.find(open);
  return first ? pack(first, scriptList(first)[0].key, false) : null;
}

/** Bối cảnh sân khấu của một tình huống (dùng cho nền màn chính và màn diễn) */
export function sceneTheme(sceneId: string): StageTheme {
  return SCENE_INFO[sceneId]?.theme ?? 'lounge';
}

export interface HomeOptions {
  onTheme: (theme: StageTheme) => void;
  /** `perform` = Diễn thật (mỗi lượt một lần, tính danh tiếng); không thì là Tập */
  onStart: (sceneId: string, scriptKey: string, perform: boolean) => void;
  /** Nhãn nút đổi nền ("Nền tối" / "Nền sáng") và hàm đổi */
  /** Dòng chú thích nhỏ ở cuối màn (phiên bản và số đo khung nhìn) */
  footnote?: () => string;
  themeLabel: () => string;
  onToggleTheme: () => void;
  /** Mở trang Nhiệm vụ (không còn tab riêng) */
  onQuests: () => void;
  /** Mở "Ôn hôm nay" (tab Luyện tập, mục warmup) */
  onReview: () => void;
}

function lockReason(sc: SceneData, lv: number, rep: { avg: number; n: number }): string | null {
  const lock = lessonLock(sc, lv, rep);
  if (!lock) return null;
  return lock.kind === 'level' ? `Mở ở Lv.${lock.need} · ${levelTitle(lock.need)}` : `Cần danh tiếng ${lock.need.toFixed(1)} sao`;
}

const ICON_MOON = 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z';
const ICON_SUN = 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4';

function stars(n: number): HTMLElement {
  const full = Math.round(Math.max(0, Math.min(3, n)));
  return h('span', { class: 'stars', ariaLabel: `${full} trên 3 sao` }, '★'.repeat(full), h('span', { class: 'off' }, '★'.repeat(3 - full)));
}

/** Dải sọc màu chuẩn sóng truyền hình, dùng làm đường viền trang trí */
const colorBars = () => h('div', { class: 'color-bars', ariaHidden: 'true' });

/** Ngày hôm nay dạng "THỨ TƯ · 02.12" cho dòng trạng thái ở đầu màn chính */
function todayLabel(): string {
  const d = new Date();
  const wd = ['CHỦ NHẬT', 'THỨ HAI', 'THỨ BA', 'THỨ TƯ', 'THỨ NĂM', 'THỨ SÁU', 'THỨ BẢY'][d.getDay()];
  return `${wd} · ${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * Màn chính kiểu phòng điều khiển truyền hình (2026-12-02): dòng ON AIR + ngày, dải chữ chạy với số liệu hôm nay,
 * thẻ "CUE tiếp theo" (bài kế, mục tiêu ngày, chuỗi, nhiệm vụ), thẻ thang nghề, rồi "kịch bản chương trình":
 * mỗi sự kiện một hàng có màu kênh riêng, chạm để mở các bài ngay bên dưới.
 */
export function mountHome(root: HTMLElement, opts: HomeOptions): () => void {
  const ticker = h('div', { class: 'ticker', ariaHidden: 'true' });
  const today = h('section', { class: 'cue' });
  const career = h('section', { class: 'panel career' });
  const list = h('div', { class: 'rundown' });
  const scriptsBox = h('div', { class: 'rd-scripts' });
  let selected: string | null = selectedScene && SCENES[selectedScene] ? selectedScene : null;
  const filters = h('div', { class: 'filters', role: 'group', ariaLabel: 'Lọc theo nhóm sự kiện' });
  const paintFilters = () => {
    clear(filters);
    for (const g of GROUPS) {
      const n = g.id === 'all' ? ORDER.length : g.scenes.filter((id) => SCENES[id]).length;
      filters.append(
        h(
          'button',
          {
            class: 'filter',
            dataset: { g: g.id },
            ariaPressed: String(activeGroup === g.id),
            onclick: () => {
              activeGroup = g.id;
              selected = selectedScene = null;
              opts.onTheme('lounge');
              paintFilters();
              renderList();
            },
          },
          h('span', null, g.label),
          h('b', null, String(n))
        )
      );
    }
  };
  const sync = syncButton();
  // Nút đổi nền: biểu tượng mặt trăng (đang sáng, chạm để sang tối) hoặc mặt trời; nhãn đọc màn hình là "Nền tối"/"Nền sáng"
  const themeBtn = h('button', { class: 'icon-btn theme-btn' });
  const paintThemeBtn = () => {
    const label = opts.themeLabel();
    themeBtn.replaceChildren(svgIcon(/tối/i.test(label) ? ICON_MOON : ICON_SUN));
    themeBtn.setAttribute('aria-label', label);
    themeBtn.title = label;
  };
  paintThemeBtn();
  themeBtn.onclick = () => {
    opts.onToggleTheme();
    paintThemeBtn();
  };

  const screen = h(
    'div',
    { class: 'screen home' },
    ticker,
    h(
      'div',
      { class: 'col' },
      h(
        'header',
        { class: 'home-head' },
        h(
          'div',
          { class: 'home-top' },
          h('span', { class: 'onair lit' }, h('i'), 'ON AIR'),
          h('span', { class: 'tc' }, todayLabel()),
          h('div', { class: 'home-actions' }, sync.el, h('button', { class: 'icon-btn gd-q', ariaLabel: 'Mở hướng dẫn sử dụng', title: 'Hướng dẫn', onclick: () => openGuide() }, '?'), themeBtn)
        ),
        h('h1', { class: 'home-title' }, h('span', null, 'MC Life'), h('em', null, 'English Stage')),
        colorBars()
      ),
      helpStrip('start'),
      today,
      career,
      h('div', { class: 'section-title eyebrow' }, 'Kịch bản chương trình'),
      filters,
      list,
      h('p', { class: 'footnote' }, opts.footnote?.() ?? '')
    )
  );
  root.append(screen);

  function renderCareer() {
    const { charisma, rep, streak, stats } = gameStore.getState().state;
    const need = chaNeed(charisma.lv);
    const pct = charisma.lv >= MAX_LV ? 100 : Math.min(100, (charisma.pts / need) * 100);
    clear(career);
    career.append(
      h(
        'div',
        { class: 'row' },
        h('span', { class: 'lv' }, h('small', null, 'CẤP'), h('b', null, String(charisma.lv))),
        h('div', { class: 'lv-txt' }, h('div', { class: 'title' }, levelTitle(charisma.lv)), h('span', { class: 'meta' }, charisma.lv >= MAX_LV ? 'Cấp cao nhất' : `${charisma.pts} / ${need} điểm lên cấp ${charisma.lv + 1}`))
      ),
      h('div', { class: 'vu', role: 'progressbar', ariaValueNow: String(Math.round(pct)), style: { ['--h' as any]: `${pct}%` } }, h('i')),
      h(
        'div',
        { class: 'stats' },
        h('span', { dataset: { c: 'yellow' } }, h('b', null, fmtRep(rep) === '—' ? '—' : `${fmtRep(rep)}★`), 'Danh tiếng'),
        h('span', { dataset: { c: 'cyan' } }, h('b', null, String(stats.shows)), 'Show đã dẫn'),
        h('span', { dataset: { c: 'orange' } }, h('b', null, String(liveStreak(streak, dayKey(), yesterdayKey()))), 'Ngày liên tiếp')
      )
    );
  }

  function renderToday() {
    const st = gameStore.getState().state;
    const { quests, charisma, rep } = st;
    const streakNow = liveStreak(st.streak, dayKey(), yesterdayKey());
    const tm = todayMinutes();
    const dueReview = reviewCounts(st, realDay(), (id) => Boolean(CHUNKS[id])).total;
    const SEG = 10;
    const lit = Math.round(tm.ratio * SEG);
    const t = continueTarget();
    const questDone = QUESTS.filter((q) => quests.done[q.id]).length;
    clear(today);
    append(today, [
      h(
        'div',
        { class: 'cue-top' },
        h('span', { class: 'cue-k' }, t?.resume ? 'CUE · HỌC TIẾP BÀI ĐANG DỞ' : 'CUE TIẾP THEO'),
        h(
          'button',
          {
            class: 'goal',
            type: 'button',
            title: 'Chạm để đổi mục tiêu phút mỗi ngày',
            ariaLabel: `Hôm nay đã học ${tm.study} trên ${tm.goal} phút. Chạm để đổi mục tiêu.`,
            onclick: () => gameStore.getState().setGoalMin(nextGoal(tm.goal)),
          },
          ...Array.from({ length: SEG }, (_, i) => h('i', { class: i < lit ? 'on' : '' })),
          h('b', null, `${tm.study}/${tm.goal}′`)
        )
      ),
      t ? h('h2', null, t.title) : h('h2', null, 'Chọn một tiết mục bên dưới'),
      t ? h('p', null, t.sceneTitle) : null,
      t
        ? h('button', { class: 'go-live', onclick: () => opts.onStart(t.sceneId, t.scriptKey, false) }, icon('play'), 'Lên sóng')
        : null,
      h(
        'div',
        { class: 'cue-chips' },
        h('span', { class: 'chip-stat', dataset: { c: 'orange' } }, art('warmup', 22), `${streakNow} ngày`),
        h('span', { class: 'chip-stat', dataset: { c: 'cyan' } }, art('talk', 22), `Nói ${tm.speak}′`),
        dueReview > 0
          ? h('button', { class: 'chip-stat', dataset: { c: 'violet' }, onclick: () => opts.onReview() }, art('notebook', 22), h('span', null, `Ôn hôm nay ${dueReview}`), icon('chevron'))
          : null,
        h('button', { class: 'chip-stat', dataset: { c: 'yellow' }, onclick: () => opts.onQuests() }, art('trophy', 22), h('span', null, `Nhiệm vụ ${questDone}/${QUESTS.length}`), icon('chevron'))
      ),
    ]);
    // Dải chữ chạy: số liệu hôm nay, lặp hai lần để chạy liền
    const items = [
      `HÔM NAY ${tm.study}/${tm.goal} PHÚT · NÓI ${tm.speak} PHÚT`,
      `CHUỖI ${streakNow} NGÀY`,
      dueReview > 0 ? `ÔN HÔM NAY ${dueReview} MỤC` : '',
      `CẤP ${charisma.lv} · ${levelTitle(charisma.lv).toUpperCase()}`,
      `NHIỆM VỤ ${questDone}/${QUESTS.length}`,
      `DANH TIẾNG ${fmtRep(rep) === '—' ? 'CHƯA CÓ' : fmtRep(rep) + '★'}`,
      t ? `KẾ TIẾP: ${t.title.toUpperCase()}` : '',
    ].filter(Boolean);
    const run = () => h('span', { class: 'tk-run' }, ...items.flatMap((x) => [h('span', null, x), h('i', null, '◆')]));
    clear(ticker);
    ticker.append(h('span', { class: 'tk-tag' }, 'TRỰC TIẾP'), h('div', { class: 'tk-track' }, run(), run()));
  }

  function renderList() {
    const { charisma, rep, stats, learn } = gameStore.getState().state;
    clear(list);
    clear(scriptsBox);
    const group = GROUPS.find((g) => g.id === activeGroup);
    let no = 0;
    for (const id of ORDER) {
      const sc = SCENES[id];
      if (!sc) continue;
      if (group && group.id !== 'all' && !group.scenes.includes(id)) continue;
      no++;
      const info = SCENE_INFO[id] ?? { kind: 'Tình huống', theme: 'lounge' as StageTheme };
      const locked = lockReason(sc, charisma.lv, rep);
      const open = selected === id;
      const best = stats.bestStars[id] ?? 0;
      const row = h(
        'button',
        {
          class: `rd-row${locked ? ' locked' : ''}${open ? ' open' : ''}`,
          ariaExpanded: String(open),
          dataset: { theme: info.theme, scene: id },
          onclick: () => {
            selected = selectedScene = open ? null : id;
            opts.onTheme(selected ? info.theme : 'lounge');
            renderList();
            if (selected) list.querySelector<HTMLElement>(`[data-scene="${id}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' });
          },
        },
        h('span', { class: 'rd-no' }, String(no).padStart(2, '0')),
        h('span', { class: 'rd-main' }, h('small', null, info.kind), h('b', null, sc.title), h('small', null, locked ?? `${sc.level} · ${scriptList(id).length} bài`)),
        h(
          'span',
          { class: 'rd-side' },
          locked ? h('span', { class: 'rd-tag lock' }, icon('lock'), 'KHOÁ') : h('span', { class: `rd-tag${open ? ' live' : ''}` }, open ? 'ĐANG MỞ' : best > 0 ? 'ĐÃ DIỄN' : 'SẴN SÀNG'),
          stars(best)
        )
      );
      list.append(row);
      if (open && !locked) {
        // Mỗi bài có hai cách chơi. Diễn mở sau khi đã Tập bài đó ít nhất một lần.
        const scripts = scriptList(id);
        scriptsBox.dataset.theme = info.theme;
        scriptsBox.append(h('p', { class: 'hint' }, 'Tập: nói lại thoải mái, có gợi ý. Diễn: mỗi lượt một lần, không gợi ý, tính danh tiếng.'));
        const just = justPlayed?.sceneId === id ? justPlayed : null;
        const justIdx = just ? scripts.findIndex((x) => x.key === just.scriptKey) : -1;
        scripts.forEach((sc, i) => {
          const seen = learn.exposure[sc.key] || 0;
          const isJust = i === justIdx;
          const isNext = justIdx >= 0 && i === justIdx + 1;
          scriptsBox.append(
            h(
              'div',
              { class: `script${isJust ? ' just' : ''}${isNext ? ' next' : ''}${seen > 0 ? ' seen' : ''}`, dataset: { key: sc.key } },
              h('span', { class: 'num' }, isJust ? '✓' : String(i + 1)),
              h(
                'span',
                { class: 'st' },
                isJust ? h('span', { class: 'badge' }, just!.perform ? 'Vừa Diễn' : 'Vừa Tập') : isNext ? h('span', { class: 'badge' }, 'Bài tiếp theo') : null,
                sc.title,
                h('small', null, `${sc.turns.length} lượt · ${seen > 0 ? `đã luyện ${seen} lần` : 'chưa luyện'}`)
              ),
              h(
                'span',
                { class: 'acts' },
                h('button', { class: 'btn quiet', onclick: () => opts.onStart(id, sc.key, false) }, 'Tập'),
                h('button', { class: 'btn live', disabled: seen < 1, title: seen < 1 ? 'Tập bài này một lần trước khi Diễn' : '', onclick: () => opts.onStart(id, sc.key, true) }, 'Diễn')
              )
            )
          );
        });
        list.append(scriptsBox);
      }
    }
    if (no === 0) list.append(h('p', { class: 'empty' }, 'Nhóm này chưa có tiết mục.'));
  }

  const offs = [
    watch((s) => s.state.charisma, renderCareer),
    watch((s) => s.state, renderToday),
    watch((s) => s.state.rep, () => { renderCareer(); renderList(); }, false),
    watch((s) => s.state.stats, () => { renderCareer(); renderList(); }, false),
  ];
  paintFilters();
  renderList();
  if (selected) {
    opts.onTheme(sceneTheme(selected));
    // Quay về sau một bài: cuộn tới bài vừa học trong tiết mục đang mở
    const sceneId = selected;
    requestAnimationFrame(() => {
      const row = justPlayed?.sceneId === sceneId ? scriptsBox.querySelector<HTMLElement>(`[data-key="${CSS.escape(justPlayed.scriptKey)}"]`) : null;
      (row ?? list.querySelector<HTMLElement>(`[data-scene="${sceneId}"]`))?.scrollIntoView({ block: 'center' });
    });
  }

  return () => {
    offs.forEach((off) => off());
    sync.dispose();
    screen.remove();
  };
}
