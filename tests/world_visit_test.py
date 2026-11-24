exec(open('eco_ui_test.py').read().split("res=[]")[0])
res=[]
def ok(c,m): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+m)
PATCH=open('eco_mc_test.py').read().split('PATCH="""')[1].split('"""')[0]
SEED={'userProfiles/uid12345':{'uid':'uid12345','name':'Hoc Sinh','className':'12A1','school':'THPT Nguyen Du','createdAt':1},
 'ecoPublic/uid12345':{'uid':'uid12345','name':'Hoc Sinh','hiRank':4,'pr':65,'rank':4},
 'eco/uid12345':{'pp':500,'wm':200,'ppTotal':500,'ppSeason':0,'season':'S0','updatedAt':1,'createdAt':1},
 'eco/uid12345/inventory/pack_wood':{'at':1}}
def mk(b,db):
    pg=b.new_context(viewport={'width':1100,'height':900}).new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append('console:'+m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None)
    def route(r):
        u=r.request.url
        if 'gstatic.com/firebasejs' in u:
            body=FB_APP if 'firebase-app' in u else FB_AUTH if 'firebase-auth' in u else FB_ST if 'storage' in u else FB_FS
            return r.fulfill(status=200,content_type='text/javascript',body=body,headers={'access-control-allow-origin':'*'})
        if u.startswith('http://127.0.0.1'): return r.continue_()
        r.abort()
    pg.route('**/*',route)
    pg.add_init_script("localStorage.setItem('mt_tos',JSON.stringify({v:1,at:1}));globalThis.__db=%s;"%json.dumps(db))
    pg.goto('http://127.0.0.1:8766/index.html#/'); pg.wait_for_timeout(2500)
    return pg,errs
def center(pg):
    r=pg.evaluate("(()=>{const r=document.querySelector('.wd-canvas').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2]})()"); return r

SEED2=dict(SEED); SEED2['worlds/other']={'uid':'other','ownerName':'Ban An','name':'Lau dai Toan','desc':'','mode':'public','islandLevel':1,'buildLevel':1,'blocks':2,'theme':'meadow','createdAt':1,'updatedAt':5,'ver':1}
SEED2['worlds/other/chunks/2_2']={'cx':2,'cz':2,'d':'x.8.y.1;','n':1,'v':1,'at':1,'by':'other'}
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg,errs=mk(b,SEED2)
    pg.evaluate("location.hash='#/worlds'"); pg.wait_for_selector('.wd-w',timeout=10000); ok(pg.is_visible('text=Lau dai Toan'),'Community Hub liệt kê thế giới công khai')
    pg.click('.wd-w'); pg.wait_for_selector('.wd-canvas',timeout=15000); pg.wait_for_timeout(1500)
    ok(pg.evaluate("__mtWorld.store.role")=='visitor','vai trò khách')
    ok(not pg.is_visible('button[title="Kho khối"]') and not pg.is_visible('button[title="Lưu"]'),'khách không có công cụ xây/lưu')
    x,y=center(pg); pg.mouse.click(x+80,y+30,button='right'); pg.wait_for_timeout(300)
    ok(pg.evaluate("__mtWorld.store.placed")==1 and pg.evaluate("Object.keys(__mtWorld.store.dirty).length")==0,'khách click không sửa được thế giới')
    ok(pg.evaluate("!!globalThis.__db['worlds/other/visits/uid12345']"),'ghi lượt tham quan')
    ok(pg.evaluate("!Object.keys(globalThis.__db).some(k=>k.indexOf('eco/uid12345/ledger/')==0)"),'tham quan không nhận PP/WM')
    pg.click('button[title="Cộng đồng"]'); pg.wait_for_selector('text=Báo cáo thế giới',timeout=5000); pg.screenshot(path='world_social.png')
    ok(not errs,'không lỗi JS %s'%errs[:3])
    # di động
    ctx=b.new_context(viewport={'width':390,'height':780},has_touch=True,is_mobile=True); m=ctx.new_page(); errs2=[]; m.on('pageerror',lambda e:errs2.append(str(e)))
    def route(r):
        u=r.request.url
        if 'gstatic.com/firebasejs' in u:
            body=FB_APP if 'firebase-app' in u else FB_AUTH if 'firebase-auth' in u else FB_ST if 'storage' in u else FB_FS
            return r.fulfill(status=200,content_type='text/javascript',body=body,headers={'access-control-allow-origin':'*'})
        if u.startswith('http://127.0.0.1'): return r.continue_()
        r.abort()
    m.route('**/*',route); m.add_init_script("localStorage.setItem('mt_tos',JSON.stringify({v:1,at:1}));globalThis.__db=%s;"%json.dumps(SEED))
    m.goto('http://127.0.0.1:8766/index.html#/world'); m.wait_for_selector('.wd-canvas',timeout=20000); m.wait_for_timeout(2000)
    ok(m.is_visible('.wd-joy') and m.is_visible('.wd-jump'),'có cần điều khiển + nút nhảy trên di động')
    p0=m.evaluate("[__mtWorld.eng.player.x,__mtWorld.eng.player.z]")
    m.evaluate("__mtWorld.eng.joy.y=-1"); m.wait_for_timeout(700); m.evaluate("__mtWorld.eng.joy.y=0"); p1=m.evaluate("[__mtWorld.eng.player.x,__mtWorld.eng.player.z]")
    ok(abs(p1[0]-p0[0])+abs(p1[1]-p0[1])>1,'cần điều khiển di chuyển nhân vật %s→%s'%(p0,p1))
    m.screenshot(path='world_mobile.png'); ok(not errs2,'di động không lỗi JS %s'%errs2[:3])
    b.close()
print('TỔNG: %d/%d PASS'%(sum(res),len(res))); sys.exit(0 if all(res) else 1)
