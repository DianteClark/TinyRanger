"""Measured vs stated DPS for every weapon against a stationary dummy (logic stepped without rendering)."""
import time, json, statistics
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 667, 'height': 375}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:4173/?play&god&room=treasure'); pg.wait_for_function("window.__game && window.__game.scene.isActive('game') && window.__weapons && window.__enemies", timeout=60000); time.sleep(3)
    pg.evaluate("""(()=>{ const G=window.__game.scene.getScene('game');
      G.interactables.forEach(i=>{i.spr.destroy(); (i.extra||[]).forEach(o=>o.destroy())}); G.interactables=[];
      window.__game.loop.sleep(); window.__t = performance.now();
      const sp = G.clearSpot(G.player.x, G.player.y, -90, 90, -30, 20, 0); if (sp) { G.player.x = sp.x - 60; G.player.y = sp.y; }
      window.__dummyDef = Object.assign({}, window.__enemies.find(e=>e.ai==='chaser' && e.radius>=7), { speed: 0, hp: 1e9, contact: 0, shot: undefined, ai: 'turret', id: 'qa.dummy' });
    })()""")
    W = pg.evaluate("window.__weapons.map(w=>({id:w.id,cat:w.cat,r:w.rarity,dmg:w.dmg,rate:w.rate,p:w.pellets,en:w.energy,el:w.element,bullet:w.bullet,explode:w.explode||0}))")
    res = []
    for i, w in enumerate(W):
        dist = 20 if w['cat'] == 'melee' else 70
        r = pg.evaluate("""([wid, dist]) => { const G = window.__game.scene.getScene('game'); const s = window.__run.s;
          G.enemies.forEach(e=>e.destroy()); G.enemies = []; G.bullets.clearTeam && G.bullets.clearTeam('p', false);
          s.weapons = [wid]; s.cur = 0; s.upgrades = {}; s.powerups = []; G.player.refreshGun(); G.player.fireCd = 0;
          const d = G.spawnEnemy(window.__dummyDef, G.player.x + dist, G.player.y, false); d.state = 'act'; d.stateT = 0; d.x = G.player.x + dist;
          const hp0 = d.hp; let shots = 0; const o = G.bullets.spawn.bind(G.bullets); G.bullets.spawn = (x) => { if (x.team === 'p') shots++; return o(x); };
          let en = 0; const T = 3.0, dt = 16.667;
          for (let k = 0; k < T * 60; k++) { s.energy = 999; window.__t += dt; window.__ctl.fire = true; G.sys.step(window.__t, dt); en += 999 - s.energy; d.x = G.player.x + dist; d.y = G.player.y; d.burn = 0; d.poison = 0; }
          window.__ctl.fire = false; G.bullets.spawn = o;
          return { dealt: hp0 - d.hp, shots, energy: en }; }""", [w['id'], dist]) if pg.evaluate("!!window.__ctl") else None
        if r is None:
            pg.evaluate("import('/assets/x').catch(()=>{})")
            break
        stated = w['dmg'] * w['rate'] * w['p']
        res.append({**w, **r, 'measured': r['dealt'] / 3.0, 'stated': stated, 'ratio': (r['dealt'] / 3.0) / stated if stated else 0})
    print('tested', len(res))
    json.dump(res, open('/tmp/qa/wdps.json', 'w'))
    print(errs[:3] or 'no errors')
