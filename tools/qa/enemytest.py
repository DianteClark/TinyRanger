"""Every enemy: spawn near an invincible player, watch it act for 3s, kill it, check it dies cleanly."""
import time, json, sys
from playwright.sync_api import sync_playwright
BATCH = 6
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 667, 'height': 375}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:4173/?play&god&room=treasure'); pg.wait_for_function("window.__game && window.__game.scene.isActive('game') && window.__enemies", timeout=60000); time.sleep(3)
    n = pg.evaluate("window.__enemies.length")
    pg.evaluate("""(()=>{ const G=window.__game.scene.getScene('game'); G.interactables.forEach(i=>{i.spr.destroy(); (i.extra||[]).forEach(o=>o.destroy())}); G.interactables=[]; window.__qa={}; })()""")
    problems = []; summary = []
    for start in range(0, n, BATCH):
        biome = pg.evaluate(f"window.__enemies[{start}].pack")
        ids = pg.evaluate(f"""(()=>{{ const G=window.__game.scene.getScene('game'); const out=[];
          const base = G.children.list.length; window.__qa.base = base;
          for (let i={start}; i<Math.min({start+BATCH}, window.__enemies.length); i++) {{
            const def = window.__enemies[i]; const a = (i-{start})/{BATCH}*Math.PI*2;
            let x = G.player.x + Math.cos(a)*90, y = G.player.y + Math.sin(a)*60;
            const sp = G.clearSpot(x, y, -8, 8, -16, 2, 0); if (sp) {{ x = sp.x; y = sp.y; }}
            const e = G.spawnEnemy(def, x, y, false); e.__qa = {{ x0: e.x, y0: e.y, moved: 0, states: {{}}, minD: 1e9, lx: e.x, ly: e.y }}; out.push(def.id);
          }}
          return out; }})()""")
        for k in range(30):
            pg.evaluate("""(()=>{ const G=window.__game.scene.getScene('game'); for (const e of G.enemies) { const q=e.__qa; if(!q) continue; q.states[e.state]=1; q.moved += Math.hypot(e.x-q.lx, e.y-q.ly); q.lx=e.x; q.ly=e.y; q.minD=Math.min(q.minD, Math.hypot(e.x-G.player.x, e.y-G.player.y)); } })()""")
            time.sleep(0.1)
        res = pg.evaluate("""(()=>{ const G=window.__game.scene.getScene('game'); const out=[];
          for (const e of G.enemies) { const q=e.__qa; if(!q) continue; const d=e.def;
            const attacked = !!(q.states.telegraph || q.states.windup || q.states.charge || (d.contact && q.minD < d.radius*e.scale + 10));
            out.push({ id: d.id, ai: d.ai, fly: !!d.flying, moved: Math.round(q.moved), attacked, states: Object.keys(q.states).join(','), minD: Math.round(q.minD),
              animOk: ['idle','move'].every(k => !d[k] || G.anims.exists(`${d.pack}:${d[k]}`)) && (!d.attack || G.anims.exists(`${d.pack}:${d.attack}`)),
              deadFrame: G.textures.get(d.pack).has(d.dead) });
            G.damageEnemy(e, 99999, false, 'normal', 0, 0);
          }
          return out; })()""")
        time.sleep(0.8)
        after = pg.evaluate("""(()=>{ const G=window.__game.scene.getScene('game'); return { alive: G.enemies.length, children: G.children.list.length }; })()""")
        for r in res:
            issue = []
            if not r['animOk']: issue.append('missing anim')
            if not r['deadFrame']: issue.append('no dead frame')
            if r['ai'] not in ('turret', 'ambusher') and r['moved'] < 8: issue.append(f"barely moved ({r['moved']}px)")
            if not r['attacked']: issue.append(f"never attacked (minD {r['minD']}, states {r['states']})")
            if issue: problems.append((r['id'], r['ai'], issue))
            summary.append(r)
        if after['alive']: problems.append((f'batch {start}', '', [f"{after['alive']} still alive after kill"]))
        # wait out corpses every few batches to check leaks
    time.sleep(7)
    left = pg.evaluate("""(()=>{ const G=window.__game.scene.getScene('game'); return { children: G.children.list.length, base: window.__qa.base, sprites: G.children.list.filter(o=>o.type==='Sprite').length }; })()""")
    print(f'enemies tested: {len(summary)} of {n}; display objects at start {left["base"]}, after all deaths settle {left["children"]}')
    print(f'problems: {len(problems)}')
    for pr in problems: print('  ', pr)
    print(errs[:5] or 'no errors')
