/** Hiệu ứng thưởng dùng chung (2026-12-02): pháo giấy khi đạt 3 sao, số đếm lên ở màn kết quả. Tắt khi máy đặt giảm chuyển động. */

const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

const COLORS = ['#7b5cfa', '#e5487f', '#f7b64f', '#2fbf71', '#4f9dff', '#ff8a5b'];

/** Bắn khoảng 70 mảnh giấy màu từ giữa phía trên `host`, tự dọn sau 2,6 giây */
export function burstConfetti(host: HTMLElement, count = 70): void {
  if (calm()) return;
  const layer = document.createElement('div');
  layer.className = 'confetti';
  layer.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    const angle = (Math.random() * 140 + 200) * (Math.PI / 180);
    const dist = 160 + Math.random() * 260;
    p.style.setProperty('--dx', `${Math.cos(angle) * dist}px`);
    p.style.setProperty('--dy', `${Math.sin(angle) * dist}px`);
    p.style.setProperty('--rot', `${Math.round(Math.random() * 720 - 360)}deg`);
    p.style.background = COLORS[i % COLORS.length];
    p.style.animationDelay = `${Math.random() * 120}ms`;
    if (i % 3 === 0) p.style.borderRadius = '50%';
    layer.append(p);
  }
  host.append(layer);
  window.setTimeout(() => layer.remove(), 2600);
}

/** Đếm số trong `el` từ 0 lên `to` (định dạng kiểu Việt), giữ tiền tố như "+" */
export function countUp(el: HTMLElement, to: number, prefix = '', ms = 800): void {
  if (!Number.isFinite(to) || to <= 0 || calm()) return;
  const t0 = performance.now();
  const step = (now: number) => {
    const k = Math.min(1, (now - t0) / ms);
    const eased = 1 - Math.pow(1 - k, 3);
    el.textContent = `${prefix}${Math.round(to * eased).toLocaleString('vi-VN')}`;
    if (k < 1 && el.isConnected) requestAnimationFrame(step);
  };
  el.textContent = `${prefix}0`;
  requestAnimationFrame(step);
}
