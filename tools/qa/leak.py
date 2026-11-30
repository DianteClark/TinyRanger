import time, json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--enable-precise-memory-info', '--js-flags=--expose-gc'])
    pg = b.new_page(viewport={'width': 667, 'height': 375}); errs = []
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:4173/'); pg.evaluate('localStorage.clear()'); pg.goto('http://localhost:4173/')
    pg.wait_for_function("window.__game && window.__game.scene.isActive('title')", timeout=60000)
    pg.evaluate("window.__game.scene.getScene('title').scene.start('hub',{floor:1})"); time.sleep(1.2)
    pg.evaluate("window.__game.scene.getScene('hub').startRun('grand', 0)"); time.sleep(1.5)
    probe = """(()=>{ if (window.gc) window.gc(); const g=window.__game; const sc=g.scene.getScenes(true);
      const G=g.scene.getScene('game'); const s=window.__run.s;
      return { scenes: sc.map(x=>x.scene.key).join('+'), heapMB: +(performance.memory.usedJSHeapSize/1e6).toFixed(1), textures: Object.keys(g.textures.list).length,
        objs: sc.reduce((a,x)=>a+x.children.list.length,0), tweens: sc.reduce((a,x)=>a+x.tweens.getTweens().length,0),
        timers: sc.reduce((a,x)=>a+(x.time._active? x.time._active.length:0),0), gameEvents: g.events.eventNames().reduce((a,n)=>a+g.events.listenerCount(n),0),
        sceneEvents: G ? G.events.eventNames().reduce((a,n)=>a+G.events.listenerCount(n),0) : 0, anims: g.anims.anims.size,
        depth: s.depth, biomes: s.biomesCleared }; })()"""
    samples = []
    for step in range(100):
        sc = pg.evaluate("window.__game.scene.getScenes(true).map(x=>x.scene.key).join('+')")
        if 'overworld' in sc:
            pg.evaluate("(()=>{const o=window.__game.scene.getScene('overworld'); const n=o.nodes.find(n=>n.state==='next'||n.state==='choice'); o.enter(n.key, n.img);})()"); time.sleep(2.2); continue
        if 'game' not in sc: break
        # clear the room and take the exit (power-up offers are auto-picked)
        pg.evaluate("""(()=>{const G=window.__game.scene.getScene('game'); G.waves=[]; G.waveIdx=0; G.enemies.forEach(e=>e.alive&&G.damageEnemy(e,1e9,false,'normal',0,0)); G.waveDelay=0;
          if (G.boss && G.boss.alive) G.damageEnemy(G.boss, 1e9, false, 'normal', 0, 0); })()""")
        time.sleep(1.2)
        pg.evaluate("(()=>{const h=window.__game.scene.getScene('hud'); if (h.overlay) { const z=h.overlay.list.find(c=>c.type==='Container'); const hit=z&&z.list.find(x=>x.type==='Zone'); hit&&hit.emit('pointerdown'); } })()")
        time.sleep(2.0)
        pg.evaluate("(()=>{const h=window.__game.scene.getScene('hud'); if (h.overlay) { const z=h.overlay.list.find(c=>c.type==='Container'); const hit=z&&z.list.find(x=>x.type==='Zone'); hit&&hit.emit('pointerdown'); } })()")
        time.sleep(0.6)
        ok = pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); const st=G.interactables.find(i=>i.kind==='stairs'&&!i.used); if(!st) return false; G.player.dead=false; G.interact(st); return true;})()")
        time.sleep(1.4)
        if step % 10 == 0 or not ok: 
            r = pg.evaluate(probe); r['step'] = step; r['stairs'] = ok; samples.append(r); print(json.dumps(r))
        if pg.evaluate("window.__game.scene.getScene('hud') && !!window.__game.scene.getScene('hud').overlay && window.__run.s.biomesCleared>=16"): break
    print('final', json.dumps(pg.evaluate(probe)))
    print(errs[:5] or 'no errors')
