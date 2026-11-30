import time, json, sys
from collections import Counter
from playwright.sync_api import sync_playwright
biome, depth, secs = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
with sync_playwright() as p:
    b = p.chromium.launch(args=['--use-gl=swiftshader', '--enable-unsafe-swiftshader'])
    pg = b.new_page(viewport={'width': 667, 'height': 375})
    pg.goto(f'http://localhost:4173/?bot&biome={biome}&depth={depth}'); pg.wait_for_function("window.__game && window.__game.scene.isActive('game')", timeout=60000); time.sleep(0.3)
    # attribute damage: contact -> nearest enemy; bullets -> remember owner on spawn
    pg.evaluate("""(()=>{ const G=window.__game.scene.getScene('game'); window.__dmg=[]; const orig=G.hurtPlayer.bind(G);
      G.hurtPlayer=function(dmg,a,poison){ const s=window.__run.s; const b=s.hp+s.armor; orig(dmg,a,poison); const lost=b-(s.hp+s.armor); if (lost>0){ let n=null,bd=1e9; for(const e of G.enemies){ const d=Math.hypot(e.x-G.player.x,e.y-G.player.y); if(d<bd){bd=d;n=e;} } window.__dmg.push([n?n.def.id:'?', n?n.def.ai:'', Math.round(bd), lost]); } };
      window.__keep=setInterval(()=>{ const s=window.__run.s; if (s.hp<=2) { s.hp=6; } }, 200); })()""")
    time.sleep(secs)
    d = pg.evaluate("window.__dmg")
    c = Counter(); 
    for idd, ai, dist, lost in d: c[(idd, ai, 'contact' if dist < 30 else 'ranged')] += lost
    print('total lost', sum(x[3] for x in d), 'in', secs, 's')
    for k, v in c.most_common(10): print('  ', v, k)
