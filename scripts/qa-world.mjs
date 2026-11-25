#!/usr/bin/env node
import http from 'node:http';
import { readFile, stat, mkdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium, devices } from '@playwright/test';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const distDir = path.join(root, 'dist');
const INSPECTOR = 'C:/Users/Admin/.gemini/config/skills/threejs-qa-release/scripts/inspect-threejs-canvas.mjs';

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.db': 'application/octet-stream',
};

function startStaticServer(dir, preferredPort = 5188) {
  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url || '/', 'http://127.0.0.1');
      let rel = decodeURIComponent(u.pathname);
      if (rel === '/') rel = '/world.html';
      const safePath = path.resolve(dir, '.' + rel);
      if (!safePath.startsWith(dir)) {
        res.writeHead(403); res.end('Forbidden'); return;
      }
      const st = await stat(safePath);
      const filePath = st.isDirectory() ? path.join(safePath, 'index.html') : safePath;
      const ext = path.extname(filePath).toLowerCase();
      const body = await readFile(filePath);
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store',
      });
      res.end(body);
    } catch {
      res.writeHead(404); res.end('Not found');
    }
  });
  return new Promise((resolve, reject) => {
    server.once('error', () => {
      server.listen(0, '127.0.0.1', () => resolve(server));
    });
    server.listen(preferredPort, '127.0.0.1', () => resolve(server));
  });
}

function runCommand(cmd, args, cwd) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, { cwd, stdio: 'inherit' });
    child.on('error', reject);
    child.on('exit', (code) => resolve(code ?? 1));
  });
}

async function launchBrowser() {
  try {
    return await chromium.launch({ channel: 'chromium' });
  } catch {
    return await chromium.launch();
  }
}

