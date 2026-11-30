import time
from playwright.sync_api import sync_playwright
from PIL import Image, ImageDraw
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 667, 'height': 375})
    pg.goto('http://localhost:4173/?play&god&depth=5'); pg.wait_for_function("window.__game && window.__game.scene.isActive('game')", timeout=60000); time.sleep(2)
    outs = []
    for ri, biome in enumerate(['cave', 'jungle', 'castle', 'pirates_cave']):
        pg.evaluate(f"(()=>{{const s=window.__run.s; s.biome='{biome}'; s.depth={5+ri}; s.roomIdx=0; s.plan[0]='combat'; s.seed={2000+ri*13}; window.__game.scene.getScene('game').scene.restart({{fresh:false}});}})()")
        time.sleep(1.5)
        tr = {}
        for k in range(36):
            r = pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); return {p:[G.player.x,G.player.y], e:G.enemies.filter(e=>e.alive).map(e=>[e.uid??(e.uid=Math.random()), e.x, e.y, e.def.shot?1:0])}})()")
            for uid, x, y, sh in r['e']: tr.setdefault(uid, [sh, []])[1].append((x, y))
            time.sleep(0.2)
        # draw over the full room background texture
        data = pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); return G.textures.getBase64('room-bg')})()")
        import base64, io
        im = Image.open(io.BytesIO(base64.b64decode(data.split(',')[1]))).convert('RGB')
        d = ImageDraw.Draw(im)
        for uid, (sh, pts) in tr.items():
            col = (80, 200, 255) if sh else (255, 70, 70)
            if len(pts) > 1: d.line(pts, fill=col, width=2)
            d.ellipse([pts[-1][0] - 3, pts[-1][1] - 3, pts[-1][0] + 3, pts[-1][1] + 3], fill=col)
        px, py = r['p']; d.rectangle([px - 4, py - 4, px + 4, py + 4], outline=(255, 255, 0), width=2)
        outs.append(im)
    W = max(i.width for i in outs); o = Image.new('RGB', (W * 2, max(i.height for i in outs) * 2))
    for i, im in enumerate(outs): o.paste(im, ((i % 2) * W, (i // 2) * max(x.height for x in outs)))
    o.save('/tmp/qa/trails.png'); print(o.size)
