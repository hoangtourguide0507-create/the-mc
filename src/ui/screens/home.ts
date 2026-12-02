/**
 * Màn chính: thang nghề + danh sách tình huống. Không còn thành phố, đồng hồ, năng lượng, tiền, shop.
 * Khoá tình huống chỉ theo cấp MC (reqLv) và danh tiếng (minRep).
 */
import { chaNeed, fmtRep, levelTitle, MAX_LV } from '../../core/career';
import { lessonLock } from '../../core/lesson';
import { gameStore } from '../../core/store';
import { SCENES, scriptList } from '../../data/content';
import { EVENT_UI } from '../../data/events';
import { watch } from '../../engine/watch';
import type { StageTheme } from '../../scenes/StageBackdrop';
import type { SceneData } from '../../types/game';
import { clear, h, svgIcon } from '../dom';
import { helpStrip, openGuide } from '../guide';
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

export function markJustPlayed(sceneId: string, scriptKey: string, perform: boolean): void {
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
}

function lockReason(sc: SceneData, lv: number, rep: { avg: number; n: number }): string | null {
  const lock = lessonLock(sc, lv, rep);
  if (!lock) return null;
  return lock.kind === 'level' ? `Mở ở Lv.${lock.need} · ${levelTitle(lock.need)}` : `Cần danh tiếng ${lock.need.toFixed(1)} sao`;
}

/** Bỏ giờ diễn ở đầu mô tả ("18:30 · ..."): bản mới không còn đồng hồ trong ngày */
function plainSub(sub: string): string {
  return sub.replace(/^\s*\d{1,2}:\d{2}(\s*[–-]\s*\d{1,2}:\d{2})?\s*·\s*/, '');
}

const ICON_MIC = 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3M9 21h6';
const ICON_MOON = 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z';
const ICON_SUN = 'M12 7a5 5 0 1 0 0 10 5 5 0 0 0 0-10zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4';

function stars(n: number): HTMLElement {
  const full = Math.round(Math.max(0, Math.min(3, n)));
  return h('span', { class: 'stars', ariaLabel: `${full} trên 3 sao` }, '★'.repeat(full), h('span', { class: 'off' }, '★'.repeat(3 - full)));
}

