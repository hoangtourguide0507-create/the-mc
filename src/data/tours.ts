/**
 * Đi tour Việt Nam (tab Podcast, mục Đi tour Việt Nam): hướng dẫn viên Linh dẫn khách qua từng điểm dừng.
 * Viết tour mới: 6–8 điểm dừng, mỗi điểm 8–16 câu thuyết minh, 2–3 câu khách hỏi, 2–3 câu hỏi nghe hiểu;
 * cả tour 14–16,5 phút ở 140 từ/phút (npm run test:tour kiểm). Giọng: phase `tour` (vai linh, tourist).
 */
import type { Tour } from '../core/tour';
import { TOURS_VN1 } from './tours.vn1';
import { TOURS_VN2 } from './tours.vn2';
import { TOURS_VN3 } from './tours.vn3';

export const TOURS: Tour[] = [...TOURS_VN1, ...TOURS_VN2, ...TOURS_VN3];
