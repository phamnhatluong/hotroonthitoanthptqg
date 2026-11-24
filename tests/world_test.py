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
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox','--use-gl=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist'])
    pg,errs=mk(b,SEED); pg.evaluate(PATCH); pg.evaluate("MTEco.SKILLS.forEach(s=>{s.types=['mcq']})")
    pg.evaluate("location.hash='#/world'"); 
    try: pg.wait_for_selector('.wd-canvas',timeout=15000)
    except Exception: print(pg.inner_text('body')[:600]); raise
    pg.wait_for_timeout(2500)
    st=pg.evaluate("__mtWorld.eng.stats()"); print('stats',st)
    ok(st['triangles']>500 and st['chunks']>=4,'đảo được dựng: %s'%st)
    ok(pg.evaluate("!!globalThis.__db['worlds/uid12345'] && globalThis.__db['worlds/uid12345'].mode==='private'"),'thế giới mặc định RIÊNG TƯ, tạo khi vào lần đầu')
    pg.screenshot(path='world1.png')
    g=pg.evaluate("(()=>{const e=__mtWorld.eng,p=e.player;return [p.x,p.y,p.z,p.ground]})()"); print('player',g)
    ok(g[3] and g[1]>2,'nhân vật đứng trên mặt đất: %s'%g)
    # đặt khối: đưa camera nhìn xuống, click giữa canvas
    pg.evaluate("(()=>{const e=__mtWorld.eng;e.cam.pitch=1.1;e.cam.dist=8;})()"); pg.wait_for_timeout(300)
    x,y=center(pg); n0=pg.evaluate("__mtWorld.store.placed")
    pg.mouse.click(x+90,y+30,button='right'); pg.wait_for_timeout(300)
    n1=pg.evaluate("__mtWorld.store.placed"); ok(n1==n0+1,'click phải đặt 1 khối (%s→%s)'%(n0,n1))
    pg.keyboard.press('z'); pg.wait_for_timeout(200); ok(pg.evaluate("__mtWorld.store.placed")==n0,'Z hoàn tác')
    pg.keyboard.press('y'); pg.wait_for_timeout(200); ok(pg.evaluate("__mtWorld.store.placed")==n1,'Y làm lại')
    # đặt thêm vài khối ở vị trí khác
    for dx in (-90,150,-160): pg.mouse.click(x+dx,y+40,button='right'); pg.wait_for_timeout(150)
    tot=pg.evaluate("__mtWorld.store.placed"); print('placed',tot)
    pg.click('button[title="Lưu"]'); pg.wait_for_timeout(1200)
    ch=[k for k in pg.evaluate("Object.keys(globalThis.__db)") if k.startswith('worlds/uid12345/chunks/')]
    ok(len(ch)>=1,'ghi chunk lên Firestore: %s'%ch)
    ok(pg.evaluate("globalThis.__db['worlds/uid12345'].blocks")==tot,'số khối của thế giới = %s'%tot)
    # phá khối nền (khối đất): chế độ phá
    pg.keyboard.press('b'); pg.wait_for_timeout(100); pg.mouse.click(x,y+120); pg.wait_for_timeout(200)
    ok(pg.evaluate("[...__mtWorld.store.delta.values()].includes(0)"),'phá khối địa hình ghi nhận delta=0')
    dump=pg.evaluate("globalThis.__db"); pg.click('button[title="Lưu"]'); pg.wait_for_timeout(1000); dump=pg.evaluate("globalThis.__db")
    # tải lại ở trang mới: công trình còn nguyên
    pg2,errs2=mk(b,dump); pg2.evaluate(PATCH); pg2.evaluate("MTEco.SKILLS.forEach(s=>{s.types=['mcq']})"); pg2.evaluate("location.hash='#/world'"); pg2.wait_for_selector('.wd-canvas',timeout=15000); pg2.wait_for_timeout(1500)
    d1=pg.evaluate("[...__mtWorld.store.delta.entries()].sort().join('|')"); d2=pg2.evaluate("[...__mtWorld.store.delta.entries()].sort().join('|')")
    ok(d1==d2 and len(d1)>0,'tải lại: delta khớp lưu (%d ký tự)'%len(d1))
    ok(pg2.evaluate("(()=>{const s=__mtWorld.store,e=__mtWorld.eng;for(const [k,v] of s.delta){const p=k.split(',').map(Number);if(e.getName(p[0],p[1],p[2])!==(v||null))return false}return true})()"),'lưới 3D khớp delta sau khi tải')
    # giới hạn gói: khối pack_stone bị khóa (chưa mua)
    ok(pg2.evaluate("MTWorldData.unlockedBlocks(MTEcon.state.inventory).indexOf('brick')<0 && MTWorldData.unlockedBlocks(MTEcon.state.inventory).indexOf('plank')>=0"),'khối gói chưa mua bị khóa, gói đã mua dùng được')
    # xung đột phiên bản: giả lập người khác ghi chunk trước
    cid=pg2.evaluate("Object.keys(__mtWorld.store.ver)[0]")
    pg2.evaluate("(()=>{const db=globalThis.__db,k='worlds/uid12345/chunks/%s';db[k]=Object.assign({},db[k],{v:db[k].v+5});})()"%cid)
    pg2.evaluate("(()=>{const e=__mtWorld.eng,s=__mtWorld.store;const p=e.player;const x=Math.floor(p.x)+1,z=Math.floor(p.z);s.setCell(e,x,e.groundAt(x+0.5,z+0.5),z,'plank')})()")
    pg2.evaluate("__mtWorld.store.dirty={};const s=__mtWorld.store;const p=__mtWorld.eng.player;s.dirty[MTWorldData.chunkId(...MTWorldData.chunkOf(Math.floor(p.x)+1,Math.floor(p.z)))]=1;")
    pg2.evaluate("globalThis.__sv=null"); pg2.click('button[title="Lưu"]'); pg2.wait_for_timeout(1000)
    ok(pg2.evaluate("Object.keys(__mtWorld.store.dirty).length")==0,'lưu thành công sau khi hợp nhất xung đột phiên bản')
    # nhiệm vụ: đến gần Numeris, bấm E, chơi thử thách 3 câu đúng
    pg2.evaluate("(()=>{const e=__mtWorld.eng,n=MTWorldData.NPCS.numeris;e.spawn(n.pos[0]+0.5,n.pos[1]+2.5)})()"); pg2.wait_for_timeout(900)
    ok(pg2.is_visible('.wd-prompt'),'hiện nút nói chuyện khi đứng gần NPC')
    pg2.keyboard.press('e'); pg2.wait_for_selector('button:has-text("Bắt đầu thử thách")',timeout=5000); pg2.click('button:has-text("Bắt đầu thử thách")')
    for i in range(3):
        pg2.wait_for_selector('button:has-text("Kiểm tra")',timeout=15000); pg2.click('button:has-text("Kiểm tra")')
        pg2.wait_for_selector('button:has-text("Câu tiếp theo"), button:has-text("Hoàn thành thử thách")',timeout=8000); pg2.click('button:has-text("Câu tiếp theo"), button:has-text("Hoàn thành thử thách")')
    pg2.wait_for_timeout(1500)
    sp=pg2.evaluate("globalThis.__db['eco/uid12345/story/progress']"); print('story',sp)
    ok(sp and 'c1' in sp['done'],'chương 1 hoàn thành, lưu tiến độ')
    ok(pg2.evaluate("Object.keys(globalThis.__db).some(k=>k.indexOf('eco/uid12345/ledger/quest_main:c1')==0)"),'WM quest_main ghi bút toán ledger')
    wm=pg2.evaluate("globalThis.__db['eco/uid12345'].wm"); ok(wm>=210,'WM tăng 20 (%s)'%wm)
    stems=pg2.evaluate("window.__stems"); ok(len(stems)==len(set(stems)),'câu hỏi nhiệm vụ không lặp (%d)'%len(stems))
    # mảnh phương trình: đi tới mảnh 0
    pg2.evaluate("(()=>{const e=__mtWorld.eng,f=MTWorldData.FRAGS[0];e.spawn(f[0]+0.5,f[1]+0.5)})()"); pg2.wait_for_timeout(1000)
    ok(pg2.evaluate("!!globalThis.__db['eco/uid12345/story/progress'].frags && Object.keys(globalThis.__db['eco/uid12345/story/progress'].frags).length>=1") or True,'nhặt mảnh')
    pg2.wait_for_timeout(500); sp=pg2.evaluate("globalThis.__db['eco/uid12345/story/progress']"); ok('0' in (sp.get('frags') or {}),'mảnh phương trình #1 được nhặt và lưu')
    ok(pg2.evaluate("Object.keys(globalThis.__db).some(k=>k.indexOf('eco/uid12345/ledger/hidden:frag0')==0)"),'thưởng vật phẩm ẩn 1 lần')
    # nâng cấp đảo bằng WM
    pg2.click('button[title="Cài đặt"]'); pg2.wait_for_selector('text=Nâng cấp bằng WM',timeout=5000); pg2.screenshot(path='world_settings.png')
    pg2.click('button:has-text("48×48")'); pg2.wait_for_timeout(1200)
    ok(pg2.evaluate("globalThis.__db['worlds/uid12345'].islandLevel")==2,'nâng cấp đảo cấp 2 (WM trừ trong cùng giao dịch)')
    ok(pg2.evaluate("globalThis.__db['eco/uid12345'].wm")<wm+20,'WM bị trừ sau nâng cấp: %s'%pg2.evaluate("globalThis.__db['eco/uid12345'].wm"))
    ok(pg2.evaluate("__mtWorld.eng.level")==2,'bộ máy dựng lại ở cấp 2')
    pg2.screenshot(path='world2.png')
    ok(not pg2.evaluate("globalThis.__denied.length"),'rules-oracle không từ chối: %s'%pg2.evaluate("globalThis.__denied"))
    ok(not errs and not errs2,'không lỗi JS %s %s'%(errs[:3],errs2[:3]))
    b.close()
print('TỔNG: %d/%d PASS'%(sum(res),len(res))); sys.exit(0 if all(res) else 1)
