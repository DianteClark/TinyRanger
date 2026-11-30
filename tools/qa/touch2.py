import time
from playwright.sync_api import sync_playwright
W, H = 667, 375
JS = r"""([kind, list, changed]) => { const c = document.querySelector('canvas');
  const mk = ([id, x, y]) => new Touch({ identifier: id, target: c, clientX: x, clientY: y, pageX: x, pageY: y });
  c.dispatchEvent(new TouchEvent(kind, { touches: list.map(mk), targetTouches: list.map(mk), changedTouches: changed.map(mk), bubbles: true, cancelable: true })); }"""
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    ctx = b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=2, has_touch=True, is_mobile=True)
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:4173/?play&god'); pg.wait_for_function("window.__game && window.__game.scene.isActive('game')", timeout=60000); time.sleep(3.5)
    pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); G.waves=[]; G.enemies.forEach(e=>e.destroy()); G.enemies=[]; G.waveDelay=99; const o=G.bullets.spawn.bind(G.bullets); window.__shots=0; G.bullets.spawn=(x)=>{ if(x.team==='p') window.__shots++; return o(x); };})()")
    ev = lambda k, l, c: pg.evaluate(JS, [k, l, c])
    st = lambda: pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); const C=window.__game.scene.getScene('hud'); return {x:Math.round(G.player.x), shots: window.__shots, stick: C.stick.id, fire: C.fireId}})()")
    L, R = [10, 120, 260], [11, 520, 220]
    print('start            ', st(), pg.evaluate("(()=>{const C=window.__game.scene.getScene('hud'); return [C.stick.bx, C.stick.by]})()"))
    ev('touchstart', [L], [L]); ev('touchmove', [[10, 90, 260]], [[10, 90, 260]])
    ev('touchstart', [[10, 90, 260], R], [R])
    for i in range(8): ev('touchmove', [[10, 90 + (i % 2), 260], R], [[10, 90 + (i % 2), 260]]); time.sleep(0.08)
    a = st(); print('both down        ', a, pg.evaluate("(()=>{const C=window.__game.scene.getScene('hud'); const P=window.__game.input.pointers.map(p=>[p.id,p.isDown,Math.round(p.x),Math.round(p.y)]); return [C.stick, P]})()"))
    ev('touchend', [[10, 90, 260]], [R])       # lift the FIRE finger only
    time.sleep(0.6)
    for i in range(4): ev('touchmove', [[10, 91 - (i % 2), 260]], [[10, 91 - (i % 2), 260]]); time.sleep(0.08)
    b2 = st(); print('fire lifted      ', b2, '-> moved', b2['x'] - a['x'], 'shots after lift', b2['shots'] - a['shots'])
    ev('touchend', [], [[10, 90, 260]])
    time.sleep(0.4); c = st(); time.sleep(0.4); d = st(); print('all lifted       ', c, 'drift', d['x'] - c['x'])
    print(errs or 'no errors')
