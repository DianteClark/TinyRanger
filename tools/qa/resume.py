import time, json
from playwright.sync_api import sync_playwright
U = 'http://localhost:4173/'
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport={'width': 667, 'height': 375}); errs = []
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(U); pg.evaluate("localStorage.clear()"); pg.goto(U)
    pg.wait_for_function("window.__game && window.__game.scene.isActive('title')", timeout=60000)
    # real flow: hub -> start expedition -> map -> enter first biome
    pg.evaluate("window.__game.scene.getScene('title').scene.start('hub',{floor:1})"); time.sleep(1.2)
    pg.evaluate("window.__game.scene.getScene('hub').startRun('expedition', 0)"); time.sleep(1.5)
    pg.evaluate("(()=>{const o=window.__game.scene.getScene('overworld'); const n=o.nodes.find(n=>n.state==='choice'); o.enter(n.key, n.img);})()"); time.sleep(3)
    # clear room 1, take the stairs into room 2, pick up some coins there
    pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); G.waves=[]; G.enemies.forEach(e=>e.alive=false); G.enemies=[]; G.waveDelay=0;})()"); time.sleep(3)
    pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); const st=G.interactables.find(i=>i.kind==='stairs'); G.interact(st);})()"); time.sleep(3)
    before = pg.evaluate("(()=>{const s=window.__run.s; return {depth:s.depth, roomIdx:s.roomIdx, biome:s.biome, coins:s.coins, hp:s.hp, weapons:s.weapons, atMap:s.atMap}})()")
    pg.evaluate("window.__run.s.coins += 77")   # mid-room progress (not yet saved)
    print('before close  ', before)
    pg.close()                                   # app killed mid-room
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(U); pg.wait_for_function("window.__game && window.__game.scene.isActive('title')", timeout=60000); time.sleep(0.5)
    pg.mouse.click(333, 180); time.sleep(0.8)
    btn = pg.evaluate("(()=>{const t=window.__game.scene.getScene('title'); return t.children.list.filter(o=>o.type==='Container').map(c=>c.list.find(x=>x.type==='BitmapText')?.text)})()")
    print('title buttons ', btn)
    saved = pg.evaluate("JSON.parse(localStorage.getItem('tinyranger.run.v1'))")
    pg.evaluate("(async()=>{ const m = await import('/src/game/run.ts').catch(()=>null); })()")
    # press Continue
    pg.evaluate("(()=>{const t=window.__game.scene.getScene('title'); const c=t.children.list.find(o=>o.type==='Container' && o.list.some(x=>x.text==='Continue run')); const z=c.list.find(x=>x.type==='Zone'); z.emit('pointerup');})()")
    time.sleep(3)
    after = pg.evaluate("(()=>{const s=window.__run.s; return {scene: window.__game.scene.getScenes(true).map(x=>x.scene.key).join('+'), depth:s.depth, roomIdx:s.roomIdx, biome:s.biome, coins:s.coins, hp:s.hp, weapons:s.weapons}})()")
    print('after resume  ', after)
    # map resume: finish the biome, close while on the map, reopen
    pg.evaluate("(()=>{const s=window.__run.s; s.roomIdx=s.plan.length-1; window.__game.scene.getScene('game').nextRoom();})()"); time.sleep(2)
    m1 = pg.evaluate("(()=>{const s=window.__run.s; return {scene: window.__game.scene.getScenes(true).map(x=>x.scene.key).join('+'), biomesCleared:s.biomesCleared, atMap:s.atMap}})()")
    pg.close(); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(U); pg.wait_for_function("window.__game && window.__game.scene.isActive('title')", timeout=60000); time.sleep(0.5); pg.mouse.click(333, 180); time.sleep(0.8)
    pg.evaluate("(()=>{const t=window.__game.scene.getScene('title'); const c=t.children.list.find(o=>o.type==='Container' && o.list.some(x=>x.text==='Continue run')); c.list.find(x=>x.type==='Zone').emit('pointerup');})()"); time.sleep(2.5)
    m2 = pg.evaluate("(()=>{const s=window.__run.s; return {scene: window.__game.scene.getScenes(true).map(x=>x.scene.key).join('+'), biomesCleared:s.biomesCleared, atMap:s.atMap}})()")
    print('map: before', m1, '\n     after ', m2)
    print(errs or 'no errors')
