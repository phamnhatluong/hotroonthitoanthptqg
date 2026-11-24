exec(open('eco_ui_test.py').read().split("res=[]")[0])
res=[]
def ok(c,m): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+m)
PATCH="""(function(){window.__cor={};window.__stems=[];window.__wrongNext=0;
var og=App.get;App.get=function(u){var r=og.apply(this,arguments);if(String(u).indexOf('/api/practice/next')<0)return r;
 return r.then(async function(q){window.__stems.push(q.stem);var rv=await App.post('/api/practice/answer',{questionId:q.id,answer:{choice:0}});window.__cor[q.id]=rv.correct?0:rv.reveal.correct;return q;});};
var oq=App.questionBlock;App.questionBlock=function(item,opts){var b=oq.apply(this,arguments);if(opts&&opts.readOnly)return b;var id=item.question.id;
 b.getAnswer=function(){var c=window.__cor[id];if(window.__wrongNext>0){window.__wrongNext--;c=(c+1)%4;}return {choice:c};};return b;};})()"""
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'])
    pg=b.new_context(viewport={'width':1100,'height':900}).new_page(); errs=[]
    pg.on('pageerror',lambda e:errs.append(str(e)))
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
    pg.evaluate(PATCH)
    pg.evaluate("MTEco.SKILLS.forEach(s=>{s.types=['mcq']})")
    sk=pg.evaluate("MTEco.SKILLS[0].id"); key=pg.evaluate("MTEco.skillKey(%r)"%sk)
    def run_round(wrong=0):
        if wrong: pg.evaluate("window.__wrongNext=%d"%wrong)
        for i in range(5):
            pg.wait_for_selector('button:has-text("Kiểm tra đáp án")',timeout=15000); pg.click('button:has-text("Kiểm tra đáp án")')
            try: pg.wait_for_selector('button:has-text("Câu tiếp theo"), button:has-text("Xem kết quả vòng")',timeout=8000)
            except Exception: pg.screenshot(path='/home/claude/tests/eco_mc_fail.png'); print(pg.inner_text('body')[-600:]); raise
            pg.click('button:has-text("Câu tiếp theo"), button:has-text("Xem kết quả vòng")')
    def start(): pg.evaluate("location.hash='#/rewards/mastery/%s'"%key); pg.wait_for_timeout(1500); pg.click('button:has-text("Bắt đầu vòng 1")')
    # Lần 1: vòng 1 sai 1 câu -> không qua, dừng
    start(); run_round(wrong=1); pg.wait_for_selector('text=Chưa đạt lần này',timeout=15000)
    m=pg.evaluate("globalThis.__db['eco/uid12345/mastery/'+MTEco.skillKey(%r)]"%sk); print('mastery sau lần 1:',m)
    ok(pg.evaluate("MTEco.masteryOf(%s)"%json.dumps(m))==0,'vòng 1 sai → chưa tính làm chủ (M=0)')
    ok(pg.evaluate("(globalThis.__db['eco/uid12345']||{}).pp||0")<=3,'chưa thưởng PP kỹ năng (chỉ Daily Learning tối đa 3)')
    # Lần 2: vòng 1 đúng, vòng 2 sai 1 -> r1 (M=0.5)
    pg.click('a:has-text("Thử lại")'); pg.wait_for_timeout(800); pg.click('button:has-text("Bắt đầu vòng 1")')
    run_round(); pg.wait_for_selector('text=Vòng 1: 5/5',timeout=15000); pg.click('button:has-text("vòng 2")'); run_round(wrong=1); pg.wait_for_selector('text=Qua vòng 1',timeout=15000)
    m=pg.evaluate("globalThis.__db['eco/uid12345/mastery/'+MTEco.skillKey(%r)]"%sk)
    ok(pg.evaluate("MTEco.masteryOf(%s)"%json.dumps(m))==0.5,'qua vòng 1, trượt vòng 2 → M=0.5: %s'%m)
    pr=pg.evaluate("MTEco.perfectRate({[%r]:%s})"%(sk,json.dumps(m))); print('PR',pr)
    ok(0<pr<5,'PR > 0 nhưng nhỏ (mẫu số cố định 34 kỹ năng): %s'%pr)
    # Lần 3: cả hai vòng 5/5 -> mastered + PP kỹ năng 10
    pg.click('a:has-text("Thử lại")'); pg.wait_for_timeout(800); pg.click('button:has-text("Bắt đầu vòng 1")')
    run_round(); pg.wait_for_selector('text=Vòng 1: 5/5',timeout=15000); pg.click('button:has-text("vòng 2")'); run_round(); pg.wait_for_selector('text=Đã làm chủ',timeout=15000)
    m=pg.evaluate("globalThis.__db['eco/uid12345/mastery/'+MTEco.skillKey(%r)]"%sk)
    ok(pg.evaluate("MTEco.masteryOf(%s)"%json.dumps(m))==1,'cả 2 vòng 5/5 → mastered')
    ok(pg.evaluate("globalThis.__db['eco/uid12345'].pp")>=10,'nhận PP kỹ năng: pp=%s'%pg.evaluate("globalThis.__db['eco/uid12345'].pp"))
    stems=pg.evaluate("window.__stems"); print(len(stems),'câu, trùng:',len(stems)-len(set(stems)))
    ok(len(stems)==len(set(stems)),'không câu nào lặp lại giữa các vòng/lần thử (%d câu)'%len(stems))
    ok(pg.evaluate("!!globalThis.__db['eco/uid12345/ledger/skill:'+MTEco.skillKey(%r).toLowerCase()]||Object.keys(globalThis.__db).some(k=>k.indexOf('eco/uid12345/ledger/skill:')==0)"%sk),'có bút toán ledger skill')
    pg.screenshot(path='/home/claude/tests/eco_mc_done.png')
    ok(not pg.evaluate("globalThis.__denied.length"),'rules-oracle không từ chối: %s'%pg.evaluate("globalThis.__denied"))
    ok(not errs,'không lỗi JS %s'%errs[:3])
    b.close()
print('TỔNG: %d/%d PASS'%(sum(res),len(res))); sys.exit(0 if all(res) else 1)
