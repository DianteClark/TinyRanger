#!/usr/bin/env python3
"""Screenshot every screen / popup in the game at a given device size.
usage: audit.py <base-url> <outdir> <WxH@dpr> [inset]"""
import asyncio, sys
from playwright.async_api import async_playwright

base, out, vp = sys.argv[1], sys.argv[2], sys.argv[3]
inset = sys.argv[4] if len(sys.argv) > 4 else ''
w, rest = vp.split('x'); h, dpr = rest.split('@'); W, H = int(w), int(h)
Q = f'?events{"&inset=" + inset if inset else ""}'

# For every visible interactive object in every active scene: tap its on-screen centre and
# check the hit-test lands on it (and that nothing else sits on top of it).
TAPCHECK = r'''() => {
  const out = [];
  const G = window.__game; if (!G) return out;
  const scenes = G.scene.getScenes(true).slice().reverse(); // top-most scene first
  const shown = (o) => { for (let p = o; p; p = p.parentContainer) { if (!p.visible || p.alpha === 0 || !p.active) return false; } return true; };
  const rootSF = (o) => { let r = o; while (r.parentContainer) r = r.parentContainer; return [r.scrollFactorX ?? 1, r.scrollFactorY ?? 1]; };
  for (const sc of scenes) {
    if (!sc.input || !sc.input.enabled) continue;
    const cam = sc.cameras.main;
    for (const o of sc.input._list) {
      if (!o.input || !o.input.enabled || !shown(o) || !o.getBounds) continue;
      if (o.width >= sc.scale.width * 2) continue; // full-screen modal shades
      const b = o.getBounds(); const [fx, fy] = rootSF(o);
      const x = (b.centerX - cam.scrollX * fx - cam.x) * cam.zoom, y = (b.centerY - cam.scrollY * fy - cam.y) * cam.zoom;
      if (x < 0 || y < 0 || x > sc.scale.width || y > sc.scale.height) continue; // scrolled off-screen
      const ptr = { x, y, worldX: 0, worldY: 0, camera: cam };
      const hits = sc.input.manager.hitTest(ptr, sc.input._list, cam, []).filter(h => h.width < sc.scale.width * 2 || h === o);
      const label = (o.parentContainer && o.parentContainer.list.find(c => c.type === 'BitmapText')?.text) || o.type;
      if (!hits.includes(o)) { out.push(`${sc.scene.key}: "${label}" at ${x|0},${y|0} is not tappable where it is drawn`); continue; }
      const top = sc.input.sortGameObjects(hits.slice(), ptr)[0];
      if (top !== o) {
        const tl = (top.parentContainer && top.parentContainer.list.find(c => c.type === 'BitmapText')?.text) || top.type;
        out.push(`${sc.scene.key}: "${label}" at ${x|0},${y|0} is covered by "${tl}"`);
      }
    }
  }
  return out;
}'''

# Screen rects (css px) of every visible button face: a zone whose parent container also holds a label.
BTNS = r'''() => {
  const G = window.__game, out = [];
  const css = G.canvas.getBoundingClientRect(), k = css.width / G.scale.width;
  const shown = (o) => { for (let p = o; p; p = p.parentContainer) { if (!p.visible || p.alpha < 0.99 || !p.active) return false; } return true; };
  for (const sc of G.scene.getScenes(true)) {
    const cam = sc.cameras.main;
    for (const o of sc.input._list) {
      const pc = o.parentContainer; if (!pc || !shown(o) || o.type !== 'Zone') continue;
      const zb0 = o.getBounds();
      const t = pc.list.find(c => c.type === 'BitmapText' && c.text && (() => { const tb = c.getBounds(); return tb.centerX > zb0.x && tb.centerX < zb0.right && tb.centerY > zb0.y && tb.centerY < zb0.bottom; })());
      if (!t) continue;
      let r = o; while (r.parentContainer) r = r.parentContainer;
      if (r.scaleX !== 1) continue; // mid-tween
      const b = o.getBounds(), sf = r.scrollFactorX ?? 1;
      out.push({ label: t.text, k, x: css.left + (b.x - cam.scrollX * sf) * k, y: css.top + (b.y - cam.scrollY * sf) * k, w: b.width * k, h: b.height * k });
    }
  }
  return out;
}'''

