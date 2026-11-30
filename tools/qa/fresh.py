import time
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport={'width': 667, 'height': 375}, device_scale_factor=2, has_touch=True, is_mobile=True)
    pg = ctx.new_page(); pg.goto('http://localhost:4173/'); pg.evaluate('localStorage.clear()'); pg.goto('http://localhost:4173/')
    pg.wait_for_function("window.__game && window.__game.scene.isActive('title')", timeout=60000); time.sleep(1)
    pg.touchscreen.tap(333, 180); time.sleep(0.8); pg.screenshot(path='/tmp/qa/fr1.png')
    pg.touchscreen.tap(333, 300); time.sleep(0.6)   # Play
    time.sleep(1.0); pg.screenshot(path='/tmp/qa/fr2.png')
    time.sleep(2.5); pg.screenshot(path='/tmp/qa/fr3.png')
