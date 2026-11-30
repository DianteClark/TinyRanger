"""Enemy pathing benchmark: player stands still (god), enemies spawn normally; per enemy we sample its
position every 0.25s and count 'stuck' time (wants to move, in act state, moved <3px over the last 1s)."""
import time, json, sys
from playwright.sync_api import sync_playwright
BIOMES = ['wood','cave','desert','castle','jungle','pirates_cave','vulcano','city']
JS_SAMPLE = r"""(() => { const G = window.__game.scene.getScene('game'); if (!G || !G.player) return null;
  return { t: performance.now(), p: [G.player.x, G.player.y], e: G.enemies.filter(e=>e.alive).map(e => ({ id: e.uid ?? (e.uid = Math.random()), x: e.x, y: e.y, st: e.state, ai: e.def.ai, fly: !!e.def.flying, shot: !!e.def.shot, r: e.def.radius })) }; })()"""
res = {'stuckSec': 0, 'actSec': 0, 'meleeReach': [], 'rooms': 0, 'stuckEvents': []}
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 667, 'height': 375})
    pg.goto('http://localhost:4173/?play&god&depth=4'); pg.wait_for_function("window.__game && window.__game.scene.isActive('game')", timeout=60000); time.sleep(2)
    for ri, biome in enumerate(BIOMES * 2):
        pg.evaluate(f"(()=>{{const s=window.__run.s; s.biome='{biome}'; s.depth={4+ri}; s.roomIdx=0; s.plan[0]='combat'; s.seed={1000+ri*7}; const G=window.__game.scene.getScene('game'); G.scene.restart({{fresh:false}});}})()")
        time.sleep(2.0)
        # put the player somewhere random-ish so paths vary
        pg.evaluate(f"(()=>{{const G=window.__game.scene.getScene('game'); const c=G.world.randomFloor({{next:()=>Math.random(), int:(a,b)=>a+Math.floor(Math.random()*(b-a+1)), chance:(p)=>Math.random()<p}}, G.player.x, G.player.y, 0); if (c) {{ G.player.x=c.x; G.player.y=c.y; }} }})()")
        hist = {}; first = {}
        t0 = time.time()
        while time.time() - t0 < 14:
            s = pg.evaluate(JS_SAMPLE)
            if not s: break
            for e in s['e']:
                d = ((e['x'] - s['p'][0]) ** 2 + (e['y'] - s['p'][1]) ** 2) ** 0.5
                hist.setdefault(e['id'], []).append((s['t'] / 1000, e['x'], e['y'], e['st'], e, d))
                if not e['shot'] and e['ai'] not in ('turret',) and e['st'] == 'act':
                    first.setdefault(e['id'], [s['t'] / 1000, None])
                    if d < 34 and first[e['id']][1] is None: first[e['id']][1] = s['t'] / 1000
            time.sleep(0.25)
        res['rooms'] += 1
        for eid, h in hist.items():
            e = h[-1][4]
            if e['ai'] == 'turret' or e['ai'] == 'ambusher': continue
            for i in range(1, len(h)):
                if h[i][3] != 'act': continue
                dt = h[i][0] - h[i - 1][0]; res['actSec'] += dt
                j = i
                while j > 0 and h[i][0] - h[j][0] < 1.0: j -= 1
                if h[i][0] - h[j][0] >= 0.9:
                    mv = ((h[i][1] - h[j][1]) ** 2 + (h[i][2] - h[j][2]) ** 2) ** 0.5
                    # melee that is already next to the player is not stuck
                    pd = 0
                    if mv < 3 and h[i][5] > 40: res['stuckSec'] += dt; res['stuckEvents'].append((biome, e['ai'], round(h[i][1]), round(h[i][2])))
        for eid, (a, bb) in first.items(): res['meleeReach'].append(None if bb is None else round(bb - a, 1))
    reach = [r for r in res['meleeReach'] if r is not None]
    print(json.dumps({'rooms': res['rooms'], 'stuck%': round(100 * res['stuckSec'] / max(1, res['actSec']), 1), 'meleeReached': f"{len(reach)}/{len(res['meleeReach'])}", 'avgReach': round(sum(reach) / max(1, len(reach)), 1)}))
    from collections import Counter
    print(Counter((b_, a) for b_, a, *_ in res['stuckEvents']).most_common(10))
