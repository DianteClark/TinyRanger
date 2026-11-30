import time, json
from playwright.sync_api import sync_playwright
U='http://localhost:4173/'
JS = r"""(() => {
  const h = window.__game.scene.getScene('hub');
  // flood fill walkable positions (2px grid) from the spawn point
  const key = (x,y)=>x+','+y, seen = new Set(), q = [[Math.round(h.px/2)*2, Math.round(h.py/2)*2]];
  seen.add(key(...q[0]));
  while (q.length) { const [x,y] = q.pop(); for (const [dx,dy] of [[2,0],[-2,0],[0,2],[0,-2]]) { const nx=x+dx, ny=y+dy, k=key(nx,ny); if (!seen.has(k) && h.canStand(nx,ny)) { seen.add(k); q.push([nx,ny]); } } }
  const pts = [...seen].map(s=>s.split(',').map(Number));
  const pick = (x,y) => { let best=null, bd=1e9; for (const st of h.stations) { const z=st.zone; if (x<z.x0||x>z.x1||y<z.y0||y>z.y1) continue; const f=st.ref?.foot ?? {x0:st.x,x1:st.x,y0:st.y,y1:st.y}; const d=Math.hypot(Math.max(f.x0-x,0,x-f.x1),Math.max(f.y0-y,0,y-f.y1)); if (d<bd){bd=d;best=st;} } return best; };
  const out = [];
  h.stations.forEach((st, i) => {
    const f = st.ref?.foot ?? (st.ref?.f.wall ? {x0: st.ref.spr.x - st.ref.spr.width/2, x1: st.ref.spr.x + st.ref.spr.width/2, y0: st.y, y1: st.y} : {x0:st.x,x1:st.x,y0:st.y,y1:st.y});
    // spots right next to it (within 8px of its footprint / in front of a wall item)
    const adj = pts.filter(([x,y]) => { const d=Math.hypot(Math.max(f.x0-x,0,x-f.x1),Math.max(f.y0-y,0,y-f.y1)); return d <= (st.ref?.f.wall ? 14 : 8); });
    if (st.station==='ladder') { out.push({label:'Ladder', adjacent:1, selects:1, other:'', anyReach: pts.some(([x,y]) => pick(x,y) === st)}); return; }
    const ok = adj.filter(([x,y]) => pick(x,y) === st).length;
    const wrong = adj.filter(([x,y]) => pick(x,y) && pick(x,y) !== st).map(([x,y]) => pick(x,y).label);
    out.push({ label: st.label || st.station, adjacent: adj.length, selects: ok, other: [...new Set(wrong)].join('/'), anyReach: pts.some(([x,y]) => pick(x,y) === st) });
  });
  return { floor: h.floor, walkable: pts.length, out };
})()"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':667,'height':375})
    pg.goto(U); pg.wait_for_function("window.__game && window.__game.scene.isActive('title')",timeout=60000)
    for fl in range(5):
        pg.evaluate(f"window.__game.scene.getScenes(true)[0].scene.start('hub',{{floor:{fl}}})")
        pg.wait_for_function(f"window.__game.scene.isActive('hub') && window.__game.scene.getScene('hub').floor==={fl} && window.__game.scene.getScene('hub').stations.length>0"); time.sleep(0.5)
        r=pg.evaluate(JS)
        print('FLOOR',r['floor']+1,'walkable',r['walkable'])
        for o in r['out']: print('   ', ('OK ' if o['anyReach'] and o['adjacent'] and o['selects']/max(1,o['adjacent'])>0.7 else '!! '), o)
