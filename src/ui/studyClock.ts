// Đồng hồ học: đo thời gian đang học và thời gian mở mic, ghi vào store (core/studytime.ts).
// "Đang học" = có tương tác (chạm, gõ) hoặc đang nghe giọng mẫu / đang mở mic. Rời máy quá
// ACTIVE_GAP_S giây hoặc ẩn ứng dụng thì ngắt quãng, không tính phần nghỉ.
import { AudioBus } from '../audio/audioSystem';
import { activeGap, MAX_LISTEN_S } from '../core/studytime';
import { gameStore } from '../core/store';

/** Khi đang phát giọng hoặc đang mở mic, cứ chừng này mili giây tính một lần tương tác. */
const AUDIO_PING_MS = 10_000;
/** Ghi số liệu vào store mỗi chừng này mili giây. */
const FLUSH_MS = 20_000;

let activePing: (() => void) | null = null;

/** Báo đồng hồ học là người học đang học (dùng cho màn chạy rảnh tay, không có chạm). */
export function markActive(): void {
  activePing?.();
}

export function startStudyClock(): () => void {
  let last: number | null = null;
  let study = 0;
  let speak = 0;
  let listenFrom: number | null = null;
  let audioTimer = 0;

  const ping = () => {
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    const now = Date.now();
    study += activeGap(last, now);
    last = now;
  };

  const flush = () => {
    if (listenFrom !== null) {
      // Đang mở mic: ghi phần đã nói, tính tiếp từ bây giờ
      const now = Date.now();
      speak += Math.min(MAX_LISTEN_S, (now - listenFrom) / 1000);
      listenFrom = now;
    }
    if (study >= 1 || speak >= 1) {
      gameStore.getState().addStudyTime(study, speak);
      study = 0;
      speak = 0;
    }
  };

  const onAudio = (st: string) => {
    ping();
    if (st === 'listening' && listenFrom === null) listenFrom = Date.now();
    if (st !== 'listening' && listenFrom !== null) {
      speak += Math.min(MAX_LISTEN_S, (Date.now() - listenFrom) / 1000);
      listenFrom = null;
    }
    window.clearInterval(audioTimer);
    if (st === 'speaking' || st === 'listening') audioTimer = window.setInterval(ping, AUDIO_PING_MS);
  };

  const onVisibility = () => {
    if (document.visibilityState === 'hidden') {
      flush();
      last = null;
    } else ping();
  };

  const opts: AddEventListenerOptions = { capture: true, passive: true };
  document.addEventListener('pointerdown', ping, opts);
  document.addEventListener('keydown', ping, opts);
  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', flush);
  const offAudio = AudioBus.subscribe(onAudio);
  const flushTimer = window.setInterval(flush, FLUSH_MS);
  activePing = ping;
  ping();

  return () => {
    activePing = null;
    flush();
    document.removeEventListener('pointerdown', ping, opts);
    document.removeEventListener('keydown', ping, opts);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', flush);
    offAudio();
    window.clearInterval(flushTimer);
    window.clearInterval(audioTimer);
  };
}
