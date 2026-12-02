#!/usr/bin/env python3
"""Chụp thử giao diện bằng Playwright (WebGL qua SwiftShader).

Cách dùng:
  npm run build && npx vite preview --port 4173 &
  python3 tools/qa_shot.py home train listen notebook quests lesson  [--out /tmp/qa]

Chế độ: home, train, listen, notebook (chạm tab ở thanh dưới), quests (nút Nhiệm vụ ở thẻ Hôm nay).
Tab có lưới ô (Luyện tập, Đi tour) thì chụp lưới rồi mở từng ô, chụp, bấm quay lại.
và lesson (mở poster đầu tiên còn mở khoá rồi bấm Tập).
Mỗi chế độ chụp ở iPhone dọc (390x844) và iPad ngang (1180x820).
Báo lỗi JS (pageerror / console.error) ra màn hình; thoát mã 1 nếu có lỗi.
"""
import argparse
import os
import sys

from playwright.sync_api import sync_playwright

URL = os.environ.get('QA_URL', 'http://localhost:4173/?qa=1')
DEVICES = {
    'iphone': dict(viewport={'width': 390, 'height': 844}, device_scale_factor=2, is_mobile=True, has_touch=True),
    'ipad': dict(viewport={'width': 1180, 'height': 820}, device_scale_factor=1, has_touch=True),
}
TABS = {'home': 0, 'train': 1, 'listen': 2, 'notebook': 3, 'quests': -1}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('modes', nargs='+', choices=[*TABS, 'lesson'])
    ap.add_argument('--out', default='/tmp/qa')
    ap.add_argument('--wait', type=int, default=1500)
    args = ap.parse_args()
    os.makedirs(args.out, exist_ok=True)
    errors = []
    with sync_playwright() as p:
        browser = p.chromium.launch(args=['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
        for dev, opts in DEVICES.items():
            ctx = browser.new_context(**opts)
            for mode in args.modes:
                page = ctx.new_page()
                page.on('pageerror', lambda e, m=mode, d=dev: errors.append(f'[{d}/{m}] pageerror: {e}'))
                page.on('console', lambda msg, m=mode, d=dev: msg.type == 'error' and 'fonts.g' not in msg.text and errors.append(f'[{d}/{m}] console: {msg.text}'))
                page.goto(URL, wait_until='domcontentloaded')
                page.wait_for_timeout(1500)
                shots = []
                if mode == 'lesson':
                    page.locator('button.poster:not(.locked)').first.click()
                    page.wait_for_timeout(800)
                    page.locator('button.btn.quiet:has-text("Tập")').first.click()
                    page.wait_for_timeout(args.wait + 2000)
                    shots.append(mode)
                else:
                    if TABS[mode] < 0:
                        page.locator('.today-chips button.chip-stat').first.click()
                    else:
                        page.locator('nav.tabbar .tab').nth(TABS[mode]).click()
                    page.wait_for_timeout(args.wait)
                    tiles = page.locator('.tiles .tile')
                    n = tiles.count()
                    shots.append(mode)
                    if n:
                        page.screenshot(path=os.path.join(args.out, f'{mode}-grid-{dev}.png'))
                        print('saved', f'{mode}-grid', dev)
                        shots.clear()
                    for j in range(n):
                        page.locator('.tiles .tile').nth(j).click()
                        page.wait_for_timeout(args.wait)
                        name = f'{mode}-{j + 1}'
                        page.screenshot(path=os.path.join(args.out, f'{name}-{dev}.png'))
                        print('saved', name, dev)
                        page.locator('.back-btn').first.click()
                        page.wait_for_timeout(400)
                for name in shots:
                    path = os.path.join(args.out, f'{name}-{dev}.png')
                    page.screenshot(path=path)
                    print('saved', path)
                page.close()
            ctx.close()
        browser.close()
    for e in errors:
        print(e)
    sys.exit(1 if errors else 0)


if __name__ == '__main__':
    main()
