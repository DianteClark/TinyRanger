import time, json
from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 932, 'height': 430}, device_scale_factor=3)
    pg.goto('http://localhost:4173/?play&god&biome=vulcano&depth=8'); pg.wait_for_function("window.__game && window.__game.scene.isActive('game') && window.__enemies", timeout=60000); time.sleep(3)
    def measure(label, setup=None, secs=4):
        if setup: pg.evaluate(setup)
        time.sleep(1)
        r = pg.evaluate(f"""(async () => {{
          const G = window.__game.scene.getScene('game'); const orig = G.sys.sceneUpdate; const ts = [];
          G.sys.sceneUpdate = function(t, d) {{ const a = performance.now(); orig.call(G, t, d); ts.push(performance.now() - a); }};
          await new Promise(r => setTimeout(r, {secs * 1000}));
          G.sys.sceneUpdate = orig; ts.sort((a,b)=>a-b);
          return {{ frames: ts.length, avg: +(ts.reduce((a,b)=>a+b,0)/ts.length).toFixed(2), p95: +ts[Math.floor(ts.length*0.95)].toFixed(2), max: +ts[ts.length-1].toFixed(2),
                    enemies: G.enemies.length, bullets: G.bullets.list ? G.bullets.list.filter(b=>!b.dead).length : -1, objs: G.children.list.length }};
        }})()""")
        print(label.ljust(34), json.dumps(r))
    measure('normal room')
    measure('40 enemies', """(()=>{const G=window.__game.scene.getScene('game'); const pool=window.__enemies.filter(e=>e.pack==='vulcano'); for(let i=0;i<40;i++){ const p=G.world.randomFloor({next:Math.random,int:(a,b)=>a+Math.floor(Math.random()*(b-a+1)),chance:x=>Math.random()<x}, G.player.x, G.player.y, 60); if(p) G.spawnEnemy(pool[i%pool.length], p.x, p.y, i%5===0); }})()""")
    measure('40 enemies + bullet storm', """(()=>{const G=window.__game.scene.getScene('game'); for(let i=0;i<250;i++) G.bullets.spawn({x:G.player.x+Math.cos(i)*140,y:G.player.y+Math.sin(i)*100,angle:i,speed:60,team:'e',dmg:1,pack:'wood',frame:'weapons/bullets_and_granates/fire_bullets/rifle_bullet#2',life:6}); })()""")
