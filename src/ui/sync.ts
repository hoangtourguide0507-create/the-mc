/**
 * Giao diện đồng bộ nhiều máy: nút ở đầu màn chính (`syncButton`) và bảng kết nối (`openSyncPanel`).
 * Luật gộp ở `core/sync.ts`, gọi GitHub và lịch chạy ở `core/syncService.ts`.
 */
import './wordpick.css';
import './askAi.css';
import './sync.css';
import { h, clear } from './dom';
import { gameStore } from '../core/store';
import { looksLikeToken } from '../core/sync';
import { connectSync, disconnectSync, getSyncToken, onSyncStatus, syncErrorText, syncNow, syncStatus, type SyncStatus } from '../core/syncService';

const TOKEN_URL = 'https://github.com/settings/tokens/new?scopes=gist&description=MC%20Life%20sync';

const hhmm = (t: number) => {
  const d = new Date(t);
  const today = new Date().toDateString() === d.toDateString();
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return today ? time : `${time} ngày ${d.getDate()}/${d.getMonth() + 1}`;
};

function statusText(s: SyncStatus): string {
  switch (s.phase) {
    case 'off':
      return 'Chưa kết nối';
    case 'busy':
      return 'Đang đồng bộ…';
    case 'waiting':
      return 'Có tiến trình mới từ máy khác. Game sẽ cập nhật khi bạn rời bài đang học hoặc chuyển tab.';
    case 'error':
      return s.error;
    default:
      return s.lastAt ? `Đã đồng bộ lúc ${hhmm(s.lastAt)}` : 'Đã kết nối';
  }
}

/** Nút nhỏ ở đầu màn chính: chấm màu cho biết trạng thái, chạm để mở bảng. Trả về nút và hàm huỷ theo dõi. */
export function syncButton(): { el: HTMLButtonElement; dispose: () => void } {
  const dot = h('i', { class: 'sync-dot' });
  const label = h('span', null, 'Đồng bộ');
  const el = h('button', { class: 'link sync-btn', onclick: () => openSyncPanel() }, dot, label) as HTMLButtonElement;
  const dispose = onSyncStatus((s) => {
    dot.dataset.phase = s.phase;
    el.title = statusText(s);
    el.setAttribute('aria-label', `Đồng bộ nhiều máy: ${statusText(s)}`);
  });
  return { el, dispose };
}

let closeCurrent: (() => void) | null = null;

