/**
 * Đi tour Việt Nam (tab Podcast, mục Đi tour Việt Nam): hướng dẫn viên Linh dẫn khách qua từng điểm dừng.
 * Viết tour mới: 6–8 điểm dừng, mỗi điểm 8–16 câu thuyết minh, 2–3 câu khách hỏi, 2–3 câu hỏi nghe hiểu;
 * cả tour 14–16,5 phút ở 140 từ/phút (npm run test:tour kiểm). Giọng: phase `tour` (vai linh, tourist).
 */
import type { Tour } from '../core/tour';
import { TOURS_VN1 } from './tours.vn1';
import { TOURS_VN2 } from './tours.vn2';
import { TOURS_VN3 } from './tours.vn3';
import { TOURS_CN1 } from './tours.cn1';
import { TOURS_CN2 } from './tours.cn2';
import { TOURS_CN3 } from './tours.cn3';
import { TOURS_CN4 } from './tours.cn4';

export const TOURS: Tour[] = [...TOURS_VN1, ...TOURS_VN2, ...TOURS_VN3];

/**
 * Đi tour Trung Quốc (thay cho podcast "Chuyện Trung Quốc", 2026-11-30): hướng dẫn viên Owen (giọng Mỹ) dẫn khách
 * đi bộ từ cổng vào theo lộ trình thật. Mỗi tour 5–7 điểm dừng, 9–11,5 phút. Nội dung theo quy tắc kiểm chứng nguồn.
 */
export const TOURS_CN: Tour[] = [...TOURS_CN1, ...TOURS_CN2, ...TOURS_CN3, ...TOURS_CN4];
