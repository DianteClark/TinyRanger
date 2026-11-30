"""Step the game loop frame-by-frame and capture a crop around the player: hits, kills, hurt, pickups."""
import time, sys
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
tag, setup, frames, every = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 667, 'height': 375}, device_scale_factor=2); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:4173/?play&biome=forest'); pg.wait_for_function("window.__game && window.__game.scene.isActive('game') && window.__enemies", timeout=60000); time.sleep(3.5)
    pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); G.waves=[]; G.waveIdx=0; G.enemies.forEach(e=>e.destroy()); G.enemies=[]; G.waveDelay=99; window.__game.loop.sleep(); window.__t=performance.now();})()")
    pg.evaluate(setup)
    shots = []
    for i in range(frames):
        pg.evaluate("(()=>{ window.__t += 16.667; window.__game.step(window.__t, 16.667); })()")
        if i % every == 0:
            c = pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); const c=G.cameras.main; return [c.scrollX,c.scrollY,G.player.x,G.player.y, window.__game.scale.width]})()")
            k = 667 * 2 / c[4]
            pg.screenshot(path='/tmp/qa/_fs.png'); im = Image.open('/tmp/qa/_fs.png')
            x, y = c[2], c[3]
            shots.append(im.crop((int((x - 70 - c[0]) * k), int((y - 60 - c[1]) * k), int((x + 90 - c[0]) * k), int((y + 30 - c[1]) * k))))
    W, H = shots[0].size; cols = 6
    o = Image.new('RGB', (W * cols, H * ((len(shots) + cols - 1) // cols)), (255, 0, 255)); d = ImageDraw.Draw(o)
    for i, s in enumerate(shots): o.paste(s, ((i % cols) * W, (i // cols) * H)); d.text(((i % cols) * W + 4, (i // cols) * H + 2), str(i * every), fill=(255, 255, 0))
    o.save(f'/tmp/qa/fs_{tag}.png'); print(o.size, errs[:3] or 'ok')
