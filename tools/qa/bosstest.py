import time, json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 667, 'height': 375}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:4173/?play&god'); pg.wait_for_function("window.__game && window.__game.scene.isActive('game') && window.__bosses", timeout=60000); time.sleep(2)
    keys = pg.evaluate("Object.keys(window.__bosses)")
    bad = []
    for k in keys:
        pg.evaluate(f"(()=>{{const s=window.__run.s; s.biome='{k}'; s.roomIdx=4; s.plan=['combat','combat','treasure','combat','boss']; s.biomesCleared=1; s.mode='expedition'; window.__game.scene.getScene('game').scene.restart({{fresh:false}});}})()")
        time.sleep(1.5)
        seen = {'shots': 0, 'states': set(), 'moved': 0}
        last = None
        for i in range(40):
            r = pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); const B=G.boss; if(!B) return null; return {x:B.x,y:B.y,st:B.state,ph:B.phase??null,hp:B.hp,eb:G.bullets.list?G.bullets.list.filter(b=>!b.dead&&b.team==='e').length:0, adds:G.enemies.length-1}})()")
            if r:
                seen['shots'] = max(seen['shots'], r['eb']); seen['states'].add(str(r['st'])); 
                if last: seen['moved'] += abs(r['x'] - last['x']) + abs(r['y'] - last['y'])
                last = r
            time.sleep(0.15)
        pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); if (G.boss) G.damageEnemy(G.boss, 1e7, false, 'normal', 0, 0); })()")
        time.sleep(3.0); pg.keyboard.press('1'); time.sleep(1.5)  # take the first boss reward card
        end = pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); return {boss: !!(G.boss && G.boss.alive), cleared: G.roomCleared, stairs: G.interactables.some(i=>i.kind==='stairs'), enemies: G.enemies.filter(e=>e.alive).length}})()")
        ok = seen['shots'] > 0 and seen['moved'] > 10 and not end['boss'] and end['cleared'] and end['stairs'] and end['enemies'] == 0
        print(f"{k:18s} shots~{seen['shots']:3d} moved {int(seen['moved']):5d} states {','.join(sorted(seen['states']))[:40]:40s} -> {end} {'OK' if ok else 'CHECK'}")
        if not ok: bad.append(k)
    print('bosses needing a look:', bad or 'none'); print(errs[:5] or 'no errors')
