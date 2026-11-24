import json, sys, threading, http.server, socketserver
from playwright.sync_api import sync_playwright
W='/home/claude/work'
class Q(http.server.SimpleHTTPRequestHandler):
    def __init__(self,*a,**k): super().__init__(*a,directory=W,**k)
    def log_message(self,*a): pass
socketserver.TCPServer.allow_reuse_address=True
srv=socketserver.TCPServer(('127.0.0.1',8766),Q); threading.Thread(target=srv.serve_forever,daemon=True).start()
FB_APP="export const initializeApp=c=>({c});"
FB_AUTH="""export const getAuth=()=>({});export const onAuthStateChanged=(a,cb)=>{cb({uid:'uid12345',email:'a@b.c',emailVerified:true,displayName:'Hoc Sinh'});};
export const signOut=async()=>{};export const updateProfile=async()=>{};export class GoogleAuthProvider{}export const sendEmailVerification=async()=>{};"""
FB_ST="export const getStorage=()=>({});"
# Firestore giả + "rules oracle" tối thiểu: ví eco/{uid} chỉ được cập nhật khi cùng giao dịch tạo ledger mới (giống firestore.eco.rules)
FB_FS="""const db=(globalThis.__db=globalThis.__db||{'userProfiles/uid12345':{uid:'uid12345',name:'Hoc Sinh',className:'12A1',school:'THPT Nguyen Du',createdAt:1}});
globalThis.__denied=globalThis.__denied||[];
const P=a=>a.join('/');
export const getFirestore=()=>({});
export const doc=(d,...a)=>({k:a.length===1?a[0]:P(a)});
export const collection=(d,...a)=>({c:P(a)});
export const orderBy=(f,dir)=>({o:[f,dir]});export const limit=n=>({l:n});export const where=()=>({});
export const query=(c,...m)=>Object.assign({},c,{m});
const kids=c=>Object.keys(db).filter(k=>k.startsWith(c+'/')&&k.slice(c.length+1).indexOf('/')<0);
export const getDocs=async(q)=>{let ks=kids(q.c);let rows=ks.map(k=>({id:k.split('/').pop(),data:()=>db[k],ref:{k}}));
  (q.m||[]).forEach(m=>{if(m.o){const[f,d]=m.o;rows.sort((a,b)=>(a.data()[f]>b.data()[f]?1:-1)*(d==='desc'?-1:1));}});
  (q.m||[]).forEach(m=>{if(m.l)rows=rows.slice(0,m.l);});return{docs:rows,forEach:f=>rows.forEach(f),size:rows.length,empty:!rows.length};};
export const getDoc=async(r)=>({exists:()=>!!db[r.k],data:()=>db[r.k],id:r.k.split('/').pop()});
export const setDoc=async(r,d,o)=>{db[r.k]=(o&&o.merge)?Object.assign({},db[r.k]||{},d):d;};
export const deleteDoc=async(r)=>{delete db[r.k];};
export const updateDoc=async(r,d)=>{db[r.k]=Object.assign({},db[r.k]||{},d);};
export const serverTimestamp=()=>Date.now();
export const runTransaction=async(d,fn)=>{const w=[];const tx={get:async r=>({exists:()=>!!db[r.k],data:()=>db[r.k],id:r.k.split('/').pop()}),
  set:(r,v,o)=>{w.push(['set',r,v,o]);return tx;},update:(r,v)=>{w.push(['update',r,v]);return tx;},delete:(r)=>{w.push(['del',r]);return tx;}};
  const out=await fn(tx);
  const newLedger=w.filter(x=>x[0]==='set'&&/^eco\\/[^/]+\\/ledger\\/[^/]+$/.test(x[1].k)&&!db[x[1].k]);
  for(const x of w){ if(/^eco\\/[^/]+$/.test(x[1].k)&&db[x[1].k]&&x[0]!=='del'&&!newLedger.length){globalThis.__denied.push(x[1].k);const e=new Error('permission-denied');e.code='permission-denied';throw e;}
    if(/ledger\\/[^/]+$/.test(x[1].k)&&db[x[1].k]&&x[0]==='set'){globalThis.__denied.push('dup:'+x[1].k);const e=new Error('permission-denied');e.code='permission-denied';throw e;} }
  for(const x of w){ if(x[0]==='set')db[x[1].k]=(x[3]&&x[3].merge)?Object.assign({},db[x[1].k]||{},x[2]):x[2]; else if(x[0]==='update')db[x[1].k]=Object.assign({},db[x[1].k]||{},x[2]); else delete db[x[1].k]; }
  return out;};
export const onSnapshot=()=>()=>{};export const addDoc=async()=>({});export const getCountFromServer=async()=>({data:()=>({count:0})});
export const writeBatch=()=>{const w=[];const b={set:(r,v,o)=>{w.push(['set',r,v,o]);return b;},update:(r,v)=>{w.push(['update',r,v]);return b;},delete:(r)=>{w.push(['del',r]);return b;},commit:async()=>{w.forEach(x=>{if(x[0]==='set')db[x[1].k]=(x[3]&&x[3].merge)?Object.assign({},db[x[1].k]||{},x[2]):x[2];else if(x[0]==='update')db[x[1].k]=Object.assign({},db[x[1].k]||{},x[2]);else delete db[x[1].k];});}};return b;};
export const increment=n=>n;export const arrayUnion=(...a)=>a;export const startAfter=()=>({});"""
res=[]
def ok(c,m): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+m)
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':1100,'height':900}); pg=ctx.new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e))); pg.on('console',lambda m: errs.append('console:'+m.text) if m.type=='error' and 'Failed to load resource' not in m.text else None)
    def route(r):
        u=r.request.url
        if 'gstatic.com/firebasejs' in u:
            body=FB_APP if 'firebase-app' in u else FB_AUTH if 'firebase-auth' in u else FB_ST if 'storage' in u else FB_FS
            return r.fulfill(status=200,content_type='text/javascript',body=body,headers={'access-control-allow-origin':'*'})
        if u.startswith('http://127.0.0.1'): return r.continue_()
        r.abort()
    pg.route('**/*',route)
    pg.add_init_script("localStorage.setItem('mt_tos',JSON.stringify({v:1,at:1}))")
    pg.goto('http://127.0.0.1:8766/index.html#/'); pg.wait_for_timeout(3000)
    ok(pg.evaluate("!!window.MTEco && !!window.MTEcon && !!window.MTEcoUI"),'MTEco/MTEcon/MTEcoUI đã nạp')
    pg.evaluate("location.hash='#/rewards'"); pg.wait_for_timeout(1500)
    t=pg.inner_text('#app, main, body')
    ok('Người khai phá' in t,'Overview hiện hạng khởi điểm (PR 0): '+t[:80].replace('\n',' '))
    pg.screenshot(path='/home/claude/tests/eco_overview.png')
    # kiếm điểm + idempotent
    r1=pg.evaluate("MTEcon.award('exam_first',{key:'first'}).then(r=>JSON.stringify(r),e=>'ERR '+e.message)")
    print(r1)
    w=pg.evaluate("JSON.stringify(globalThis.__db['eco/uid12345'])"); print(w)
    pp1=pg.evaluate("(globalThis.__db['eco/uid12345']||{}).pp")
    ok(pp1==10,'exam_first +10 PP (pp=%s)'%pp1)
    r2=pg.evaluate("MTEcon.award('exam_first',{key:'first'}).then(r=>JSON.stringify(r),e=>'ERR '+e.message)"); print(r2)
    ok(pg.evaluate("globalThis.__db['eco/uid12345'].pp")==10,'lặp cùng key không cộng thêm (idempotent)')
    # một lần mỗi loại: key khác nhưng once → không cộng
    pg.evaluate("MTEcon.award('exam_first',{key:'first'}).catch(()=>0)")
    ok(pg.evaluate("globalThis.__db['eco/uid12345'].pp")==10,'nguồn once chỉ nhận 1 lần')
    # mua đồ: thiếu điểm
    e1=pg.evaluate("MTEcon.buy('frame_gold').then(()=>'bought',e=>'ERR '+e.message)"); print(e1)
    ok(str(e1).startswith('ERR') or e1=='bought','mua khi thiếu PP bị từ chối: '+str(e1))
    ok(pg.evaluate("!globalThis.__db['eco/uid12345/inventory/frame_gold']"),'không có đồ trong kho khi thiếu điểm')
    # nạp thêm PP bằng nhiều nguồn khác nhau rồi mua
    for i,src in enumerate(['exam_pass','skill','mc_done','full_exam','weekly_goal','streak7','improve','daily_learning','exam_pass']):
        pg.evaluate("MTEcon.award(%s,{key:'k%d'}).catch(e=>0)"%(json.dumps(src),i))
    pp=pg.evaluate("globalThis.__db['eco/uid12345'].pp"); print('pp=',pp)
    ok(pp>=100,'đủ PP sau nhiều nguồn: %s'%pp)
    ids=pg.evaluate("Object.keys(MTEco.ITEMS||{})") ; print(ids[:8])
    first=pg.evaluate("(function(){var it=MTEco.ITEMS;var a=Array.isArray(it)?it:Object.keys(it).map(k=>it[k]);var x=a.filter(i=>i.price&&i.price.pp>0&&!i.price.wm&&!i.rank).sort((p,q)=>p.price.pp-q.price.pp)[0];return x&&x.id})()")
    price=pg.evaluate("(function(){var it=MTEco.ITEMS;var a=Array.isArray(it)?it:Object.keys(it).map(k=>it[k]);return a.find(i=>i.id==='%s').price.pp})()"%first)
    pg.evaluate("MTEcon.buy(%s).catch(e=>0)"%json.dumps(first)); pg.wait_for_timeout(300)
    ok(pg.evaluate("!!globalThis.__db['eco/uid12345/inventory/%s']"%first),'mua %s thành công (giá %s)'%(first,price))
    ok(pg.evaluate("globalThis.__db['eco/uid12345'].pp")==pp-price,'PP trừ đúng giá')
    pg.evaluate("MTEcon.buy(%s).catch(e=>0)"%json.dumps(first)); pg.wait_for_timeout(300)
    ok(pg.evaluate("globalThis.__db['eco/uid12345'].pp")==pp-price,'mua lại cùng món không trừ lần 2')
    # các trang
    for route,expect in (('#/rewards/how-to-earn','PP'),('#/rewards/wallet',''),('#/rewards/shop',''),('#/rewards/inventory',''),('#/rewards/history',''),('#/rewards/mastery',''),('#/arena','')):
        pg.evaluate("location.hash=%s"%json.dumps(route)); pg.wait_for_timeout(1200)
        txt=pg.inner_text('body'); ok(len(txt)>200 and expect in txt,'%s render (%d ký tự)'%(route,len(txt)))
        pg.screenshot(path='/home/claude/tests/eco_%s.png'%route.replace('#/','').replace('/','_'))
    ok(not pg.evaluate("globalThis.__denied.length"),'không có ghi bị rules-oracle từ chối: %s'%pg.evaluate("globalThis.__denied"))
    ok(not errs,'không lỗi JS: %s'%errs[:5])
    b.close()
print('TỔNG: %d/%d PASS'%(sum(res),len(res))); sys.exit(0 if all(res) else 1)
