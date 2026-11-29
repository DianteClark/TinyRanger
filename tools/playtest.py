#!/usr/bin/env python3
"""Headless playtest: boots the built game on a phone-sized viewport, plays with
random movement + firing, screenshots periodically and reports JS errors.

usage: playtest.py <url> <outdir> [seconds] [WxH@dpr] [godmode]
"""
import asyncio, random, sys, json
from playwright.async_api import async_playwright

url, out = sys.argv[1], sys.argv[2]
secs = float(sys.argv[3]) if len(sys.argv) > 3 else 20
vp = sys.argv[4] if len(sys.argv) > 4 else '844x390@3'
god = len(sys.argv) > 5 and sys.argv[5] == 'god'
w, rest = vp.split('x'); h, dpr = rest.split('@')

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader', '--autoplay-policy=no-user-gesture-required'])
        pg = await b.new_page(viewport={'width': int(w), 'height': int(h)}, device_scale_factor=float(dpr), has_touch=True, is_mobile=True)
        errs = []
        pg.on('pageerror', lambda e: errs.append(f'pageerror: {e}'))
        pg.on('console', lambda m: errs.append(f'console.{m.type}: {m.text}') if m.type in ('error', 'warning') and 'GL Driver' not in m.text and 'favicon' not in m.text else None)
        await pg.goto(url)
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path=f'{out}/0_title.png')
        await pg.mouse.click(int(w) // 2, int(h) // 2)
        await pg.wait_for_timeout(900)
        if god:
            await pg.evaluate("() => { const g = window.__game.scene.getScene('game'); window.__god = setInterval(() => { try { const R = g.player && g.player.dead ? null : 1; } catch(e){} }, 1000); }")
        keys = ['w', 'a', 's', 'd']
        t = 0.0; shot = 1; held = []
        await pg.keyboard.down(' ')
        while t < secs:
            for k in held: await pg.keyboard.up(k)
            held = random.sample(keys, random.choice([1, 1, 2]))
            for k in held: await pg.keyboard.down(k)
            step = random.uniform(0.3, 0.9)
            await pg.wait_for_timeout(int(step * 1000))
            t += step
            if god:
                await pg.evaluate("() => { const m = window.__game.scene.getScene('game'); if (!m || !m.player) return; const R = (window.__run = window.__run || null); }")
                await pg.evaluate("() => { const s = window.__game.scene.getScene('game'); if (s && s.sys.isActive()) { const run = s.registry.get('run'); } }")
            # press interact occasionally (chests / stairs)
            if random.random() < 0.3:
                await pg.keyboard.press('e')
            if t > shot * secs / 4:
                await pg.screenshot(path=f'{out}/{shot}_play.png'); shot += 1
        await pg.keyboard.up(' ')
        state = await pg.evaluate("() => { const s = window.__game.scene.getScene('game'); return s ? { enemies: s.enemies.length, bullets: s.bullets.list.length, cleared: s.roomCleared, run: window.__run && window.__run.s } : null }")
        await pg.screenshot(path=f'{out}/9_end.png')
        print(json.dumps(state))
        print('\n'.join(errs[:30]) or 'no errors')
        await b.close()

asyncio.run(main())
