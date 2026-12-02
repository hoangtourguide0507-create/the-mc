/**
 * Điểm vào của bản three.js thuần (không React).
 * 3D chỉ làm nền: một sân khấu tối đổi bối cảnh theo tình huống; nội dung học là HTML phủ lên.
 */
import './ui/base.css';
import { SpeechEngine, Voice } from './audio/audioSystem';
import { gameStore, hydrateState } from './core/store';
import { Engine } from './engine/Engine';
import { LiveStage } from './scenes/LiveStage';
import { StageBackdrop, type StageTheme } from './scenes/StageBackdrop';
import { h } from './ui/dom';
import { watch } from './engine/watch';
import { markJustPlayed, mountHome, nextScript, sceneTheme } from './ui/screens/home';
import { SCENES } from './data/content';
import { mountLesson } from './ui/screens/lesson';
import { mountNotebook } from './ui/screens/notebook';
import { setPageSection, mountPage } from './ui/screens/page';
import { closeGuide, setGuideNavigator } from './ui/guide';
import { mountQuests } from './ui/screens/quests';
import { mountCando } from './ui/screens/training/cando';
import { mountPronunciation } from './ui/screens/training/pronunciation';
import { mountQuickchat } from './ui/screens/training/quickchat';
import { mountRhythm } from './ui/screens/training/rhythm';
import { mountTalk } from './ui/screens/training/talk';
import { mountLongTurn } from './ui/screens/training/longturn';
import { mountInterpret, mountRegister } from './ui/screens/training/interpret';
import { mountWarmup } from './ui/screens/training/warmup';
import { mountTour, mountTourCn } from './ui/screens/training/tour';
import { initSync, syncNow } from './core/syncService';

const canvas = document.getElementById('stage3d') as HTMLCanvasElement;
const ui = document.getElementById('ui') as HTMLDivElement;

/* ---------- Nền sáng là mặc định; người học có thể đổi sang nền tối ---------- */
type UiTheme = 'light' | 'dark';
const THEME_KEY = 'mclife.ui.theme';
let uiTheme: UiTheme = 'light';
try {
  if (localStorage.getItem(THEME_KEY) === 'dark') uiTheme = 'dark';
} catch {
  // chế độ riêng tư: dùng mặc định
}
document.documentElement.dataset.theme = uiTheme;
document.querySelector('meta[name="theme-color"]')?.setAttribute('content', uiTheme === 'light' ? '#F4F2F9' : '#110F1A');

/* ---------- iOS (web app ở Màn hình chính): vùng hiển thị bị hụt đúng bằng thanh trạng thái ----------
 * Với thanh trạng thái trong suốt, iOS báo chiều cao cửa sổ thấp hơn màn hình thật, để lại một dải trống ở đáy.
 * Khi phát hiện đúng tình huống đó thì đặt chiều cao ứng dụng bằng chiều cao màn hình. */
/** Số đo khung nhìn, hiện ở cuối màn chính để chẩn đoán lỗi bố cục trên máy thật */
export const viewportInfo = { text: '' };
function fitAppHeight() {
  const root = document.documentElement;
  const standalone = (navigator as { standalone?: boolean }).standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  const portrait = window.innerHeight >= window.innerWidth;
  const full = portrait ? Math.max(window.screen.height, window.screen.width) : Math.min(window.screen.height, window.screen.width);
  const gap = full - window.innerHeight;
  // Web app toàn màn hình không có thanh công cụ nào, nên mọi khoảng hụt so với màn hình đều là lỗi đo của iOS
  const fix = standalone && gap >= 1 && gap <= 140;
  if (fix) root.style.setProperty('--app-h', `${full}px`);
  else root.style.removeProperty('--app-h');
  viewportInfo.text = `Bản ${__APP_BUILD__} · màn ${window.screen.width}×${window.screen.height} · cửa sổ ${window.innerWidth}×${window.innerHeight} · ${standalone ? 'web app' : 'trình duyệt'}${fix ? ' · đã bù ' + gap : ''}`;
}
fitAppHeight();
window.addEventListener('resize', fitAppHeight);
window.addEventListener('orientationchange', fitAppHeight);

const engine = new Engine(canvas);
const backdrop = new StageBackdrop('lounge', uiTheme);
engine.register('backdrop', () => backdrop);
// Sân khấu của màn diễn chỉ dựng khi vào bài đầu tiên
let live: LiveStage | null = null;
void engine.show('backdrop');
engine.start();

function setUiTheme(next: UiTheme) {
  uiTheme = next;
  document.documentElement.dataset.theme = next;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next === 'light' ? '#F4F2F9' : '#110F1A');
  backdrop.setMode(next);
  live?.setMode(next);
  try {
    localStorage.setItem(THEME_KEY, next);
  } catch {
    // bỏ qua
  }
}

