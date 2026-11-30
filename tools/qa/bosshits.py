import time, json, sys
from playwright.sync_api import sync_playwright
biome = sys.argv[1] if len(sys.argv) > 1 else 'wood'
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 667, 'height': 375})
    pg.goto(f'http://localhost:4173/?bot&room=boss&biome={biome}'); pg.wait_for_function("window.__game && window.__game.scene.isActive('game')", timeout=60000); time.sleep(0.3)
    pg.evaluate("""(()=>{ const G=window.__game.scene.getScene('game'); window.__hits=[]; const orig=G.hurtPlayer.bind(G);
       G.hurtPlayer=function(dmg, a, poison){ const s=window.__run.s; const b={hp:s.hp, ar:s.armor}; const st=(new Error()).stack.split('\\n')[2].trim().split(' ')[1];
         orig(dmg,a,poison); if (s.hp!==b.hp||s.armor!==b.ar) window.__hits.push([+s.time.toFixed(1), dmg, st, G.boss&&G.boss.state, Math.round(Math.hypot(G.boss.x-G.player.x,G.boss.y-G.player.y)), s.hp, s.armor]); };
       const ob=G.bullets.spawn.bind(G.bullets); window.__eb=0; G.bullets.spawn=(o)=>{ if(o.team==='e') window.__eb++; return ob(o); }; })()""")
    time.sleep(24)
    for h in pg.evaluate("window.__hits"): print(h)
    print('enemy bullets fired', pg.evaluate("window.__eb"), 'boss hp left', pg.evaluate("(()=>{const G=window.__game.scene.getScene('game'); return G.boss? [Math.round(G.boss.hp), G.boss.maxHp] : null})()"))
