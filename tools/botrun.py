#!/usr/bin/env python3
"""Let the QA autopilot play (?bot&god) for N seconds; log progress, errors, screenshots.
usage: botrun.py <url-with-query> <outdir> [seconds] [WxH@dpr]"""
import asyncio, sys, json, time
from playwright.async_api import async_playwright

url, out = sys.argv[1], sys.argv[2]
secs = float(sys.argv[3]) if len(sys.argv) > 3 else 120
vp = sys.argv[4] if len(sys.argv) > 4 else '844x390@2'
w, rest = vp.split('x'); h, dpr = rest.split('@')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': int(w), 'height': int(h)}, device_scale_factor=float(dpr), has_touch=True, is_mobile=True)
        errs = []
        pg.on('pageerror', lambda e: errs.append(f'pageerror: {e}\n{e.stack if hasattr(e, "stack") else ""}'))
        pg.on('console', lambda m: errs.append(f'console.error: {m.text}') if m.type == 'error' and 'GL Driver' not in m.text and 'favicon' not in m.text else None)
        await pg.goto(url)
        await pg.wait_for_timeout(1500)
        await pg.mouse.click(int(w) // 2, int(h) // 2)
        t0 = time.time(); last = None; shot = 0; stuck = 0
        while time.time() - t0 < secs:
            await pg.wait_for_timeout(5000)
            st = await pg.evaluate("""() => { const s = window.__run.s; const g = window.__game.scene.getScene('game');
              return { depth: s.depth, biomes: s.biomesCleared, room: s.plan[s.roomIdx], kills: s.kills, coins: s.coins, weapons: s.weapons, pu: s.powerups.length,
                       enemies: g.enemies.length, cleared: g.roomCleared, fps: Math.round(window.__game.loop.actualFps), objs: g.children.list.length } }""")
            key = (st['depth'], st['kills'])
            stuck = stuck + 1 if key == last else 0
            last = key
            print(round(time.time() - t0), json.dumps(st), 'STUCK?' if stuck >= 4 else '', flush=True)
            if stuck == 4 or shot < int((time.time() - t0) / 30):
                await pg.screenshot(path=f'{out}/bot_{int(time.time() - t0):03d}.png'); shot += 1
        print('\n'.join(errs[:20]) or 'no errors')
        await b.close()

asyncio.run(main())
