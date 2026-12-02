#!/usr/bin/env node
import assert from 'node:assert/strict';
import http from 'node:http';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const outDir = path.join(root, 'artifacts', 'study-rooms-qa');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.db': 'application/octet-stream',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

function startServer(dir) {
  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url || '/', 'http://127.0.0.1');
      if (u.pathname === '/ai') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, ready: true, requireCode: false, valid: true }));
        return;
      }
      let rel = decodeURIComponent(u.pathname);
      if (rel === '/') rel = '/index.html';
      const safePath = path.resolve(dir, '.' + rel);
      if (!safePath.startsWith(dir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      const st = await stat(safePath);
      const filePath = st.isDirectory() ? path.join(safePath, 'index.html') : safePath;
      const ext = path.extname(filePath).toLowerCase();
      const body = await readFile(filePath);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      res.end(body);
    } catch {
      res.writeHead(404);
      res.end('Not found');
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

const FB_APP = 'export const initializeApp=c=>({c});';
const FB_AUTH =
  'export const getAuth=()=>({currentUser:{uid:"uid_nhatluong",email:"nhatluonggamer@gmail.com",displayName:"Nhật Lương",isAnonymous:false}});' +
  'export const onAuthStateChanged=(a,cb)=>{cb({uid:"uid_nhatluong",email:"nhatluonggamer@gmail.com",emailVerified:true,displayName:"Nhật Lương",isAnonymous:false});};' +
  'export const signInAnonymously=async()=>({user:{uid:"uid_anon",isAnonymous:true}});export const signOut=async()=>{};export const updateProfile=async()=>{};' +
  'export class GoogleAuthProvider{}export const EmailAuthProvider={credential:(e,p)=>({e,p})};export const linkWithCredential=async(u)=>({user:u});export const linkWithPopup=async(u)=>({user:u});export const sendEmailVerification=async()=>{};';
const FB_ST = 'export const getStorage=()=>({});';
const FB_FS = `const db=(globalThis.__db=globalThis.__db||{
  'userProfiles/uid_nhatluong':{uid:'uid_nhatluong',name:'Nhật Lương',email:'nhatluonggamer@gmail.com',className:'12A1',school:'THPT Nguyễn Du',createdAt:1},
  'publicUsers/uid_nhatluong':{uid:'uid_nhatluong',name:'Nhật Lương',className:'12A1',school:'THPT Nguyễn Du'},
  'ecoPublic/uid_nhatluong':{uid:'uid_nhatluong',hidden:false,name:'Nhật Lương',className:'12A1',school:'THPT Nguyễn Du',hiRank:5,pr:88.5,rank:5,mastered:14,attempts:9,best10:9.6},
  'eco/uid_nhatluong':{pp:500,wm:200,ppTotal:500,ppSeason:0,season:'S0',updatedAt:1,createdAt:1}
});
const subs=(globalThis.__subs=globalThis.__subs||[]);
const notify=()=>{subs.slice().forEach(fn=>{try{fn();}catch(_){}});};
const P=a=>a.join('/');export const getFirestore=()=>({});export const doc=(d,...a)=>({k:a.length===1?a[0]:P(a)});export const collection=(d,...a)=>({c:P(a)});export const orderBy=(f,dir)=>({o:[f,dir]});export const limit=n=>({l:n});export const where=(f,op,v)=>({w:[f,op,v]});export const query=(c,...m)=>Object.assign({},c,{m});
const kids=c=>Object.keys(db).filter(k=>k.startsWith(c+'/')&&k.slice(c.length+1).indexOf('/')<0);
const evalQuery=(q)=>{let ks=kids(q.c);let rows=ks.map(k=>({id:k.split('/').pop(),data:()=>db[k],ref:{k}}));if(q.m){for(const mod of q.m){if(mod&&mod.w){const[f,op,v]=mod.w;if(op==='==')rows=rows.filter(r=>r.data()&&r.data()[f]===v);}}}return{docs:rows,forEach:f=>rows.forEach(f),size:rows.length,empty:!rows.length};};
export const getDocs=async(q)=>evalQuery(q);
export const getDoc=async(r)=>({exists:()=>!!db[r.k],data:()=>db[r.k],id:r.k.split('/').pop()});
export const setDoc=async(r,d,o)=>{db[r.k]=(o&&o.merge)?Object.assign({},db[r.k]||{},d):d;notify();};
export const addDoc=async(c,d)=>{const id='doc_'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);const k=c.c+'/'+id;db[k]=d;notify();return{id,k};};
export const deleteDoc=async(r)=>{delete db[r.k];notify();};
export const updateDoc=async(r,d)=>{db[r.k]=Object.assign({},db[r.k]||{},d);notify();};
export const serverTimestamp=()=>Date.now();
export const runTransaction=async(d,fn)=>{const tx={get:async r=>({exists:()=>!!db[r.k],data:()=>db[r.k],id:r.k.split('/').pop()}),set:(r,v,o)=>{db[r.k]=(o&&o.merge)?Object.assign({},db[r.k]||{},v):v;return tx;},update:(r,v)=>{db[r.k]=Object.assign({},db[r.k]||{},v);return tx;},delete:(r)=>{delete db[r.k];return tx;}};const out=await fn(tx);notify();return out;};
export const onSnapshot=(q,cb)=>{const run=()=>{if(q.k){cb({id:q.k.split('/').pop(),exists:()=>!!db[q.k],data:()=>db[q.k]});}else{cb(evalQuery(q));}};subs.push(run);setTimeout(run,10);return()=>{const i=subs.indexOf(run);if(i>=0)subs.splice(i,1);};};
export const getCountFromServer=async()=>({data:()=>({count:0})});export const writeBatch=()=>({set:()=>({}),update:()=>({}),delete:()=>({}),commit:async()=>{}});export const increment=n=>n;export const arrayUnion=(...a)=>a;export const arrayRemove=(...a)=>a;export const startAfter=()=>({});`;

function installMocks(context) {
  return context.route('**/*', (route) => {
    const u = route.request().url();
    if (u.includes('gstatic.com/firebasejs')) {
      const body = u.includes('firebase-app')
        ? FB_APP
        : u.includes('firebase-auth')
          ? FB_AUTH
          : u.includes('storage')
            ? FB_ST
            : FB_FS;
      return route.fulfill({ status: 200, contentType: 'text/javascript', body, headers: { 'access-control-allow-origin': '*' } });
    }
    if (u.startsWith('http://127.0.0.1')) return route.continue();
    return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
  });
}

async function main() {
  await mkdir(outDir, { recursive: true });
  const server = await startServer(distDir);
  const port = server.address().port;
  const baseUrl = `http://127.0.0.1:${port}`;
  const browser = await chromium
    .launch({
      channel: 'chromium',
      args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
    })
    .catch(() =>
      chromium.launch({
        args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
      })
    );

  try {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 820 }, permissions: ['microphone', 'camera'] });
    await installMocks(ctx);
    const page = await ctx.newPage();

    // Provide a synthetic 1280x720 desktop screen stream for `navigator.mediaDevices.getDisplayMedia` in headless QA
    await page.addInitScript(() => {
      if (navigator.mediaDevices) {
        navigator.mediaDevices.getDisplayMedia = async () => {
          const c = document.createElement('canvas');
          c.width = 1280;
          c.height = 720;
          const x = c.getContext('2d');
          x.fillStyle = '#0F172A';
          x.fillRect(0, 0, 1280, 720);
          x.fillStyle = '#38BDF8';
          x.font = 'bold 42px sans-serif';
          x.fillText('Màn hình máy tính đang chia sẻ — Đề Toán 12', 90, 220);
          x.fillStyle = '#F8FAFC';
          x.font = '32px serif';
          x.fillText('f(x) = x^3 - 3x + 2  =>  Cực đại tại x = -1', 90, 310);
          return c.captureStream(15);
        };
      }
    });

    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error' && !/fonts\.googleapis|fonts\.gstatic/i.test(m.text())) errors.push(m.text());
    });

    // 1. Open `#/rooms` Lobby
    await page.goto(`${baseUrl}/#/rooms`, { waitUntil: 'networkidle' });
    await page.locator('h1', { hasText: 'Phòng học nhóm' }).waitFor({ state: 'visible', timeout: 15000 });
    await page.waitForTimeout(450); // Let entry transition settle for crisp screenshot
    await page.screenshot({ path: path.join(outDir, 'desktop-rooms-lobby.png') });

    // 2. Create a Study Room & Enter Live Call (`#/room/:id`)
    await page.locator('button', { hasText: 'Giải đề chuẩn THPT 2025' }).click();
    await page.locator('button', { hasText: 'Mở phòng & Bắt đầu gọi' }).click();
    await page.waitForURL(/#\/room\/room_/, { timeout: 10000 });
    await page.locator('.sr-dock').waitFor({ state: 'visible' });

    // 3. Click "Chia sẻ màn hình" and verify Spotlight Screen-Share Stage activates!
    await page.locator('.sr-dock button', { hasText: 'Chia sẻ màn hình' }).click();
    await page.locator('.sr-spotlight-wrap video').waitFor({ state: 'visible', timeout: 10000 });
    assert.ok((await page.locator('.sr-spotlight-bar').innerText()).includes('Màn hình của'));
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(outDir, 'desktop-room-screenshare.png') });

    // 4. Send a KaTeX math formula in Room Chat & test Collaborative Math Whiteboard
    await page.locator('.sr-chat-form input').fill('Ta xét đạo hàm $y\' = 3x^2 - 3 = 0$');
    await page.locator('.sr-chat-form button').click();
    await page.locator('.sr-chat-log .katex').first().waitFor({ state: 'visible', timeout: 10000 });

    await page.locator('.sr-dock button', { hasText: 'Bảng nháp' }).click();
    await page.locator('.sr-canvas-box canvas').waitFor({ state: 'visible' });
    const box = await page.locator('.sr-canvas-box canvas').boundingBox();
    await page.mouse.move(box.x + 120, box.y + 220);
    await page.mouse.down();
    await page.mouse.move(box.x + 260, box.y + 110);
    await page.mouse.move(box.x + 420, box.y + 240);
    await page.mouse.up();
    await page.screenshot({ path: path.join(outDir, 'desktop-room-whiteboard.png') });

    // 5. Navigate to `#/exams` WITHOUT hanging up -> verify Floating Mini-Call Bar stays alive!
    await page.goto(`${baseUrl}/#/exams`, { waitUntil: 'networkidle' });
    await page.locator('.sr-mini-bar').waitFor({ state: 'visible', timeout: 10000 });
    await page.locator('.sr-mini-bar button', { hasText: 'Về phòng gọi' }).click();
    await page.waitForURL(/#\/room\/room_/, { timeout: 10000 });

    assert.deepEqual(errors, [], `Desktop errors: ${JSON.stringify(errors)}`);
    await ctx.close();

    // 6. Mobile 375x812 Responsive Check
    const mobCtx = await browser.newContext({ ...devices['iPhone 13 Mini'], viewport: { width: 375, height: 812 } });
    await installMocks(mobCtx);
    const mobPage = await mobCtx.newPage();
    await mobPage.goto(`${baseUrl}/#/rooms`, { waitUntil: 'networkidle' });
    await mobPage.locator('h1', { hasText: 'Phòng học nhóm' }).waitFor({ state: 'visible', timeout: 15000 });
    const overflow = await mobPage.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    assert.ok(overflow.scrollWidth <= overflow.innerWidth + 1, `Mobile horizontal overflow: ${JSON.stringify(overflow)}`);
    await mobPage.waitForTimeout(450);
    await mobPage.screenshot({ path: path.join(outDir, 'mobile-rooms-lobby.png') });
    await mobCtx.close();

    console.log('STUDY_ROOMS_E2E_QA_PASSED:', JSON.stringify({ passed: true, mobileViewport: overflow }));
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
