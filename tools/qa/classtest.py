import time, json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 667, 'height': 375}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:4173/?play'); pg.wait_for_function("window.__game && window.__game.scene.isActive('game')", timeout=60000); time.sleep(3)
    for c in ['red', 'blu', 'green', 'yellow', 'purple', 'grey']:
        pg.evaluate(f"""(()=>{{ const G=window.__game.scene.getScene('game'); window.__run.s = Object.assign(window.__run.s, (()=>{{ return {{}} }})()); }})()""")
        r = pg.evaluate(f"""(async () => {{
          const G = window.__game.scene.getScene('game'); const R = window.__run;
          const mod = await import('/assets/' + '').catch(()=>null);
          return null; }})()""")
        res = pg.evaluate(f"""(() => {{
          const G = window.__game.scene.getScene('game'); const s = window.__run.s;
          s.ranger = '{c}'; s.powerups = []; s.skillCd = 0; s.energy = s.maxEnergy = 300; s.hp = 3; G.player.invuln = 0; G.rageT = 0; G.shield = 0; G.turrets.forEach(t=>{{t.t=0}});
          const before = {{ x: G.player.x, y: G.player.y, en: s.energy, hp: s.hp, bullets: G.bullets.list ? G.bullets.list.length : -1, zones: G.props.zones.length, turrets: G.turrets.length }};
          // an enemy nearby for targeted skills
          G.useSkill(new Phaser.Math.Vector2(1, 0));
          const after = {{ x: G.player.x, y: G.player.y, en: s.energy, hp: s.hp, rage: G.rageT, shield: G.shield, cd: s.skillCd, zones: G.props.zones.length, turrets: G.turrets.length, invuln: G.player.invuln }};
          const passive = {{ crit: +G.bonus('crit').toFixed(2), spd: +G.speedMul().toFixed(2), regenFast: G.armorRegenFast(), melee: +G.damageMul({{id:'m',cat:'melee',bullet:'b'}}).toFixed(2) }};
          return {{ before, after, passive }};
        }})()""")
        time.sleep(1.2)
        shots = pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); return G.bullets.list ? G.bullets.list.filter(b=>!b.dead && b.team==='p').length : -1})()")
        print(c, json.dumps(res['after']), 'passive', json.dumps(res['passive']), 'shots in air', shots)
        pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); G.player.x=" + str(res['before']['x']) + "; G.player.y=" + str(res['before']['y']) + "; G.rageT=0; G.shield=0;})()")
        time.sleep(0.5)
    print(errs or 'no errors')
