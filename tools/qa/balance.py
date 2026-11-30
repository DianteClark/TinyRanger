import time, json, sys
from playwright.sync_api import sync_playwright
tier, seed, secs = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3])
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 667, 'height': 375}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:4173/?bot'); pg.wait_for_function("window.__game && window.__game.scene.isActive('game')", timeout=60000); time.sleep(1)
    pg.evaluate(f"(()=>{{const s=window.__run.s; s.tier={tier}; s.seed={seed}; window.__game.scene.getScene('game').scene.restart({{fresh:false}});}})()")
    t0 = time.time(); rooms = {}; last = None; dead = None
    while time.time() - t0 < secs:
        r = pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); const s=window.__run.s; return {d:s.depth, b:s.biomesCleared, room:s.plan[s.roomIdx], hp:s.hp, ar:s.armor, dead: !!(G&&G.player&&G.player.dead&&s.hp<=0), t:s.time, biome:s.biome}})()")
        k = (r['d'], r['room'], r['biome'])
        if k not in rooms: rooms[k] = {'hpStart': r['hp'], 'hpMin': r['hp'], 't0': r['t']}
        rooms[k]['hpMin'] = min(rooms[k]['hpMin'], r['hp']); rooms[k]['t1'] = r['t']
        if r['dead']: dead = r; break
        time.sleep(0.5)
    out = {'tier': tier + 1, 'seed': seed, 'reached_depth': max(k[0] for k in rooms), 'died': bool(dead), 'game_time': round(r['t']),
           'rooms': [(k[0], k[1], k[2], v['hpStart'], v['hpMin'], round(v.get('t1', v['t0']) - v['t0'])) for k, v in sorted(rooms.items())]}
    print(json.dumps(out)); print(errs[:2] or 'no errors')
