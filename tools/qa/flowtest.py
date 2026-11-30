import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
        pg = await b.new_page(viewport={'width':844,'height':390}, device_scale_factor=2, has_touch=True, is_mobile=True)
        errs=[]; pg.on('pageerror', lambda e: errs.append(str(e) + ' :: ' + (e.stack or '')[:900]))
        active = lambda: pg.evaluate("() => window.__game.scene.getScenes(true).map(s => s.scene.key).join(',')")
        await pg.goto('http://localhost:4173/'); await pg.wait_for_timeout(1500)
        await pg.mouse.click(422,200); await pg.wait_for_timeout(400)
        await pg.mouse.click(422,312); await pg.wait_for_timeout(1200)
        print('1 after Play:', await active())
        await pg.evaluate("() => window.__game.scene.getScene('hub').startRun('expedition', 0)"); await pg.wait_for_timeout(1500)
        print('2 start run:', await active(), await pg.evaluate("() => JSON.stringify({atMap: window.__run.s.atMap, b: window.__run.s.biomesCleared})"))
        await pg.evaluate("() => { const o = window.__game.scene.getScene('overworld'); const n = o.nodes.find(n => n.state === 'choice'); o.enter(n.key, n.img); }"); await pg.wait_for_timeout(2600)
        print('3 entered biome:', await active(), await pg.evaluate("() => window.__run.s.biome"))
        await pg.evaluate("() => { const s = window.__run.s; s.roomIdx = s.plan.length - 1; window.__game.scene.getScene('game').nextRoom(); }"); await pg.wait_for_timeout(1500)
        print('4 biome done -> map:', await active(), await pg.evaluate("() => JSON.stringify({atMap: window.__run.s.atMap, b: window.__run.s.biomesCleared, saved: !!localStorage.getItem('tinyranger.run.v1')})"))
        await pg.evaluate("() => window.__game.scene.getScene('overworld').scene.start('hub')"); await pg.wait_for_timeout(1000)
        await pg.evaluate("() => window.__game.scene.getScene('hub').scene.start('title')"); await pg.wait_for_timeout(1000)
        await pg.mouse.click(422,200); await pg.wait_for_timeout(500)
        await pg.screenshot(path='/home/claude/out/flow_title.png')
        # Continue button (left one)
        W = await pg.evaluate("() => window.__game.scale.width"); z = 844 / W
        await pg.mouse.click(int((W/2 - 64)*z), 312); await pg.wait_for_timeout(1500)
        print('5 continue ->', await active())
        # victory
        await pg.evaluate("() => { const o = window.__game.scene.getScene('overworld'); const n = o.nodes.find(n => n.state === 'choice'); o.enter(n.key, n.img); }"); await pg.wait_for_timeout(2600)
        await pg.evaluate("() => { const s = window.__run.s; s.biomesCleared = 5; s.roomIdx = s.plan.length - 1; window.__game.scene.getScene('game').nextRoom(); }"); await pg.wait_for_timeout(1200)
        await pg.screenshot(path='/home/claude/out/flow_victory.png')
        print('6 victory:', await active(), await pg.evaluate("() => JSON.stringify(JSON.parse(localStorage.getItem('tinyranger.profile.v1')).tiers)"), 'run cleared:', await pg.evaluate("() => !localStorage.getItem('tinyranger.run.v1')"))
        print('\n'.join(errs) or 'no errors')
        await b.close()
asyncio.run(main())
