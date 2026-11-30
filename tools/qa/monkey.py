"""Random touch monkey: taps, drags and holds everywhere for N seconds; reports JS errors and stuck screens."""
import sys, time, random
from playwright.sync_api import sync_playwright
url, secs, seed = sys.argv[1], float(sys.argv[2]), int(sys.argv[3])
random.seed(seed)
W,H=667,375
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    ctx=b.new_context(viewport={'width':W,'height':H},device_scale_factor=1,has_touch=True,is_mobile=True)
    pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append('PAGEERROR '+str(e)+' '+(e.stack or '')[:600]))
    pg.on('console',lambda m: m.type=='error' and errs.append('CONSOLE '+m.text))
    pg.goto(url); pg.evaluate("localStorage.clear()"); pg.goto(url)
    pg.wait_for_function("window.__game && window.__game.scene.isActive('title')",timeout=60000)
    cdp=ctx.new_cdp_session(pg)
    t0=time.time(); seen={}; last=None; same=0; n=0
    def touch(kind, pts): cdp.send('Input.dispatchTouchEvent',{'type':kind,'touchPoints':[{'x':x,'y':y,'id':i} for i,(x,y) in enumerate(pts)]})
    while time.time()-t0<secs:
        act=pg.evaluate("window.__game.scene.getScenes(true).map(s=>s.scene.key).join('+')")
        seen[act]=seen.get(act,0)+1
        same = same+1 if act==last else 0; last=act
        r=random.random(); n+=1
        if r<0.45:   # tap anywhere (biased toward buttons/right side)
            x=random.choice([random.uniform(0,W), random.uniform(W*0.55,W), W/2+random.uniform(-120,120)]); y=random.uniform(0,H)
            touch('touchStart',[(x,y)]); time.sleep(random.uniform(0.02,0.15)); touch('touchEnd',[])
        elif r<0.8:  # joystick drag on left while holding fire on right
            x0,y0=random.uniform(30,W*0.45),random.uniform(H*0.3,H-20); a=random.uniform(0,6.28)
            hold = random.random()<0.6
            pts=[(x0,y0)]+([(W-60,H-60)] if hold else [])
            touch('touchStart',pts)
            import math
            for i in range(1,8):
                pts=[(x0+math.cos(a)*6*i,y0+math.sin(a)*6*i)]+([(W-60,H-60)] if hold else [])
                touch('touchMove',pts); time.sleep(0.05)
            time.sleep(random.uniform(0.1,0.8)); touch('touchEnd',[])
        elif r<0.9:  # hit the action / skill / swap buttons
            x,y=random.choice([(W-40,H-40),(W-90,H-75),(W-100,H-25),(W-14,14)])
            touch('touchStart',[(x,y)]); time.sleep(0.08); touch('touchEnd',[])
        else:        # rapid double tap (double-trigger bugs)
            x,y=random.uniform(W*0.2,W*0.8),random.uniform(H*0.3,H*0.9)
            for _ in range(2): touch('touchStart',[(x,y)]); time.sleep(0.03); touch('touchEnd',[]); time.sleep(0.04)
        if act=='hub' and same>40:
            pg.evaluate("(()=>{const h=window.__game.scene.getScene('hub'); if(!h.modalOpen) h.startRun(Math.random()<0.5?'expedition':'grand', 0);})()"); same=0
        if same>400: errs.append(f'STUCK on {act} for {same} actions'); same=0
        if len(errs)>15: break
    print('actions',n,'scenes',seen)
    print('\n'.join(errs) or 'no errors')