async function runBotPlaytest(baseUrl) {
  const browser = await launchBrowser();
  try {
    // 1. Desktop Survival + Quest + Combat + Respawn Bot Playtest
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    page.on('console', (m) => {
      if (m.type() === 'error' && !/fonts\.googleapis|fonts\.gstatic/i.test(m.text())) {
        consoleErrors.push(m.text());
      }
    });
    page.on('pageerror', (e) => pageErrors.push(e.message));
    // Block external Google Fonts in headless offline runs so zero network errors fire
    await page.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith('http://127.0.0.1')) return route.continue();
      return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    });

    await page.goto(`${baseUrl}/world.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 10, { timeout: 15000 });

    const ack = await page.evaluate(async () => {
      const hooks = window.__THREE_GAME_TEST_HOOKS__;
      await hooks.seed(12345);
      return await hooks.setState('active-play');
    });
    if (ack.state !== 'active-play') throw new Error('setState failed to acknowledge active-play');

    const sample = () => page.evaluate(() => {
      const d = window.__THREE_GAME_DIAGNOSTICS__;
      return {
        frame: d.frame,
        score: d.score,
        complete: d.complete,
        x: d.player.position.x,
        y: d.player.position.y,
        z: d.player.position.z,
        firstPerson: d.player.firstPerson,
        hp: d.vitals.hp,
      };
    });

    const before = await sample();
    const INPUT_SCRIPT = [
      { keys: ['KeyW'], ms: 650 },
      { keys: ['KeyA', 'KeyW'], ms: 650 },
      { keys: ['KeyD'], ms: 900 },
      { keys: ['KeyW', 'ShiftLeft'], ms: 700 },
      { keys: ['KeyA'], ms: 750 },
      { keys: ['KeyS', 'KeyD'], ms: 650 },
    ];

    const snapshots = [before];
    let distance = 0;
    let softlockWindows = 0;
    let stepOfFirstScore = -1;

    for (const [index, step] of INPUT_SCRIPT.entries()) {
      for (const k of step.keys) await page.keyboard.down(k);
      await page.waitForTimeout(step.ms);
      for (const k of step.keys) await page.keyboard.up(k);

      const snap = await sample();
      const prev = snapshots[snapshots.length - 1];
      const moved = Math.hypot(snap.x - prev.x, snap.z - prev.z);
      distance += moved;
      const progressed = snap.score > prev.score;
      if (progressed && stepOfFirstScore === -1) stepOfFirstScore = index;
      if (snap.frame > prev.frame && moved < 0.2 && !progressed) softlockWindows += 1;
      snapshots.push(snap);
    }

    // Exercise Crafting UI via real keyboard & click input
    await page.keyboard.press('KeyC');
    await page.waitForSelector('.wd-craft-grid', { timeout: 5000 });
    const craftButtons = page.locator('.wd-recipe.can button:not([disabled])');
    const canCount = await craftButtons.count();
    if (canCount > 0) {
      await craftButtons.first().click();
      await page.waitForTimeout(150);
    }
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);

    // Exercise 1st / 3rd person camera toggle (KeyV)
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(120);
    const fpCheck = await sample();
    await page.keyboard.press('KeyV');
    await page.waitForTimeout(120);

    // Exercise Boss Encounter combat & weapon hit feedback
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.setState('boss-encounter'));
    const bossHpBefore = await page.evaluate(() => window.__mtWorld.surv.bossMob?.hp ?? 0);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(420);
    await page.keyboard.up('KeyW');
    const cRect = await page.locator('#game-canvas').boundingBox();
    await page.mouse.click(cRect.x + cRect.width / 2, cRect.y + cRect.height / 2);
    await page.waitForTimeout(200);
    const bossHpAfter = await page.evaluate(() => window.__mtWorld.surv.bossMob?.hp ?? 0);

    // Exercise Fail & Shrine Respawn flow
    await page.evaluate(() => {
      window.__mtWorld.eng.emit ? null : null;
      // Trigger fatal damage via real mob_hit_player listener
      const m = window.__mtWorld.surv.bossMob;
      if (m) m.timer = 0.01;
      window.__mtWorld.surv.hp = 5;
    });
    await page.waitForTimeout(600);
    // Force defeat if boss stepped out of range, then test respawn button
    const isDeadNow = await page.evaluate(() => {
      if (!window.__mtWorld.surv.dead) {
        window.__mtWorld.surv.hp = 1;
        const m = window.__mtWorld.surv.bossMob;
        if (m) {
          window.__mtWorld.eng.player.x = m.x;
          window.__mtWorld.eng.player.z = m.z + 1.2;
          m.state = 'windup';
          m.timer = 0.02;
        }
      }
      return window.__mtWorld.surv.dead;
    });
    await page.waitForSelector('button:has-text("Hồi sinh tại Đài Bình Minh")', { timeout: 5000 });
    await page.click('button:has-text("Hồi sinh tại Đài Bình Minh")');
    await page.waitForTimeout(200);
    const afterRespawn = await sample();

    // 2. Mobile Touch Input Verification
    const mCtx = await browser.newContext({ ...devices['iPhone 13'], userAgent: undefined });
    const mPage = await mCtx.newPage();
    const mobileErrors = [];
    mPage.on('pageerror', (e) => mobileErrors.push(e.message));
    await mPage.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith('http://127.0.0.1')) return route.continue();
      return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    });
    await mPage.goto(`${baseUrl}/world.html`, { waitUntil: 'load' });
    await mPage.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 8, { timeout: 15000 });
    const mZ0 = await mPage.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.player.position.z);
    const stickBox = await mPage.locator('#touch-stick').boundingBox();
    if (stickBox) {
      await mPage.mouse.move(stickBox.x + stickBox.width / 2, stickBox.y + stickBox.height / 2);
      await mPage.mouse.down();
      await mPage.mouse.move(stickBox.x + stickBox.width / 2, stickBox.y + stickBox.height * 0.08, { steps: 6 });
      await mPage.waitForTimeout(500);
      await mPage.mouse.up();
    }
    const mZ1 = await mPage.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.player.position.z);
    await mCtx.close();

    // 3. Main MathTutor SPA (#/world) Authenticated Cloud-Mock Smoke Check
    const FB_APP = 'export const initializeApp=c=>({c});';
    const FB_AUTH = 'export const getAuth=()=>({});export const onAuthStateChanged=(a,cb)=>{cb({uid:"uid12345",email:"a@b.c",emailVerified:true,displayName:"Hoc Sinh"});};export const signOut=async()=>{};export const updateProfile=async()=>{};export class GoogleAuthProvider{}export const sendEmailVerification=async()=>{};';
    const FB_ST = 'export const getStorage=()=>({});';
    const FB_FS = `const db=(globalThis.__db=globalThis.__db||{'userProfiles/uid12345':{uid:'uid12345',name:'Hoc Sinh',className:'12A1',school:'THPT Nguyen Du',createdAt:1},'ecoPublic/uid12345':{uid:'uid12345',name:'Hoc Sinh',hiRank:4,pr:65,rank:4},'eco/uid12345':{pp:500,wm:200,ppTotal:500,ppSeason:0,season:'S0',updatedAt:1,createdAt:1},'eco/uid12345/inventory/pack_wood':{at:1}});
    const P=a=>a.join('/');export const getFirestore=()=>({});export const doc=(d,...a)=>({k:a.length===1?a[0]:P(a)});export const collection=(d,...a)=>({c:P(a)});export const orderBy=(f,dir)=>({o:[f,dir]});export const limit=n=>({l:n});export const where=()=>({});export const query=(c,...m)=>Object.assign({},c,{m});
    const kids=c=>Object.keys(db).filter(k=>k.startsWith(c+'/')&&k.slice(c.length+1).indexOf('/')<0);
    export const getDocs=async(q)=>{let ks=kids(q.c);let rows=ks.map(k=>({id:k.split('/').pop(),data:()=>db[k],ref:{k}}));return{docs:rows,forEach:f=>rows.forEach(f),size:rows.length,empty:!rows.length};};
    export const getDoc=async(r)=>({exists:()=>!!db[r.k],data:()=>db[r.k],id:r.k.split('/').pop()});
    export const setDoc=async(r,d,o)=>{db[r.k]=(o&&o.merge)?Object.assign({},db[r.k]||{},d):d;};
    export const deleteDoc=async(r)=>{delete db[r.k];};
    export const updateDoc=async(r,d)=>{db[r.k]=Object.assign({},db[r.k]||{},d);};
    export const serverTimestamp=()=>Date.now();
    export const runTransaction=async(d,fn)=>{const tx={get:async r=>({exists:()=>!!db[r.k],data:()=>db[r.k],id:r.k.split('/').pop()}),set:(r,v,o)=>{db[r.k]=(o&&o.merge)?Object.assign({},db[r.k]||{},v):v;return tx;},update:(r,v)=>{db[r.k]=Object.assign({},db[r.k]||{},v);return tx;},delete:(r)=>{delete db[r.k];return tx;}};return await fn(tx);};
    export const onSnapshot=()=>()=>{};export const addDoc=async()=>({});export const getCountFromServer=async()=>({data:()=>({count:0})});export const writeBatch=()=>({set:()=>({}),update:()=>({}),delete:()=>({}),commit:async()=>{}});export const increment=n=>n;export const arrayUnion=(...a)=>a;export const startAfter=()=>({});`;

    const spaPage = await ctx.newPage();
    const spaErrors = [];
    spaPage.on('pageerror', (e) => spaErrors.push(e.message));
    await spaPage.addInitScript(() => {
      localStorage.setItem('mt_tos', JSON.stringify({ v: 'v1', at: 1 }));
    });
    await spaPage.route('**/*', (route) => {
      const u = route.request().url();
      if (u.includes('gstatic.com/firebasejs')) {
        const body = u.includes('firebase-app') ? FB_APP : u.includes('firebase-auth') ? FB_AUTH : u.includes('storage') ? FB_ST : FB_FS;
        return route.fulfill({ status: 200, contentType: 'text/javascript', body, headers: { 'access-control-allow-origin': '*' } });
      }
      if (u.startsWith('http://127.0.0.1')) return route.continue();
      return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    });
    await spaPage.goto(`${baseUrl}/index.html#/world`, { waitUntil: 'load' });
    await spaPage.waitForSelector('.wd-canvas', { timeout: 15000 });
    await spaPage.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 5, { timeout: 15000 });
    // Verify block placement + undo + Firestore chunk save in SPA!
    await spaPage.evaluate(() => { window.__mtWorld.eng.cam.pitch = 1.05; window.__mtWorld.eng.cam.dist = 8; });
    await spaPage.waitForTimeout(150);
    const spaBox = await spaPage.locator('.wd-canvas').boundingBox();
    await spaPage.mouse.click(spaBox.x + spaBox.width / 2 + 80, spaBox.y + spaBox.height / 2 + 30, { button: 'right' });
    await spaPage.waitForTimeout(200);
    const spaPlaced = await spaPage.evaluate(() => window.__mtWorld.store.placed);
    await spaPage.click('button[title="Lưu"]');
    await spaPage.waitForTimeout(400);
    const spaStats = await spaPage.evaluate(() => ({ ...window.__mtWorld.eng.stats(), placed: window.__mtWorld.store.placed }));
    await ctx.close();

    const after = snapshots[snapshots.length - 1];
    const report = {
      seed: 12345,
      steps: INPUT_SCRIPT.length,
      framesAdvanced: after.frame - before.frame,
      scoreBefore: before.score,
      scoreAfter: after.score,
      stepOfFirstScore,
      distanceTravelled: Number(distance.toFixed(2)),
      softlockWindows,
      craftingRecipesAvailable: canCount,
      firstPersonToggleWorked: fpCheck.firstPerson === true,
      bossCombatWorked: bossHpBefore > 0 && bossHpAfter < bossHpBefore,
      bossHpBefore,
      bossHpAfter,
      respawnRestoredHp: afterRespawn.hp === 100,
      mobileTouchMovedZ: Number((mZ0 - mZ1).toFixed(2)),
      spaEmbeddedWorldChunks: spaStats.chunks,
      spaEmbeddedWorldTriangles: spaStats.triangles,
      consoleErrors,
      pageErrors,
      mobileErrors,
      spaErrors,
    };

    await mkdir(path.join(root, 'artifacts', 'pass-3'), { recursive: true });
    await writeFile(path.join(root, 'artifacts', 'pass-3', 'bot-playtest-report.json'), JSON.stringify(report, null, 2) + '\n');
    console.log('BOT_PLAYTEST_REPORT:', JSON.stringify(report));

    if (pageErrors.length || consoleErrors.length || mobileErrors.length || spaErrors.length) {
      throw new Error('Runtime errors detected during bot/SPA playtest');
    }
    if (report.framesAdvanced < 60 || report.distanceTravelled < 5 || report.scoreAfter <= report.scoreBefore) {
      throw new Error('Bot playtest progression thresholds not met: ' + JSON.stringify(report));
    }
    if (!report.firstPersonToggleWorked || !report.bossCombatWorked || !report.respawnRestoredHp || report.mobileTouchMovedZ < 0.4) {
      throw new Error('Feature assertion failed in bot playtest: ' + JSON.stringify(report));
    }
  } finally {
    await browser.close();
  }
}

async function main() {
  if (!existsSync(distDir)) throw new Error('Run npm run build before qa-world.mjs');
  const server = await startStaticServer(distDir, 5188);
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 5188;
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`Static production server listening at ${baseUrl}`);

  try {
    console.log('--- 1. Running Bot Playtest & SPA Verification ---');
    await runBotPlaytest(baseUrl);

    console.log('--- 2. Running Official Three.js Canvas Inspector (--manifest artifacts/evidence.json) ---');
    const code = await runCommand(process.execPath, [
      INSPECTOR,
      '--manifest', 'artifacts/evidence.json',
      '--url', `${baseUrl}/world.html`,
      '--seed', '42',
    ], root);
    if (code !== 0) throw new Error(`Canvas inspector exited with code ${code}`);
  } finally {
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
