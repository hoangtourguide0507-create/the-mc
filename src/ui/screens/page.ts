/**
 * Khung chung của các tab ngoài màn chính: tiêu đề và vùng nội dung.
 * Tab có nhiều mục (Luyện tập, Đi tour) mở bằng **lưới ô** (2026-12-02): mỗi mục một ô có icon 3D, màu theo nhóm
 * và một dòng mô tả; chạm ô thì mở mục, nút quay lại về lưới. Tab một mục (Sổ tay, Nhiệm vụ) mở thẳng nội dung.
 */
import { append, clear, h } from '../dom';
import { helpStrip } from '../guide';
import { art, icon, type ArtName } from '../icons';

/** Màu nhóm ô (khớp `.tile[data-hue]` trong base.css) */
export type TileHue = 'violet' | 'coral' | 'teal' | 'amber' | 'rose' | 'sky';

export interface Section {
  id: string;
  label: string;
  mount: (root: HTMLElement) => () => void;
  /** Id bài hướng dẫn (src/data/guide.ts) hiện thành gợi ý tại chỗ ở đầu mục. Mặc định là id của mục. */
  help?: string;
  /** Ô trong lưới: icon 3D, một dòng mô tả, nhóm (id trong `PageOptions.groups`) */
  art?: ArtName;
  desc?: string;
  group?: string;
  /** Ô rộng hết hàng (mục nên làm đầu tiên, ví dụ Khởi động) */
  wide?: boolean;
}

export interface PageOptions {
  key: string;
  eyebrow: string;
  title: string;
  sections: Section[];
  /** Có thì tab mở bằng lưới ô theo nhóm */
  groups?: { id: string; label: string; hue: TileHue }[];
  /** Nút quay lại ở đầu trang (trang không có tab riêng, ví dụ Nhiệm vụ) */
  back?: { label: string; go: () => void };
}

const lastSection: Record<string, string> = {};

/** Chọn trước mục sẽ mở ở lần vào tab tiếp theo (dùng cho nút "Thử ngay" của Hướng dẫn). */
export function setPageSection(key: string, id: string): void {
  lastSection[key] = id;
}

/** Quên mục đang mở: lần vào tab sau hiện lưới ô (chạm lại tab đang mở). */
export function resetPageSection(key: string): void {
  delete lastSection[key];
}

export function mountPage(root: HTMLElement, opts: PageOptions): () => void {
  const grid = Boolean(opts.groups && opts.sections.length > 1);
  const body = h('div', { class: 'page-body' });
  const head = h('header', { class: 'brand page-head' });
  const screen = h('div', { class: 'screen page' }, h('div', { class: 'col' }, head, body));
  let off: (() => void) | null = null;
  const remembered = lastSection[opts.key];
  let current: string | null = remembered && opts.sections.some((s) => s.id === remembered) ? remembered : grid ? null : opts.sections[0].id;

  const backBtn = (label: string, go: () => void) =>
    h('button', { class: 'icon-btn back-btn', ariaLabel: label, title: label, onclick: go }, icon('back'));

  const paintHead = (sec: Section | null) => {
    clear(head);
    if (sec && grid) {
      append(head, [
        backBtn(`Về ${opts.title}`, () => show(null)),
        h('div', { class: 'head-txt' }, h('div', { class: 'eyebrow' }, opts.title), h('h1', null, sec.label)),
        sec.art ? art(sec.art, 52) : null,
      ]);
    } else {
      append(head, [
        opts.back ? backBtn(opts.back.label, opts.back.go) : null,
        h('div', { class: 'head-txt' }, h('div', { class: 'eyebrow' }, opts.eyebrow), h('h1', null, opts.title)),
      ]);
    }
  };

  const tiles = () => {
    const wrap = h('div', { class: 'tiles-wrap' });
    for (const g of opts.groups ?? []) {
      const members = opts.sections.filter((s) => s.group === g.id);
      if (members.length === 0) continue;
      wrap.append(
        h('div', { class: 'section-title eyebrow' }, g.label),
        h(
          'div',
          { class: 'tiles' },
          ...members.map((s, i) =>
            h(
              'button',
              { class: `tile${s.wide ? ' wide' : ''}`, dataset: { hue: g.hue, id: s.id }, style: { animationDelay: `${i * 40}ms` }, onclick: () => show(s.id) },
              s.art ? art(s.art, s.wide ? 64 : 56) : null,
              h('span', { class: 'tile-txt' }, h('b', null, s.label), s.desc ? h('small', null, s.desc) : null),
              h('span', { class: 'tile-go' }, icon('chevron'))
            )
          )
        )
      );
    }
    return wrap;
  };

  const show = (id: string | null) => {
    off?.();
    off = null;
    current = id;
    if (id) lastSection[opts.key] = id;
    else delete lastSection[opts.key];
    clear(body);
    const sec = id ? opts.sections.find((s) => s.id === id) ?? null : null;
    paintHead(sec);
    screen.scrollTop = 0;
    if (!sec) {
      body.append(tiles());
      return;
    }
    const strip = helpStrip(sec.help ?? sec.id);
    if (strip) body.append(strip);
    // Mục dựng trong khung riêng, để không đụng tới gợi ý phía trên
    const inner = h('div', { class: 'page-body' });
    body.append(inner);
    off = sec.mount(inner);
  };

  root.append(screen);
  show(current);

  return () => {
    off?.();
    screen.remove();
  };
}