export function mountHome(root: HTMLElement, opts: HomeOptions): () => void {
  const career = h('section', { class: 'panel career hero' });
  // Hàng poster vuốt ngang; danh sách bài của poster đang chọn nằm bên dưới
  const list = h('div', { class: 'posters' });
  const scriptsBox = h('div', { class: 'col', style: { gap: '12px' } });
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
            ariaPressed: String(activeGroup === g.id),
            onclick: () => {
              activeGroup = g.id;
              selected = selectedScene = null;
              opts.onTheme('lounge');
              paintFilters();
              renderList();
            },
          },
          `${g.label} · ${n}`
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
    { class: 'screen' },
    h(
      'div',
      { class: 'col' },
      h(
        'header',
        { class: 'home-head' },
        h(
          'div',
          { class: 'home-top' },
          h('span', { class: 'home-mark' }, svgIcon(ICON_MIC)),
          h('div', { class: 'home-actions' }, sync.el, h('button', { class: 'icon-btn gd-q', ariaLabel: 'Mở hướng dẫn sử dụng', title: 'Hướng dẫn', onclick: () => openGuide() }, '?'), themeBtn)
        ),
        h('div', { class: 'eyebrow' }, 'Tiếng Anh sân khấu'),
        h('h1', { class: 'home-title' }, 'MC Life ', h('em', null, 'English Stage'))
      ),
      helpStrip('start'),
      h('div', { class: 'spacer-hero' }),
      career,
      h('div', { class: 'section-title eyebrow' }, 'Tình huống'),
      filters,
      list,
      scriptsBox,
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
      h('div', { class: 'row' }, h('span', { class: 'lv' }, `CẤP ${charisma.lv} / ${MAX_LV}`), h('span', { class: 'meta' }, charisma.lv >= MAX_LV ? 'Cấp cao nhất' : `${charisma.pts} / ${need} điểm`)),
      h('div', { class: 'title' }, levelTitle(charisma.lv)),
      h('div', { class: 'bar', role: 'progressbar', ariaValueNow: String(Math.round(pct)) }, h('i', { style: { width: `${pct}%` } })),
      h(
        'div',
        { class: 'meta stats' },
        h('span', null, h('b', null, fmtRep(rep) === '—' ? '—' : `${fmtRep(rep)}★`), 'Danh tiếng'),
        h('span', null, h('b', null, String(stats.shows)), 'Show đã dẫn'),
        h('span', null, h('b', null, `${streak.count}🔥`), 'Chuỗi ngày')
      )
    );
  }

  function renderList() {
    const { charisma, rep, stats, learn } = gameStore.getState().state;
    clear(list);
    clear(scriptsBox);
    const group = GROUPS.find((g) => g.id === activeGroup);
    for (const id of ORDER) {
      const sc = SCENES[id];
      if (!sc) continue;
      if (group && group.id !== 'all' && !group.scenes.includes(id)) continue;
      const info = SCENE_INFO[id] ?? { kind: 'Tình huống', theme: 'lounge' as StageTheme };
      const locked = lockReason(sc, charisma.lv, rep);
      const open = selected === id;
      const card = h(
        'button',
        {
          class: `poster${locked ? ' locked' : ''}`,
          ariaPressed: String(open),
          dataset: { theme: info.theme, scene: id },
          onclick: () => {
            selected = selectedScene = open ? null : id;
            opts.onTheme(selected ? info.theme : 'lounge');
            const keep = list.scrollLeft;
            renderList();
            list.scrollLeft = keep;
            if (selected) scriptsBox.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
          },
        },
        h('span', { class: 'tag' }, info.kind),
        h('span', { class: 'name' }, sc.title),
        h('span', { class: 'sub' }, plainSub(sc.sub)),
        h('span', { class: 'foot' }, stars(stats.bestStars[id] ?? 0), h('span', null, locked ?? `${sc.level} · ${scriptList(id).length} bài`))
      );
      list.append(card);
      if (open && !locked) {
        // Mỗi bài có hai cách chơi. Diễn mở sau khi đã Tập bài đó ít nhất một lần.
        const scripts = scriptList(id);
        const box = h('div', { class: 'panel scripts' });
        box.append(h('p', { class: 'hint' }, 'Tập: nói lại thoải mái, có gợi ý. Diễn: mỗi lượt một lần, không gợi ý, tính danh tiếng.'));
        const just = justPlayed?.sceneId === id ? justPlayed : null;
        const justIdx = just ? scripts.findIndex((x) => x.key === just.scriptKey) : -1;
        scripts.forEach((sc, i) => {
          const seen = learn.exposure[sc.key] || 0;
          const isJust = i === justIdx;
          const isNext = justIdx >= 0 && i === justIdx + 1;
          box.append(
            h(
              'div',
              { class: `script${isJust ? ' just' : ''}${isNext ? ' next' : ''}`, dataset: { key: sc.key } },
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
                h('button', { class: 'btn', disabled: seen < 1, title: seen < 1 ? 'Tập bài này một lần trước khi Diễn' : '', onclick: () => opts.onStart(id, sc.key, true) }, 'Diễn')
              )
            )
          );
        });
        scriptsBox.append(box);
      }
    }
    if (!selected) scriptsBox.append(h('p', { class: 'empty' }, 'Chạm một poster để xem các bài của sự kiện đó.'));
  }

  const offs = [
    watch((s) => s.state.charisma, renderCareer),
    watch((s) => s.state.rep, () => { renderCareer(); renderList(); }, false),
    watch((s) => s.state.stats, () => { renderCareer(); renderList(); }, false),
  ];
  paintFilters();
  renderList();
  if (selected) {
    opts.onTheme(sceneTheme(selected));
    // Quay về sau một bài: đưa poster vào giữa hàng và cuộn tới bài vừa học
    const sceneId = selected;
    requestAnimationFrame(() => {
      const card = list.querySelector<HTMLElement>(`[data-scene="${sceneId}"]`);
      if (card) list.scrollLeft = Math.max(0, card.offsetLeft - (list.clientWidth - card.offsetWidth) / 2);
      const row = justPlayed?.sceneId === sceneId ? scriptsBox.querySelector<HTMLElement>(`[data-key="${CSS.escape(justPlayed.scriptKey)}"]`) : null;
      (row ?? scriptsBox).scrollIntoView({ block: 'center' });
    });
  }

  return () => {
    offs.forEach((off) => off());
    sync.dispose();
    screen.remove();
  };
}