/* ---------- Vòng đời trang ---------- */
function onHide() {
  gameStore.getState().saveNow();
  Voice.stop();
  SpeechEngine.abort();
}
window.addEventListener('pagehide', onHide);

/* ---------- Tự lấy bản mới ----------
 * Web app ghim ở Màn hình chính thường mở lại trang cũ còn trong bộ nhớ. Mỗi lần quay lại ứng dụng,
 * so tên file JS của bản đang chạy với bản trên máy chủ; khác nhau và không đang trong bài thì tải lại. */
async function refreshIfStale() {
  if (!import.meta.env.PROD || gameStore.getState().activeSceneId) return;
  try {
    const mine = /assets\/index-[\w-]+\.js/.exec(document.querySelector<HTMLScriptElement>('script[type="module"]')?.src ?? '')?.[0];
    const html = await (await fetch(`${window.location.pathname}?t=${Date.now()}`, { cache: 'no-store' })).text();
    const latest = /assets\/index-[\w-]+\.js/.exec(html)?.[0];
    if (mine && latest && mine !== latest && !gameStore.getState().activeSceneId) window.location.reload();
  } catch {
    // mất mạng: giữ bản đang chạy
  }
}
void refreshIfStale();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') return onHide();
  void refreshIfStale();
  if (!gameStore.getState().activeSceneId) gameStore.getState().rollLessonDay();
});
gameStore.getState().rollLessonDay();

/* ---------- Thông báo: hiện toast mới nhất của store ---------- */
const toast = h('div', { class: 'panel toast', role: 'status' });
let toastTimer = 0;
function say(msg: string, ms = 2600) {
  toast.textContent = msg;
  toast.classList.add('on');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('on'), ms);
}
watch(
  (s) => s.toasts,
  (list) => {
    const last = list[list.length - 1];
    if (last) say(last.msg);
  },
  false
);

/* ---------- Điều hướng: màn chính ⇄ màn bài học ---------- */
const icon = (d: string) => {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', d);
  svg.append(p);
  return svg;
};
const tabs: [string, string][] = [
  ['Sân khấu', 'M4 20h16M6 20V9l6-5 6 5v11M10 20v-5h4v5'],
  ['Luyện tập', 'M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3'],
  ['Đi tour', 'M4 15v-3a8 8 0 0 1 16 0v3M4 15a2 2 0 0 1 2-2h1v7H6a2 2 0 0 1-2-2zM20 15a2 2 0 0 0-2-2h-1v7h1a2 2 0 0 0 2-2z'],
  ['Sổ tay', 'M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3zM5 17a3 3 0 0 1 3-3h11'],
  ['Nhiệm vụ', 'M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.5 6.7 19.4l1.2-6L3.4 9.3l6-.7z'],
];
type TabId = 'home' | 'train' | 'listen' | 'notebook' | 'quests';
const TAB_IDS: TabId[] = ['home', 'train', 'listen', 'notebook', 'quests'];
const tabButtons = tabs.map(([label, d], i) => h('button', { class: 'tab', onclick: () => showTab(TAB_IDS[i]) }, icon(d), label));
const tabbar = h('nav', { class: 'panel tabbar' }, ...tabButtons);

let unmount: (() => void) | null = null;
let currentTab: TabId = 'home';

/** Dừng mọi âm thanh và lượt thu khi rời một màn */
function quiet() {
  Voice.stop();
  SpeechEngine.abort();
}

// Nút "Thử ngay" trong Hướng dẫn: chọn sẵn mục rồi chuyển tab
setGuideNavigator((target) => {
  if (target.section) setPageSection(target.tab, target.section);
  showTab(target.tab);
});

