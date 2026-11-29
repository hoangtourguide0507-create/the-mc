/**
 * Hàng chọn tốc độ nghe (Thường / Chậm / Rất chậm) dùng chung cho Podcast và Đi tour.
 * Lựa chọn lưu ở localStorage['mclife.listen.speed']; vẫn đọc nút "Chậm" cũ (mclife.podcast.slow).
 */
import { LISTEN_SPEEDS, parseSpeed, speedRate, type ListenSpeed } from '../core/podcast';
import { h } from './dom';
import './speedPicker.css';

const SPEED_KEY = 'mclife.listen.speed';
const LEGACY_SLOW_KEY = 'mclife.podcast.slow';

export function loadSpeed(): ListenSpeed {
  try {
    return parseSpeed(localStorage.getItem(SPEED_KEY), localStorage.getItem(LEGACY_SLOW_KEY));
  } catch {
    return 'normal';
  }
}

function saveSpeed(id: ListenSpeed) {
  try {
    localStorage.setItem(SPEED_KEY, id);
  } catch {
    // không lưu được thì thôi
  }
}

export interface SpeedPicker {
  el: HTMLElement;
  /** Tốc độ đang chọn */
  speed(): ListenSpeed;
  /** Hệ số phát cho Voice.speak({ rate }) */
  rate(): number;
}

export function speedPicker(onChange?: (id: ListenSpeed) => void): SpeedPicker {
  let current = loadSpeed();
  const btns = LISTEN_SPEEDS.map((s) =>
    h(
      'button',
      {
        class: 'sp-btn',
        type: 'button',
        ariaPressed: String(s.id === current),
        onclick: () => {
          current = s.id;
          saveSpeed(current);
          btns.forEach((b, i) => b.setAttribute('aria-pressed', String(LISTEN_SPEEDS[i].id === current)));
          onChange?.(current);
        },
      },
      s.label,
      s.rate !== 1 ? h('small', null, `${String(s.rate).replace('.', ',')}×`) : null
    )
  );
  const el = h('div', { class: 'sp-row', role: 'group', ariaLabel: 'Tốc độ nghe' }, h('span', { class: 'sp-label' }, 'Tốc độ'), ...btns);
  return { el, speed: () => current, rate: () => speedRate(current) };
}