export function openSyncPanel(): void {
  closeCurrent?.();
  const card = h('div', { class: 'wp-card panel sync-card', role: 'dialog', ariaLabel: 'Đồng bộ nhiều máy' });
  const veil = h('div', { class: 'wp-veil' }, card);
  let busy = false;
  let error = '';
  let stop = () => {};

  const close = () => {
    stop();
    closeCurrent = null;
    document.removeEventListener('keydown', onKey);
    veil.remove();
  };
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') close();
  };
  veil.addEventListener('click', (e) => {
    if (e.target === veil) close();
  });
  document.addEventListener('keydown', onKey);
  closeCurrent = close;

  const head = () =>
    h('div', { class: 'wp-head' }, h('div', null, h('div', { class: 'eyebrow' }, 'Nhiều máy, một tiến trình'), h('h2', { class: 'sync-title' }, 'Đồng bộ')), h('button', { class: 'link', onclick: close }, 'Đóng'));

  function renderOff() {
    const input = h('input', { class: 'ask-input', type: 'password', placeholder: 'Dán mã ghp_…', autocomplete: 'off', autocapitalize: 'off' }) as HTMLInputElement;
    const connect = async () => {
      const t = input.value.trim();
      if (!looksLikeToken(t)) {
        error = 'Mã chưa đúng dạng. Mã GitHub bắt đầu bằng ghp_ hoặc github_pat_.';
        return render();
      }
      busy = true;
      error = '';
      render();
      try {
        await connectSync(t);
        gameStore.getState().toast('Đã kết nối. Tiến trình sẽ tự đồng bộ giữa các máy.', 'success');
      } catch (e) {
        error = syncErrorText(e);
      }
      busy = false;
      render();
    };
    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') void connect();
    });
    card.append(
      h('p', null, 'Tiến trình (cấp, sao, sổ từ, tour, nhiệm vụ) tự lưu vào một Gist riêng trên tài khoản GitHub của bạn và tự gộp giữa các máy. Mỗi máy chỉ cần dán mã một lần.'),
      h(
        'ol',
        { class: 'sync-steps' },
        h('li', null, h('a', { href: TOKEN_URL, target: '_blank', rel: 'noopener' }, 'Mở trang tạo mã GitHub'), ' (đã chọn sẵn quyền gist).'),
        h('li', null, 'Ở mục Expiration chọn ', h('b', null, 'No expiration'), ' để khỏi phải dán lại.'),
        h('li', null, 'Bấm ', h('b', null, 'Generate token'), ', sao chép mã bắt đầu bằng ghp_.'),
        h('li', null, 'Dán vào ô dưới và bấm Kết nối.')
      ),
      h('div', { class: 'ask-row' }, input, h('button', { class: 'btn', disabled: busy, onclick: () => void connect() }, busy ? 'Đang kết nối…' : 'Kết nối')),
      error ? h('p', { class: 'ask-err', role: 'alert' }, error) : '',
      h('p', { class: 'ask-note' }, 'Đã kết nối ở máy khác? Mở bảng này trên máy đó, chạm "Sao chép mã cho máy khác" rồi dán vào đây.')
    );
    if (!busy) window.setTimeout(() => input.focus(), 50);
  }

  function renderOn(s: SyncStatus) {
    const copy = async () => {
      const token = getSyncToken();
      try {
        await navigator.clipboard.writeText(token);
        gameStore.getState().toast('Đã sao chép mã. Dán vào bảng Đồng bộ trên máy kia.', 'success');
      } catch {
        // Trình duyệt chặn bộ nhớ tạm: hiện mã để người học tự chọn và sao chép
        error = '';
        const field = h('input', { class: 'ask-input', type: 'text', value: token, readOnly: true }) as HTMLInputElement;
        card.append(field);
        field.select();
      }
    };
    card.append(
      h('p', { class: 'sync-who' }, 'Đã kết nối GitHub ', h('b', null, s.login ? `@${s.login}` : '')),
      h('p', { class: `sync-state ${s.phase}`, role: 'status' }, statusText(s)),
      h(
        'div',
        { class: 'wp-row' },
        h('button', { class: 'btn', disabled: s.phase === 'busy', onclick: () => void syncNow('manual') }, s.phase === 'busy' ? 'Đang đồng bộ…' : 'Đồng bộ ngay'),
        h('button', { class: 'btn quiet', onclick: () => void copy() }, 'Sao chép mã cho máy khác')
      ),
      h('p', { class: 'ask-note' }, 'Game tự đồng bộ khi mở, khi quay lại, khi chuyển tab và vài giây sau mỗi lần tiến độ đổi. Không đồng bộ khoá AI, nền sáng/tối và tốc độ nghe (riêng từng máy).'),
      h('p', { class: 'ask-note' }, 'Giữ mã này như mật khẩu: ai có mã đều đọc và sửa được các Gist của bạn.'),
      h(
        'button',
        {
          class: 'link',
          onclick: (e: Event) => {
            // Chạm hai lần để ngắt, tránh chạm nhầm (không dùng hộp thoại của trình duyệt)
            const b = e.currentTarget as HTMLButtonElement;
            if (b.dataset.armed) return disconnectSync();
            b.dataset.armed = '1';
            b.textContent = 'Chạm lần nữa để ngắt (tiến trình trên máy và GitHub vẫn giữ)';
          },
        },
        'Ngắt kết nối máy này'
      )
    );
  }

  function render(s: SyncStatus = syncStatus()) {
    clear(card);
    card.append(head());
    if (s.phase === 'off' || !getSyncToken()) renderOff();
    else renderOn(s);
  }

  document.body.append(veil);
  // Vẽ lại theo trạng thái, trừ lúc đang gõ mã (để khỏi mất chữ trong ô)
  stop = onSyncStatus((s) => {
    if (busy) return;
    if (s.phase === 'off' && card.querySelector('input[type="password"]')) return;
    render(s);
  });
}
