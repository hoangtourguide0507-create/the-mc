/** 12 chủ đề đời thường của nhánh "Đời sống" (Nghe rồi kể lại, Hỏi đáp nhanh). Luật ở core/life.ts. */
import type { LifeTopic } from '../../core/life';

export const LIFE_TOPICS: LifeTopic[] = [
  { id: 'food', title: 'Ăn uống' },
  { id: 'health', title: 'Sức khoẻ' },
  { id: 'travel', title: 'Du lịch' },
  { id: 'shopping', title: 'Mua sắm' },
  { id: 'service', title: 'Gọi dịch vụ' },
  { id: 'home', title: 'Nhà ở' },
  { id: 'job', title: 'Xin việc' },
  { id: 'work', title: 'Công sở' },
  { id: 'friends', title: 'Bạn bè' },
  { id: 'weekend', title: 'Cuối tuần' },
  { id: 'opinion', title: 'Quan điểm' },
  { id: 'problem', title: 'Phàn nàn' },
];

export const topicTitle = (id: string) => LIFE_TOPICS.find((t) => t.id === id)?.title ?? id;
