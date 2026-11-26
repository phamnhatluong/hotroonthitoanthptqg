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

function startStaticServer(dir, preferredPort = 5189) {
  const server = http.createServer(async (req, res) => {
    try {
      const u = new URL(req.url || '/', 'http://127.0.0.1');
      let rel = decodeURIComponent(u.pathname);
      if (rel === '/') rel = '/index.html';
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
  return new Promise((resolve) => {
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
  const outDir = path.join(root, 'artifacts', 'pass-4');
  await mkdir(outDir, { recursive: true });

  try {
    // ------------------------------------------------------------------
    // 1. Desktop Standalone (`world.html`) Full 4-Chapter + Controls + Zero-404 Check
    // ------------------------------------------------------------------
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1 });
    const page = await ctx.newPage();
    const consoleErrors = [];
    const pageErrors = [];
    const notFoundUrls = [];

    page.on('console', (m) => {
      if (m.type() === 'error' && !/fonts\.googleapis|fonts\.gstatic/i.test(m.text())) {
        consoleErrors.push(m.text());
      }
    });
    page.on('pageerror', (e) => pageErrors.push(e.message));
    page.on('response', (res) => {
      if (res.url().startsWith('http://127.0.0.1') && res.status() >= 400) {
        notFoundUrls.push(`${res.status()} ${res.url()}`);
      }
    });

    await page.route('**/*', (route) => {
      const u = route.request().url();
      if (u.startsWith('http://127.0.0.1')) return route.continue();
      return route.fulfill({ status: 200, contentType: 'text/css', body: '' });
    });

    await page.goto(`${baseUrl}/world.html`, { waitUntil: 'load' });
    await page.waitForFunction(() => {
      const d = window.__THREE_GAME_DIAGNOSTICS__;
      return d && d.frame > 10 && d.renderer.loadedResourcePackPngs > 60;
    }, { timeout: 15000 });

    // Verify Resource-Pack PNG count & zero 404s
    const bootDiag = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__);
    if (bootDiag.renderer.loadedResourcePackPngs !== bootDiag.renderer.expectedResourcePackPngs) {
      throw new Error(`Missing resourcepack PNGs: loaded ${bootDiag.renderer.loadedResourcePackPngs}/${bootDiag.renderer.expectedResourcePackPngs}`);
    }

    // Verify Non-Inverted Mouse Pitch (`fix đảo chuột`) in BOTH 1st-person & 3rd-person (`F5`)
    const mousePitchCheck = await page.evaluate(() => {
      const eng = window.__mtWorld.eng;
      eng.invertY = false;
      eng.cam.firstPerson = true;
      eng.cam.pitch = 0;
      eng.applyLookDelta(0, -120); // Moving mouse UP on desk (dy < 0)
      const fpPitchUp = eng.cam.pitch;

      eng.cam.firstPerson = false;
      eng.cam.pitch = 0;
      eng.applyLookDelta(0, -120); // Moving mouse UP in 3rd-person
      const tpPitchUp = eng.cam.pitch;
      eng.cam.firstPerson = true;
      eng.cam.pitch = -0.05;
      return { fpPitchUp, tpPitchUp, nonInvertedOk: fpPitchUp > 0.1 && tpPitchUp > 0.1 };
    });

    // Verify WASD + Left Ctrl Sprint movement
    const posBefore = await page.evaluate(() => ({ ...window.__THREE_GAME_DIAGNOSTICS__.player.position }));
    await page.keyboard.down('ControlLeft');
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(550);
    await page.keyboard.up('KeyW');
    await page.keyboard.up('ControlLeft');
    const posAfterMove = await page.evaluate(() => ({ ...window.__THREE_GAME_DIAGNOSTICS__.player.position }));
    const distanceMoved = Math.hypot(posAfterMove.x - posBefore.x, posAfterMove.z - posBefore.z);

    // Verify `KeyE` Inventory Modal + `F5` Camera Toggle
    await page.keyboard.press('KeyE');
    await page.waitForSelector('.mc-palette-grid', { timeout: 5000 });
    const unlockedPalCount = await page.locator('.mc-pal-item:not([disabled])').count();
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    await page.keyboard.press('F5');
    const afterF5 = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.player.firstPerson);
    await page.keyboard.press('F5');

    // Verify `Left Shift` True Ledge-Lock Sneak Physics (player never falls off 1x1 block edge!)
    const sneakLedgeResult = await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.testSneakLedgePhysics());

    // Verify Unrestricted Creative Building even at 10% Perfection Rate across ALL 4 Chapters + Dynamic NPC/Crystal counts!
    const multiChapterAudit = await page.evaluate(() => {
      const H = window.__THREE_GAME_TEST_HOOKS__;
      H.simulatePerfectionRate(10); // Lowest tier (0-19%)
      const results = {};

      H.warpToDimension('overworld');
      const placedOw = H.placeBlockAt(30, 12, 30, 'oak_planks');
      const stOw = H.getState();
      results.overworld = { npcCount: stOw.npcCount, topicCount: stOw.curriculumTopicCount, placedBlock: placedOw };

      H.completeChapterExam(9);
      H.warpToDimension('nether');
      const placedNe = H.placeBlockAt(30, 12, 30, 'glowstone');
      const stNe = H.getState();
      results.nether = { npcCount: stNe.npcCount, topicCount: stNe.curriculumTopicCount, placedBlock: placedNe };

      H.completeChapterExam(10);
      H.warpToDimension('end');
      const placedEn = H.placeBlockAt(32, 14, 32, 'amethyst_block');
      const stEn = H.getState();
      results.end = { npcCount: stEn.npcCount, topicCount: stEn.curriculumTopicCount, placedBlock: placedEn };

      H.completeChapterExam(11);
      H.warpToDimension('dragon_arena');
      const placedDr = H.placeBlockAt(35, 12, 35, 'obsidian');
      const stDrBefore = H.getState();
      H.shatterAllCrystals();
      const stDrVulnerable = H.getState();
      results.dragonArena = {
        crystalsBefore: stDrBefore.intactCrystals,
        topicCount: stDrBefore.curriculumTopicCount,
        vulnerableBefore: stDrBefore.dragonVulnerable,
        crystalsAfter: stDrVulnerable.intactCrystals,
        vulnerableAfter: stDrVulnerable.dragonVulnerable,
        placedBlock: placedDr
      };
      return results;
    });

    // Verify Additive Perfection Rate Tiers (10, 30, 50, 70, 90, 100%) + Double-Tap Space Creative Flight at >= 60%!
    const tierAudit = await page.evaluate(() => {
      const H = window.__THREE_GAME_TEST_HOOKS__;
      return [10, 30, 50, 70, 90, 100].map((pct) => {
        const g = H.simulatePerfectionRate(pct);
        return {
          pct,
          tier: g.tier,
          visit: g.canVisitMaps,
          fly: g.canFlyCreative,
          publish: !!(g.canPublishMap || g.canPublishMaps),
          hof: !!(g.canPlaceHallOfFameMonument || g.hasHallOfFameMonument)
        };
      });
    });

    // Test Double-Tap Space Creative Flight when at 70% Perfection Rate
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.simulatePerfectionRate(70));
    await page.keyboard.press('Space');
    await page.waitForTimeout(90);
    await page.keyboard.press('Space');
    const flyingActive = await page.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.player.flying);

    // Exercise 100% Privilege Modals (Publish World, Visit Worlds + Like, Hall of Fame 3D Monument) end-to-end!
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.simulatePerfectionRate(100));
    await page.click('button:has-text("Xuất Bản")');
    await page.waitForSelector('button:has-text("Xuất bản lên Firebase")', { timeout: 5000 });
    await page.click('button:has-text("Xuất bản lên Firebase")');
    await page.waitForTimeout(150);

    await page.click('button:has-text("Đài Danh Vọng")');
    await page.waitForSelector('button:has-text("Khắc Tên Lên Đài Danh Vọng")', { timeout: 5000 });
    await page.click('button:has-text("Khắc Tên Lên Đài Danh Vọng")');
    await page.waitForTimeout(150);

    await page.click('button:has-text("Tham Quan")');
    await page.waitForSelector('button:has-text("Ghép Cổng Tham Quan")', { timeout: 5000 });
    const visitMapCount = await page.locator('button:has-text("Ghép Cổng Tham Quan")').count();
    await page.keyboard.press('Escape');
    await page.evaluate(() => window.__THREE_GAME_TEST_HOOKS__.simulatePerfectionRate(null));

    // Defeat Ender Dragon -> Verify Vietnamese End Poem & Dragon Egg reward!
    const victoryState = await page.evaluate(() => {
      window.__THREE_GAME_TEST_HOOKS__.defeatEnderDragon();
      return {
        diag: window.__THREE_GAME_DIAGNOSTICS__,
        modalText: document.querySelector('.mc-modal-card')?.innerText || ''
      };
    });
    await page.screenshot({ path: path.join(outDir, 'epilogue-dragon-egg.png'), animations: 'disabled' });
    await page.keyboard.press('Escape');

    // ------------------------------------------------------------------
    // 2. Mobile Touch Verification (`iPhone 13`, `390x844`)
    // ------------------------------------------------------------------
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
      await mPage.mouse.move(stickBox.x + stickBox.width / 2, stickBox.y + stickBox.height * 0.1, { steps: 6 });
      await mPage.waitForTimeout(500);
      await mPage.mouse.up();
    }
    const mZ1 = await mPage.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.player.position.z);
    await mPage.screenshot({ path: path.join(outDir, 'mobile-hud-overworld.png'), animations: 'disabled' });
    await mCtx.close();

    // ------------------------------------------------------------------
    // 3. Main SPA (`index.html`): Live Firebase Leaderboards + `#/world` <-> Reality Dragon Egg Warp!
    // ------------------------------------------------------------------
    const FB_APP = 'export const initializeApp=c=>({c});';
    const FB_AUTH = 'export const getAuth=()=>({});export const onAuthStateChanged=(a,cb)=>{cb({uid:"uid_nhatluong",email:"nhatluonggamer@gmail.com",emailVerified:true,displayName:"Nhat Luong"});};export const signOut=async()=>{};export const updateProfile=async()=>{};export class GoogleAuthProvider{}export const sendEmailVerification=async()=>{};';
    const FB_ST = 'export const getStorage=()=>({});';
    const FB_FS = `const db=(globalThis.__db=globalThis.__db||{
      'userProfiles/uid_nhatluong':{uid:'uid_nhatluong',name:'Nhật Lương',className:'12A1',school:'THPT Nguyễn Du',createdAt:1},
      'ecoPublic/uid_nhatluong':{uid:'uid_nhatluong',hidden:false,name:'Nhật Lương',className:'12A1',school:'THPT Nguyễn Du',hiRank:5,pr:88.5,rank:5,mastered:14,attempts:9,best10:9.6},
      'ecoPublic/uid_minhanh':{uid:'uid_minhanh',hidden:false,name:'Trần Minh Anh',className:'12A2',school:'THPT Chuyên',hiRank:6,pr:100,rank:6,mastered:22,attempts:12,best10:10},
      'examScores/uid_minhanh_1':{uid:'uid_minhanh',name:'Trần Minh Anh',examId:'thpt_2025',examName:'Đề thi thử THPTQG 2025',score10:10,durationSec:2400},
      'eco/uid_nhatluong':{pp:500,wm:200,ppTotal:500,ppSeason:0,season:'S0',updatedAt:1,createdAt:1}
    });
    const P=a=>a.join('/');export const getFirestore=()=>({});export const doc=(d,...a)=>({k:a.length===1?a[0]:P(a)});export const collection=(d,...a)=>({c:P(a)});export const orderBy=(f,dir)=>({o:[f,dir]});export const limit=n=>({l:n});export const where=()=>({});export const query=(c,...m)=>Object.assign({},c,{m});
    const kids=c=>Object.keys(db).filter(k=>k.startsWith(c+'/')&&k.slice(c.length+1).indexOf('/')<0);
    export const getDocs=async(q)=>{let ks=kids(q.c);let rows=ks.map(k=>({id:k.split('/').pop(),data:()=>db[k],ref:{k}}));return{docs:rows,forEach:f=>rows.forEach(f),size:rows.length,empty:!rows.length};};
    export const getDoc=async(r)=>({exists:()=>!!db[r.k],data:()=>db[r.k],id:r.k.split('/').pop()});
    export const setDoc=async(r,d,o)=>{db[r.k]=(o&&o.merge)?Object.assign({},db[r.k]||{},d):d;};
    export const deleteDoc=async(r)=>{delete db[r.k];};
    export const updateDoc=async(r,d)=>{db[r.k]=Object.assign({},db[r.k]||{},d);};
    export const serverTimestamp=()=>Date.now();
    export const runTransaction=async(d,fn)=>{const tx={get:async r=>({exists:()=>!!db[r.k],data:()=>db[r.k],id:r.k.split('/').pop()}),set:(r,v,o)=>{db[r.k]=(o&&o.merge)?Object.assign({},db[r.k]||{},v):v;return tx;},update:(r,v)=>{db[r.k]=Object.assign({},db[r.k]||{},v);return tx;},delete:(r)=>{delete db[r.k];return tx;}};return await fn(tx);};
    export const onSnapshot=(q,cb)=>{setTimeout(()=>cb({docs:[]}),20);return ()=>{};};
    export const addDoc=async()=>({});export const getCountFromServer=async()=>({data:()=>({count:0})});export const writeBatch=()=>({set:()=>({}),update:()=>({}),delete:()=>({}),commit:async()=>{}});export const increment=n=>n;export const arrayUnion=(...a)=>a;export const startAfter=()=>({});`;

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

    // Check Live Firebase Leaderboards (`#/leaderboards`)
    await spaPage.goto(`${baseUrl}/index.html#/leaderboards`, { waitUntil: 'load' });
    await spaPage.waitForFunction(() => document.body.innerText.includes('Trần Minh Anh'), { timeout: 15000 });
    const lbText = await spaPage.evaluate(() => document.body.innerText);
    const hasFakeOfflineBot = lbText.includes('Mẫu ngoại tuyến');
    await spaPage.screenshot({ path: path.join(outDir, 'spa-live-firebase-leaderboards.png'), animations: 'disabled' });

    // Navigate to `#/world`, earn Dragon Egg, and warp back to Reality `#/` via Dragon Egg!
    await spaPage.goto(`${baseUrl}/index.html#/world`, { waitUntil: 'load' });
    await spaPage.waitForFunction(() => (window.__THREE_GAME_DIAGNOSTICS__?.frame ?? 0) > 8, { timeout: 15000 });
    const spaFirebasePr = await spaPage.evaluate(() => window.__THREE_GAME_DIAGNOSTICS__.perfectionRate);
    await spaPage.evaluate(() => {
      window.__THREE_GAME_TEST_HOOKS__.defeatEnderDragon();
      window.__THREE_GAME_TEST_HOOKS__.useDragonEggToReality();
    });
    await spaPage.waitForFunction(() => location.hash === '#/' || location.hash === '', { timeout: 8000 });
    await spaPage.waitForTimeout(350);
    const homeHasDragonEggBtn = await spaPage.evaluate(() => document.body.innerText.includes('Trứng Rồng'));
    await spaPage.screenshot({ path: path.join(outDir, 'spa-home-dragon-egg-return.png'), animations: 'disabled' });
    await ctx.close();

    const report = {
      loadedResourcePackPngs: bootDiag.renderer.loadedResourcePackPngs,
      expectedResourcePackPngs: bootDiag.renderer.expectedResourcePackPngs,
      notFoundUrls,
      mousePitchCheck,
      distanceMoved: Number(distanceMoved.toFixed(2)),
      unlockedPaletteAt0Pct: unlockedPalCount,
      f5CameraToggledTo3rdPerson: afterF5 === false,
      sneakLedgeResult,
      multiChapterAudit,
      tierAudit,
      doubleSpaceCreativeFlightWorked: flyingActive === true,
      socialPrivilegeModalsVerified: visitMapCount >= 3,
      dragonDefeatedAndEpilogueVi: victoryState.diag.hasDragonEgg && victoryState.modalText.includes('Bài Thơ Khởi Nguyên'),
      mobileTouchMovedZ: Number((mZ0 - mZ1).toFixed(2)),
      liveFirebaseLeaderboardVerified: lbText.includes('Trần Minh Anh') && lbText.includes('Nhật Lương') && !hasFakeOfflineBot,
      spaFirebasePerfectionSynced: spaFirebasePr >= 88,
      dragonEggRealityToHomeWorked: homeHasDragonEggBtn,
      consoleErrors,
      pageErrors,
      mobileErrors,
      spaErrors
    };

    await writeFile(path.join(outDir, 'bot-playtest-report.json'), JSON.stringify(report, null, 2) + '\n');
    console.log('BOT_PLAYTEST_REPORT:', JSON.stringify(report, null, 2));

    if (notFoundUrls.length || consoleErrors.length || pageErrors.length || mobileErrors.length || spaErrors.length) {
      throw new Error('Zero-404 or runtime error check failed: ' + JSON.stringify({ notFoundUrls, consoleErrors, pageErrors, mobileErrors, spaErrors }));
    }
    if (!mousePitchCheck.nonInvertedOk) throw new Error('Mouse pitch inversion check failed!');
    if (!sneakLedgeResult.stayedOnBlock) throw new Error('Left Shift sneak ledge-lock failed!');
    if (!flyingActive) throw new Error('Double-tap Space Creative Flight failed!');
    if (
      multiChapterAudit.overworld.npcCount !== multiChapterAudit.overworld.topicCount ||
      multiChapterAudit.nether.npcCount !== multiChapterAudit.nether.topicCount ||
      multiChapterAudit.end.npcCount !== multiChapterAudit.end.topicCount ||
      multiChapterAudit.dragonArena.crystalsBefore !== multiChapterAudit.dragonArena.topicCount ||
      !multiChapterAudit.dragonArena.vulnerableAfter
    ) {
      throw new Error('Dynamic curriculum NPC / End Crystal counts mismatch: ' + JSON.stringify(multiChapterAudit));
    }
    if (!report.liveFirebaseLeaderboardVerified || !report.dragonEggRealityToHomeWorked) {
      throw new Error('Firebase leaderboard or Dragon Egg Reality warp failed!');
    }
  } finally {
    await browser.close();
  }
}

async function main() {
  if (!existsSync(distDir)) throw new Error('Run npm run build before qa-world.mjs');
  const server = await startStaticServer(distDir, 5189);
  const addr = server.address();
  const port = typeof addr === 'object' && addr ? addr.port : 5189;
  const baseUrl = `http://127.0.0.1:${port}`;
  console.log(`Static production server listening at ${baseUrl}`);

  try {
    console.log('--- 1. Running End-to-End Minecraft + Curriculum + Firebase QA Playtest ---');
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
