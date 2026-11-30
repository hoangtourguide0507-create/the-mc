/**
 * Khung "Nguồn kiểm chứng" dùng chung cho Podcast và Đi tour (quy tắc 2026-11-30:
 * nội dung phải là thông tin có thật, truyền thuyết phải nói rõ). Gập sẵn, mở ra là danh sách link.
 */
import type { PodSource } from '../core/podcast';
import { h } from './dom';
import './sourceList.css';

export function sourceList(sources: PodSource[]): HTMLElement {
  return h(
    'details',
    { class: 'src-box' },
    h('summary', null, `Nguồn kiểm chứng (${sources.length})`),
    h('p', { class: 'vi' }, 'Chi tiết trong bài đã đối chiếu với các nguồn dưới đây. Chỗ nào là truyền thuyết hay lời đồn, người dẫn đã nói rõ.'),
    h(
      'ul',
      null,
      ...sources.map((s) => h('li', null, h('a', { href: s.url, target: '_blank', rel: 'noopener noreferrer' }, s.title)))
    )
  );
}