function showTab(tab: TabId, fromSync = false) {
  currentTab = tab;
  closeGuide();
  quiet();
  unmount?.();
  tabbar.style.display = '';
  tabButtons.forEach((b, i) => (TAB_IDS[i] === tab ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
  void engine.show('backdrop');
  backdrop.setTheme('lounge');
  // Màn chính cho thấy sân khấu; các tab đọc nhiều thì làm dịu nền
  backdrop.setCalm(tab === 'home' ? 1 : 0.45);
  if (tab === 'home') {
    unmount = mountHome(ui, {
      onTheme: (theme: StageTheme) => backdrop.setTheme(theme),
      onStart: (sceneId, scriptKey, perform) => showLesson(sceneId, scriptKey, perform),
      footnote: () => viewportInfo.text,
      themeLabel: () => (uiTheme === 'light' ? 'Nền tối' : 'Nền sáng'),
      onToggleTheme: () => setUiTheme(uiTheme === 'light' ? 'dark' : 'light'),
    });
  } else if (tab === 'train') {
    unmount = mountPage(ui, {
      key: 'train',
      eyebrow: 'Phòng luyện',
      title: 'Luyện tập',
      sections: [
        { id: 'warmup', label: 'Khởi động', mount: mountWarmup },
        { id: 'pron', label: 'Phát âm', mount: mountPronunciation },
        { id: 'rhythm', label: 'Nhịp', mount: mountRhythm },
        { id: 'quick', label: 'Phản xạ nhanh', mount: mountQuickchat },
        { id: 'talk', label: 'Trò chuyện', mount: mountTalk },
        { id: 'long', label: 'Nói dài', mount: mountLongTurn },
        { id: 'interp', label: 'Dịch', mount: mountInterpret },
        { id: 'register', label: 'Văn phong', mount: mountRegister },
        { id: 'cando', label: 'Năng lực', mount: mountCando },
      ],
    });
  } else if (tab === 'listen') {
    // Đi tour là một phần riêng, mở ngay từ đầu (không theo cấp)
    unmount = mountPage(ui, {
      key: 'listen',
      eyebrow: 'Nghe và khám phá',
      title: 'Đi tour du lịch',
      sections: [
        { id: 'tour-cn', label: 'Trung Quốc', mount: mountTourCn },
        { id: 'tour', label: 'Việt Nam', mount: mountTour },
      ],
    });
  } else if (tab === 'notebook') {
    unmount = mountPage(ui, { key: 'notebook', eyebrow: 'Ôn lại', title: 'Sổ tay', sections: [{ id: 'all', label: 'Sổ tay', mount: mountNotebook, help: 'notebook' }] });
  } else {
    unmount = mountPage(ui, { key: 'quests', eyebrow: 'Thang nghề', title: 'Nhiệm vụ', sections: [{ id: 'all', label: 'Nhiệm vụ', mount: mountQuests, help: 'quests' }] });
  }
  // Đặt màn mới dưới thanh tab và thông báo
  ui.append(tabbar, toast);
  // Chuyển tab là điểm an toàn để nhận tiến trình từ máy khác
  if (!fromSync) void syncNow('tab');
}

function showLesson(sceneId: string, scriptKey: string | null = null, perform = false) {
  // Gọi trong thao tác chạm để mở khoá âm thanh trên iOS
  if (!gameStore.getState().startLesson(sceneId, scriptKey)) return;
  unmount?.();
  tabbar.style.display = 'none';
  // Vào show: đổi sang sân khấu có khán giả; màn LED ghi tên sự kiện
  const stage = (live ??= new LiveStage(uiTheme));
  engine.register('live', () => stage);
  stage.setShow(sceneTheme(sceneId), SCENES[sceneId]?.title ?? '');
  void engine.show('live');
  const nextUp = scriptKey ? nextScript(sceneId, scriptKey) : null;
  unmount = mountLesson(ui, sceneId, {
    live: stage,
    perform,
    theme: sceneTheme(sceneId),
    // Bài tiếp luôn mở bằng Tập: Diễn chỉ mở sau khi đã Tập bài đó
    next: nextUp ? { title: nextUp.title, start: () => { gameStore.getState().closeLesson(); if (scriptKey) markJustPlayed(sceneId, scriptKey, perform); showLesson(sceneId, nextUp.key, false); } } : undefined,
    onExit: (again) => {
      gameStore.getState().closeLesson();
      if (again) return showLesson(sceneId, scriptKey, perform);
      // Về danh sách: mở đúng tình huống và cuộn tới bài vừa học
      if (scriptKey) markJustPlayed(sceneId, scriptKey, perform);
      showTab('home');
    },
  });
  ui.append(toast);
}

ui.append(tabbar, toast);
showTab('home', true);

/* ---------- Đồng bộ nhiều máy (core/syncService.ts) ----------
 * Bản từ máy khác chỉ ghi vào máy này khi không đang trong bài; khi quay lại ứng dụng thì cũng không ghi nếu đang
 * giữa một mục Luyện tập hoặc Đi tour (vẽ lại sẽ làm mất lượt đang dở), mà chờ lần chuyển tab sau. */
initSync({
  save: () => gameStore.getState().saveNow(),
  load: (raw) => {
    const state = hydrateState(raw);
    gameStore.setState({ state });
    return state;
  },
  canApply: (trigger) => {
    if (gameStore.getState().activeSceneId) return false;
    if (trigger === 'start' || trigger === 'tab' || trigger === 'manual') return true;
    if (trigger === 'resume') return currentTab !== 'train' && currentTab !== 'listen';
    return false;
  },
  onApplied: () => {
    if (gameStore.getState().activeSceneId) return;
    showTab(currentTab, true);
    gameStore.getState().toast('Đã cập nhật tiến trình từ máy khác', 'success');
  },
});

// QA: ?qa=1 mở store, engine và nền sân khấu ra window để chụp ảnh tự động
if (new URLSearchParams(window.location.search).has('qa')) {
  Object.assign(window as any, { __mc: gameStore, __engine: engine, __backdrop: backdrop, __live: () => live });
}
