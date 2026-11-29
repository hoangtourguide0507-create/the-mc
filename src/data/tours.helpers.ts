/** Hàm viết tắt cho nội dung Đi tour: g(...) là một câu của hướng dẫn viên, ask(...) là một câu khách hỏi kèm câu trả lời. */
import type { TourAsk, TourLine } from '../core/tour';

export const g = (en: string, vi: string): TourLine => ({ en, vi });

export const ask = (q: string, qVi: string, keys: string[][], ...a: TourLine[]): TourAsk => ({ q, qVi, keys, a });
