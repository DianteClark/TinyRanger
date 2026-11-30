import time, json, random
from playwright.sync_api import sync_playwright
from PIL import Image
BIOMES = ['wood','forest','cave','desert','mountain','peak','vulcano','frosty_forest','ice_crystal_peak','jungle','underwater','pirates_cave','lost_world','castle','void_realm','city']
CHECK = r"""(() => { const G = window.__game.scene.getScene('game'); const g = G.world.g; const bad = [];
  const objs = G.interactables.filter(i => !i.used).map(i => ({ kind: i.kind, o: i.spr }));
  for (const it of objs) {
    const b = it.o.getBounds(); const x0 = Math.floor((b.x + 1) / 16), x1 = Math.floor((b.right - 1) / 16), y0 = Math.floor((b.y + 1) / 16), y1 = Math.floor((b.bottom - 1) / 16);
    // the bottom part of the sprite stands on the floor: every tile under its lower 60% must be plain floor
    const yf = Math.floor((b.y + b.height * 0.4) / 16);
    for (let cy = yf; cy <= y1; cy++) for (let cx = x0; cx <= x1; cx++) {
      if (G.world.blocked(cx * 16 + 8, cy * 16 + 8)) { bad.push({ kind: it.kind, b: [b.x, b.y, b.width, b.height], cell: [cx, cy], t: g.get(cx, cy), prop: G.world.solidExtra(cx, cy) }); cy = 1e9; break; }
    }
  }
  return { n: objs.length, bad }; })()"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 667, 'height': 375}, device_scale_factor=1)
    pg.goto('http://localhost:4173/?play&god'); pg.wait_for_function("window.__game && window.__game.scene.isActive('game')", timeout=60000); time.sleep(2)
    total = 0; fails = []; k = 0
    for i in range(60):
        biome = BIOMES[i % 16]; rt = ['combat', 'combat', 'treasure', 'shop'][i % 4]
        pg.evaluate(f"(()=>{{const s=window.__run.s; s.biome='{biome}'; s.seed={5000+i*37}; s.depth={i%9}; s.roomIdx=0; s.plan[0]='{rt}'; window.__game.scene.getScene('game').scene.restart({{fresh:false}});}})()")
        time.sleep(1.4)
        if rt == 'combat':
            pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); G.waves=[]; G.waveIdx=0; G.enemies.forEach(e=>e.alive=false); G.enemies=[]; G.waveDelay=0;})()")
            time.sleep(2.6)
            # also drop a weapon near a random wall edge to exercise drops
            pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); G.dropWeapon(window.__weaponIds[3], G.player.x+70, G.player.y-50);})()")
            time.sleep(0.3)
        r = pg.evaluate(CHECK); total += r['n']
        for bd in r['bad']:
            fails.append((biome, rt, bd)); k += 1
            if k <= 6:
                c = pg.evaluate("(()=>{const c=window.__game.scene.getScene('game').cameras.main; return [c.scrollX,c.scrollY]})()")
                x, y, w, h = bd['b']; pg.screenshot(path='/tmp/qa/_pf.png'); im = Image.open('/tmp/qa/_pf.png'); kk = 667 / pg.evaluate("window.__game.scale.width")
                im.crop((int((x - 30 - c[0]) * kk), int((y - 30 - c[1]) * kk), int((x + w + 30 - c[0]) * kk), int((y + h + 30 - c[1]) * kk))).resize((int((w + 60) * kk * 3), int((h + 60) * kk * 3)), Image.NEAREST).save(f'/tmp/qa/placefail{k}.png')
    print(f'objects checked: {total}, overlaps: {len(fails)}')
    for f in fails[:20]: print(f)