# Any two visible labels that overlap, or a label that leaves the screen.
TEXTCHECK = r'''() => {
  const G = window.__game, out = [];
  const shown = (o) => { for (let p = o; p; p = p.parentContainer) { if (!p.visible || p.alpha < 0.5 || !p.active) return false; } return true; };
  for (const sc of G.scene.getScenes(true)) {
    const cam = sc.cameras.main, W = sc.scale.width, H = sc.scale.height;
    const rootSF = (o) => { let r = o; while (r.parentContainer) r = r.parentContainer; return r.scrollFactorX ?? 1; };
    const list = [];
    const walk = (o) => { if (o.type === 'Container') o.list.forEach(walk); else if (o.type === 'BitmapText' && o.text && o.text.trim() && shown(o)) list.push(o); };
    sc.children.list.forEach(walk);
    const rects = list.map(t => { const b = t.getBounds(), sf = rootSF(t); return { t, x0: b.x - cam.scrollX * sf, y0: b.y - cam.scrollY * sf, x1: b.right - cam.scrollX * sf, y1: b.bottom - cam.scrollY * sf }; });
    for (const r of rects) {
      const onScreenWorld = rootSF(r.t) !== 0;
      if (!onScreenWorld && (r.x0 < -1 || r.y0 < -1 || r.x1 > W + 1 || r.y1 > H + 1)) out.push(`${sc.scene.key}: "${r.t.text.slice(0, 30)}" runs off-screen`);
    }
    for (let i = 0; i < rects.length; i++) for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i], b = rects[j];
      const ox = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), oy = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0);
      if (ox > 2 && oy > 3) out.push(`${sc.scene.key}: "${a.t.text.slice(0, 24)}" overlaps "${b.t.text.slice(0, 24)}"`);
    }
  }
  return out;
}'''

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=float(dpr), has_touch=True, is_mobile=True)
        errs = []
        pg.on('pageerror', lambda e: errs.append(str(e)))
        n = [0]
        taps = []
        align = []
        texts = []
        async def measure_buttons(path):
            # every button: ink box of its label vs the centre of its face, in game pixels
            btns = await pg.evaluate(BTNS)
            from PIL import Image
            im = Image.open(path).convert('RGB'); k = float(dpr)
            res = []
            for bt in btns:
                gx = bt['k']  # css px per game px
                x0, y0, x1, y1 = [int(round(v * k)) for v in (bt['x'] + 6 * gx, bt['y'] + 3 * gx, bt['x'] + bt['w'] - 6 * gx, bt['y'] + bt['h'] - 3 * gx)]
                if x1 - x0 < 6 or y1 - y0 < 6: continue
                crop = im.crop((x0, y0, x1, y1)); px = crop.load(); W_, H_ = crop.size
                from collections import Counter
                bg = Counter(crop.getdata()).most_common(1)[0][0]
                xs, ys = [], []
                for yy in range(H_):
                    for xx in range(W_):
                        c = px[xx, yy]
                        if sum(c) - sum(bg) > 150: xs.append(xx); ys.append(yy)  # the letter fill, not its outline/drop shadow
                if not xs: continue
                cx = (min(xs) + max(xs)) / 2 - (W_ - 1) / 2; cy = (min(ys) + max(ys)) / 2 - (H_ - 1) / 2
                dx, dy = cx / (k * gx), cy / (k * gx)
                if abs(dx) >= 1 or abs(dy) >= 1: res.append(f'"{bt["label"]}" text off-centre by ({dx:+.1f}, {dy:+.1f}) game px')
            return res
        async def shot(name, wait=500):
            await pg.wait_for_timeout(wait)
            n[0] += 1
            await pg.screenshot(path=f'{out}/{n[0]:02d}_{name}.png')
            bad = await pg.evaluate(TAPCHECK)
            for b_ in bad: taps.append(f'{name}: {b_}')
            for m in await pg.evaluate(TEXTCHECK): texts.append(f'{name}: {m}')
            for m in await measure_buttons(f'{out}/{n[0]:02d}_{name}.png'): align.append(f'{name}: {m}')
        ev = pg.evaluate
        scene = lambda k: f"window.__game.scene.getScene('{k}')"
        # fresh profile with some progress so menus have content
        await pg.goto(base + Q)
        await ev("() => { localStorage.clear(); }")
        await pg.goto(base + Q); await pg.wait_for_timeout(300)
        await shot('loading', 50)
        await pg.wait_for_timeout(1200)
        await shot('title_tap', 100)
        await pg.mouse.click(W // 2, H // 2)
        await shot('title_menu', 600)
        await ev(f"() => {scene('title')}.scene.start('hub')")
        await shot('hub_f1', 1300)
        hub = scene('hub')
        for menu in ["classMenu('blu')", "classMenu('red')", "classMenu('purple')"]:
            await ev(f"() => {{ const h = {hub}; h.children.list.filter(o => o.depth >= 5000).forEach(o => o.destroy()); h.modalOpen = false; h.{menu}; }}")
            await shot(f"hub_{menu.split('(')[0]}_{menu.split(chr(39))[1]}")
        await ev(f"() => {{ const h = {hub}; h.children.list.filter(o => o.depth >= 5000).forEach(o => o.destroy()); h.modalOpen = false; h.ladderMenu(); }}")
        await shot('hub_ladder')
        for f, menus in [(1, ['expeditionMenu()', 'grandMenu()', 'recordsMenu()']), (2, ['labMenu()']), (3, ['armoryMenu()', 'armoryMenu(4)', 'bestiaryMenu()']), (4, ['settingsMenu()'])]:
            await ev(f"() => {hub}.scene.restart({{floor:{f}}})")
            await shot(f'hub_f{f + 1}', 1100)
            for m in menus:
                await ev(f"() => {{ const h = {hub}; h.children.list.filter(o => o.depth >= 5000).forEach(o => o.destroy()); h.modalOpen = false; h.{m}; }}")
                await shot(f"hub_{m.replace('()', '').replace('(', '_').replace(')', '')}")
        # give progress: unlock grand + some crystals + saved run, then expedition menu again
        await ev("() => { const s = JSON.parse(localStorage.getItem('tinyranger.profile.v1') || '{}'); s.tiers = { expedition: 4, grand: 0 }; s.crystals = 999; s.stats = { runs: 12, kills: 1234, deaths: 11, time: 5400, bestFloor: 23, biomes: 9, coins: 4567 }; s.seenWeapons = ['wood.pistol.1','wood.smg.3','wood.rifle.7','vulcano.rifle.3']; s.seenEnemies = ['wood.boar','wood.shroom','wood.archer']; s.bosses = ['boss.wood']; s.tutorial = false; localStorage.setItem('tinyranger.profile.v1', JSON.stringify(s)); }")
        await pg.goto(base + Q); await pg.wait_for_timeout(1400)
        await pg.mouse.click(W // 2, H // 2); await pg.wait_for_timeout(500)
        await ev(f"() => {scene('title')}.scene.start('hub', {{floor: 1}})"); await pg.wait_for_timeout(1200)
        await ev(f"() => {{ const h = {hub}; h.grandMenu(); }}")
        await shot('hub_grand_unlocked')
        await ev(f"() => {{ const h = {hub}; h.children.list.filter(o => o.depth >= 5000).forEach(o => o.destroy()); h.modalOpen = false; h.startRun('expedition', 2); }}")
        await shot('map_start', 1600)
        await ev(f"() => {{ const o = {scene('overworld')}; const c = o.nodes.find(n => n.state === 'choice'); o.preview(c.key, c.img); }}")
        await shot('map_preview')
        await ev(f"() => {{ const s = window.__run.s; s.biomesCleared = 3; s.route = ['wood','cave','vulcano']; s.hp = 3; s.coins = 245; {scene('overworld')}.scene.restart(); }}")
        await shot('map_mid', 1200)
        # tier picker with a saved run (continue / abandon)
        await ev(f"() => {scene('overworld')}.scene.start('hub', {{floor: 1}})"); await pg.wait_for_timeout(1200)
        await ev(f"() => {{ const h = {hub}; h.expeditionMenu(); }}")
        await shot('hub_expedition_saved')
        await ev(f"() => {{ const h = {hub}; h.children.list.filter(o => o.depth >= 5000).forEach(o => o.destroy()); h.modalOpen = false; }}")
        # title with continue
        await ev(f"() => {hub}.scene.start('title')")
        await pg.wait_for_timeout(900); await pg.mouse.click(W // 2, H // 2)
        await shot('title_continue', 600)
        # grand tour map
        await ev("() => { const R = window.__run; R.s.mode = 'grand'; R.s.biomesCleared = 7; R.s.route = []; }")
        await ev(f"() => {scene('title')}.scene.start('overworld')")
        await shot('map_grand', 1300)
        # game: enter a biome
        await ev("() => { const R = window.__run; R.s.mode = 'expedition'; R.s.biomesCleared = 0; R.s.route = []; R.s.hp = R.s.maxHp; }")
        await ev(f"() => {scene('overworld')}.scene.restart()"); await pg.wait_for_timeout(1000)
        await ev(f"() => {{ const o = {scene('overworld')}; const n = o.nodes.find(n => n.state === 'choice'); o.enter(n.key, n.img); }}")
        await shot('game_enter_tutorial', 2900)
        await shot('game_wave', 1500)
        g = scene('game')
        await ev(f"() => {scene('hud')}.showPause()")
        await shot('game_pause')
        await ev(f"() => {{ const h = {scene('hud')}; h.closeOverlay(); h.scene.resume('game'); {g}.offerPowerups(() => {{}}); }}")
        await shot('game_powerups', 700)
        await ev("() => { const s = JSON.parse(localStorage.getItem('tinyranger.profile.v1')); }")
        await ev(f"() => {{ const h = {scene('hud')}; h.closeOverlay(); const G = {g}; G.paused = false; window.__save = 1; }}")
        # 4-card variant
        await ev(f"() => {{ const G = {g}; const S = G.registry; }}")
        # shop room
        await ev("() => { const s = window.__run.s; s.plan = ['shop','combat','treasure','combat','boss']; s.roomIdx = 0; s.coins = 40; }")
        await ev(f"() => {g}.scene.restart({{fresh:false}})"); await pg.wait_for_timeout(1500)
        await ev(f"() => {{ const G = {g}; const it = G.interactables.find(i => i.kind === 'shop'); G.player.x = it.x; G.player.y = it.y + 10; }}")
        await shot('shop_weapon_label', 700)
        await ev(f"() => {{ const G = {g}; const it = G.interactables.filter(i => i.kind === 'shop').pop(); G.player.x = it.x; G.player.y = it.y + 10; }}")
        await shot('shop_powerup_label', 700)
        # treasure room
        await ev("() => { const s = window.__run.s; s.roomIdx = 2; s.coins = 200; }")
        await ev(f"() => {g}.scene.restart({{fresh:false}})"); await pg.wait_for_timeout(1500)
        await ev(f"() => {{ const G = {g}; const it = G.interactables.find(i => i.kind === 'upgrade'); G.player.x = it.x; G.player.y = it.y + 8; }}")
        await shot('treasure_upgrade_label', 700)
        await ev(f"() => {{ const G = {g}; const it = G.interactables.find(i => i.kind === 'chest'); G.player.x = it.x; G.player.y = it.y + 8; }}")
        await shot('treasure_chest', 700)
        # boss
        await ev("() => { const s = window.__run.s; s.roomIdx = 4; }")
        await ev(f"() => {g}.scene.restart({{fresh:false}})")
        await shot('boss_intro', 2200)
        await shot('boss_fight', 1500)
        # death
        await ev(f"() => {{ const G = {g}; const s = window.__run.s; s.hp = 1; s.armor = 0; G.shield = 0; G.player.invuln = 0; G.paused = false; G.hurtPlayer(5, 0); }}")
        await shot('death', 2600)
        # victory
        await ev(f"() => {{ const h = {scene('hud')}; h.closeOverlay(); }}")
        await ev("() => { const R = window.__run; R.s.banked = false; R.s.biomesCleared = 5; R.s.roomIdx = 4; R.s.atMap = false; }")
        await ev(f"() => {g}.scene.restart({{fresh:false}})"); await pg.wait_for_timeout(1500)
        await ev(f"() => {{ const G = {g}; G.player.dead = false; window.__run.s.roomIdx = 4; G.nextRoom(); }}")
        await shot('victory', 1200)
        # portrait overlay
        await pg.set_viewport_size({'width': H, 'height': W})
        await shot('portrait', 600)
        print('TEXT OVERLAPS / OFF-SCREEN:\n' + '\n'.join(sorted(set(texts))) if texts else 'no text overlaps')
        print('ALIGNMENT:\n' + '\n'.join(sorted(set(align))) if align else 'all button labels centred')
        print('TAP PROBLEMS:\n' + '\n'.join(taps) if taps else 'all tap targets OK')
        print('\n'.join(errs) or 'no errors')
        await b.close()

asyncio.run(main())
