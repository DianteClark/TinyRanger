#!/usr/bin/env python3
"""Fire every weapon in god mode, reporting JS errors and taking sample screenshots.
usage: weapontest.py <url> <outdir>"""
import asyncio, sys
from playwright.async_api import async_playwright

url, out = sys.argv[1], sys.argv[2]

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width': 844, 'height': 390}, device_scale_factor=2, has_touch=True, is_mobile=True)
        errs = []
        pg.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
        pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' and 'GL Driver' not in m.text else None)
        await pg.goto(url + '?play&god&depth=4')
        await pg.wait_for_timeout(1500)
        await pg.mouse.click(400, 200)
        await pg.wait_for_timeout(2500)  # let first wave spawn
        ids = await pg.evaluate("() => import('/src/data/weapons.ts').then(m => m.WEAPONS.map(w => w.id)).catch(() => null)")
        if not ids:
            ids = await pg.evaluate("() => window.__weaponIds")
        print(len(ids or []), 'weapons')
        for i, wid in enumerate(ids or []):
            await pg.evaluate(f"""() => {{ const s = window.__game.scene.getScene('game'); window.__run.s.weapons = ['{wid}']; window.__run.s.cur = 0; window.__run.s.energy = 999; s.player.refreshGun(); }}""")
            await pg.keyboard.down(' ')
            await pg.keyboard.down('d' if i % 2 else 'a')
            await pg.wait_for_timeout(250)
            await pg.keyboard.up('d' if i % 2 else 'a')
            await pg.keyboard.up(' ')
            if i % 60 == 0:
                await pg.screenshot(path=f'{out}/w_{i:02d}.png')
        st = await pg.evaluate("() => { const s = window.__game.scene.getScene('game'); return { bullets: s.bullets.list.length, enemies: s.enemies.length, kills: window.__run.s.kills, depth: window.__run.s.depth } }")
        print(st)
        print('\n'.join(errs[:20]) or 'no errors')
        await b.close()

asyncio.run(main())
