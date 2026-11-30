import sys, time, json
from playwright.sync_api import sync_playwright
from PIL import Image
U='http://localhost:4173/'; OUT='/home/claude/out/hubwalk'
VALID = r"""(h, nx, ny) => { const e=h.ell; if (((nx-e.cx)/e.rx)**2+((ny-e.cy)/e.ry)**2>1) return false;
  for (const p of h.placed){ const r=p.f.r??8; if (r && Math.hypot(nx-p.sx,(ny-(p.sy-3))*1.4)<r) return false; }
  const lad=h.meta.rooms[h.floor].ladder; if (lad && Math.hypot(nx-lad[0],(ny-lad[1])*1.6)<14) return false; return true; }"""
with sync_playwright() as p:
    b=p.chromium.launch(args=['--use-gl=swiftshader','--enable-unsafe-swiftshader'])
    pg=b.new_page(viewport={'width':667,'height':375},device_scale_factor=2)
    pg.goto(U); pg.wait_for_function("window.__game && window.__game.scene.isActive('title')",timeout=60000)
    for floor in [int(a) for a in sys.argv[1:]] or range(5):
        pg.evaluate(f"(()=>{{const g=window.__game; const a=g.scene.getScenes(true)[0]; a.scene.start('hub',{{floor:{floor}}});}})()")
        pg.wait_for_function(f"window.__game.scene.isActive('hub') && window.__game.scene.getScene('hub').floor==={floor} && window.__game.scene.getScene('hub').placed.length>0"); time.sleep(1.0)
        n = pg.evaluate("window.__game.scene.getScene('hub').placed.length")
        crops=[]
        for i in range(n):
            for (dx,dy,tag) in [(0,-1,'behind'),(0,1,'front'),(-1,0,'left'),(1,0,'right'),(-1,-1,'Q'),(1,1,'Z')]:
                pos = pg.evaluate(f"""(()=>{{const h=window.__game.scene.getScene('hub'); const V=(h,x,y)=>h.canStand(x,y); const p=h.placed[{i}];
                  const b=p.spr.getBounds();
                  for (let k=0;k<60;k++){{ const fy = p.foot ? (p.foot.y0+p.foot.y1)/2 : p.sy+2; const x = p.sx + {dx}*(k+1), y = fy + {dy}*(k+1);
                    if (V(h,x,y)) {{ h.px=x; h.py=y; return [x,y,b.x,b.y,b.width,b.height]; }} }} return null; }})()""")
                if not pos: continue
                time.sleep(0.12)
                cam = pg.evaluate("(()=>{const c=window.__game.scene.getScene('hub').cameras.main; return [c.scrollX,c.scrollY,c.zoom]})()")
                time.sleep(0.25)
                cam = pg.evaluate("(()=>{const c=window.__game.scene.getScene('hub').cameras.main; return [c.scrollX,c.scrollY]})()")
                k = 667*2/pg.evaluate("window.__game.scale.width")
                pg.screenshot(path='/tmp/qa/_h.png')
                im=Image.open('/tmp/qa/_h.png')
                x,y,bx,by,bw,bh=pos
                cx=(min(bx,x-10)-cam[0]-6)*k; cy=(min(by,y-26)-cam[1]-6)*k; cx2=(max(bx+bw,x+10)-cam[0]+6)*k; cy2=(max(by+bh,y+4)-cam[1]+6)*k
                c=im.crop((int(cx),int(cy),int(cx2),int(cy2)))
                crops.append((f'{i}{tag[0]}',c))
        # contact sheet
        cw=max(c.width for _,c in crops); ch=max(c.height for _,c in crops); cols=8
        rows=(len(crops)+cols-1)//cols
        sheet=Image.new('RGB',(cols*(cw+4),rows*(ch+14)),(255,0,255))
        from PIL import ImageDraw
        d=ImageDraw.Draw(sheet)
        for j,(t,c) in enumerate(crops):
            X=(j%cols)*(cw+4); Y=(j//cols)*(ch+14)
            sheet.paste(c,(X,Y+12)); d.text((X+2,Y),t,fill=(255,255,255))
        sheet.save(f'{OUT}/floor{floor+1}.png'); print('floor',floor+1,len(crops),sheet.size)
