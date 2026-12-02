/**
 * Bộ icon của giao diện (2026-12-02).
 * - Icon nét (path SVG 24×24, màu theo `currentColor`) cho nút nhỏ: thanh tab, thanh mic, nút quay lại.
 * - Icon 3D (Fluent Emoji 3D của Microsoft, giấy phép MIT, xem public/img/icons/CREDITS.md) cho ô lớn:
 *   ô Luyện tập, ô Đi tour, thẻ Hôm nay, màn kết quả. Ảnh WebP 128px, tổng khoảng 100 KB.
 */
import { h, svgIcon } from './dom';

export const ICON = {
  stage: 'M3 20h18M5 20V10l7-6 7 6v10M9 20v-5h6v5',
  train: 'M6 6v12M18 6v12M3 9v6M21 9v6M6 12h12',
  map: 'M9 4 3 6v14l6-2 6 2 6-2V4l-6 2zM9 4v14M15 6v14',
  book: 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11',
  play: 'M8 5v14l11-7z',
  mic: 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3M9 21h6',
  stop: 'M8 8h8v8H8z',
  volume: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  slow: 'M3 16h16a2 2 0 0 0 0-4h-1M5 16c0-4 2.7-7 6-7s6 3 6 7M7 16l-1 3M14 16l1 3M11 9v7',
  next: 'M5 12h14M13 6l6 6-6 6',
  finish: 'M5 21V4M5 4h11l-2 4 2 4H5',
  more: 'M6 12h.01M12 12h.01M18 12h.01',
  keyboard: 'M3 7h18v10H3zM7 11h.01M11 11h.01M15 11h.01M8 14h8',
  skip: 'M5 5l8 7-8 7zM17 5v14',
  back: 'M15 5l-7 7 7 7',
  chevron: 'M9 5l7 7-7 7',
  close: 'M6 6l12 12M18 6 6 18',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12zM12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  translate: 'M4 5h8M8 3v2M5.5 5c1 3.5 3.5 6 6.5 7M10.5 5c-1 3.5-3.5 6-6.5 7M13 21l4-10 4 10M14.5 17h5',
  lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
} as const;

export type IconName = keyof typeof ICON;

export function icon(name: IconName): SVGSVGElement {
  const svg = svgIcon(ICON[name]);
  svg.classList.add('ic-svg');
  return svg;
}

/** Tên ảnh 3D trong public/img/icons/ */
export type ArtName =
  | 'warmup' | 'pron' | 'rhythm' | 'quick' | 'talk' | 'long' | 'interp' | 'register' | 'cando'
  | 'tourcn' | 'tourvn' | 'trophy' | 'star' | 'party' | 'studio' | 'notebook' | 'clapper'
  | 'target' | 'calendar' | 'headphone' | 'compass';

/** Ảnh icon 3D; trang trí nên alt rỗng, phần chữ bên cạnh mang nghĩa */
export function art(name: ArtName, size = 48): HTMLImageElement {
  return h('img', {
    class: 'art',
    src: `${import.meta.env.BASE_URL}img/icons/${name}.webp`,
    alt: '',
    width: size,
    height: size,
    decoding: 'async',
    loading: 'lazy',
    draggable: false,
  }) as HTMLImageElement;
}
