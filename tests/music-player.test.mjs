import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

import {
  parseEnvText,
  loadServerEnv,
} from '../lib/server-secrets.mjs';
import {
  parseMusicUrl,
  parseAccountUrl,
  parseNctUserPlaylistsHtml,
  decodeNuxtData,
  rankPlaylistsByQuery,
  isAllowedAudioProxyUrl,
  signZingParams,
  parseNctXmlStream,
  parseNctSearchHtml,
  handleMusicRequest,
} from '../lib/music-core.mjs';

const require = createRequire(import.meta.url);
const MTMusic = require('../js/mt-music.js');
const MTMusicOffline = require('../js/mt-music-offline.js');

test('parseMusicUrl resolves Spotify, Zing MP3, and NhacCuaTui links & URIs cleanly', () => {
  const sp1 = parseMusicUrl('https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn?si=abc');
  assert.equal(sp1.provider, 'spotify');
  assert.equal(sp1.mediaType, 'playlist');
  assert.equal(sp1.id, '37i9dQZF1DWWQRwui0ExPn');
  assert.ok(sp1.embedUrl.includes('open.spotify.com/embed/playlist/37i9dQZF1DWWQRwui0ExPn'));

  const spUri = parseMusicUrl('spotify:track:4uLU6hMCjMI75M1A2tKUQC');
  assert.equal(spUri.provider, 'spotify');
  assert.equal(spUri.mediaType, 'track');
  assert.equal(spUri.id, '4uLU6hMCjMI75M1A2tKUQC');

  const zing = parseMusicUrl('https://zingmp3.vn/bai-hat/Lo-Fi-On-Thi/ZWBOW9CO.html');
  assert.equal(zing.provider, 'zing');
  assert.equal(zing.id, 'ZWBOW9CO');

  const nct = parseMusicUrl('https://www.nhaccuatui.com/bai-hat/chung-ta-cua-hien-tai.abCD1234efGH.html');
  assert.equal(nct.provider, 'nct');
  assert.equal(nct.id, 'abCD1234efGH');

  assert.equal(parseMusicUrl('not a music link'), null);
});

test('Zing MP3 v2 HMAC-SHA512 signature & mocked gateway search/stream', async () => {
  const secret = 'test-zing-secret';
  const expectedHash = crypto.createHash('sha256').update('ctime=1700000000id=Z6ABC123').digest('hex');
  const expectedSig = crypto.createHmac('sha512', secret).update('/api/v2/song/get/streaming' + expectedHash).digest('hex');
  assert.equal(
    signZingParams('/api/v2/song/get/streaming', { id: 'Z6ABC123', ctime: '1700000000' }, secret),
    expectedSig
  );

  const mockFetch = async (url) => {
    const u = String(url);
    if (u === 'https://zingmp3.vn') {
      return new Response('<html></html>', { status: 200, headers: { 'set-cookie': 'zsid=abc123; Path=/' } });
    }
    if (u.includes('/api/v2/search/multi')) {
      return new Response(JSON.stringify({
        err: 0,
        data: {
          songs: [{ encodeId: 'ZWBOW9CO', title: 'Lofi Toán 12', artistsNames: 'Study Band', duration: 215, streamingStatus: 1, thumbnailM: 'https://img.zing.vn/1.jpg' }],
        },
      }), { status: 200 });
    }
    if (u.includes('/api/v2/song/get/streaming')) {
      if (u.includes('id=VIPSONG1')) {
        return new Response(JSON.stringify({ err: 0, data: { 128: 'VIP' } }), { status: 200 });
      }
      return new Response(JSON.stringify({ err: 0, data: { 128: 'https://cdn.zing.vn/stream128.mp3' } }), { status: 200 });
    }
    throw new Error('Unexpected fetch: ' + u);
  };

  const sr = await handleMusicRequest(new Request('https://app.test/api/music?provider=zing&action=search&q=lofi'), {}, mockFetch);
  assert.equal(sr.status, 200);
  const sj = await sr.json();
  assert.equal(sj.items.length, 1);
  assert.equal(sj.items[0].id, 'ZWBOW9CO');

  const stOk = await handleMusicRequest(new Request('https://app.test/api/music?provider=zing&action=stream&id=ZWBOW9CO'), {}, mockFetch);
  assert.equal(stOk.status, 200);
  assert.equal((await stOk.json()).streamUrl, 'https://cdn.zing.vn/stream128.mp3');

  const stVip = await handleMusicRequest(new Request('https://app.test/api/music?provider=zing&action=stream&id=VIPSONG1'), {}, mockFetch);
  assert.equal(stVip.status, 403);
  assert.equal((await stVip.json()).vipOnly, true);
});

test('NhacCuaTui XML & search HTML parsers + mocked NCT gateway', async () => {
  const xmlParsed = parseNctXmlStream(
    '<tracklist><track><title><![CDATA[Nhạc Không Lời]]></title><creator><![CDATA[Chill Artist]]></creator><location><![CDATA[https://stream.nct.vn/track.mp3]]></location></track></tracklist>'
  );
  assert.equal(xmlParsed.streamUrl, 'https://stream.nct.vn/track.mp3');
  assert.equal(xmlParsed.title, 'Nhạc Không Lời');
  assert.equal(xmlParsed.artist, 'Chill Artist');

  const html = `
    <li>
      <a href="https://www.nhaccuatui.com/bai-hat/piano-study.abCD1234efGH.html" title="Piano Study">Piano Study</a>
      <a class="name_singer" href="/ca-si/lofi.html">LofiVN</a>
    </li>
  `;
  const parsedHtml = parseNctSearchHtml(html);
  assert.equal(parsedHtml.length, 1);
  assert.equal(parsedHtml[0].id, 'abCD1234efGH');
  assert.equal(parsedHtml[0].artist, 'LofiVN');

  const mockFetch = async (url) => {
    const u = String(url);
    if (u.includes('tim-kiem/bai-hat')) return new Response(html, { status: 200 });
    if (u.includes('/bai-hat/x.abCD1234efGH.html')) {
      return new Response('<script>player.peConfig.xmlURL = "https://www.nhaccuatui.com/flash/xml?html5=true&key1=xyz";</script>', { status: 200 });
    }
    if (u.includes('flash/xml')) {
      return new Response('<tracklist><track><title><![CDATA[Piano Study]]></title><creator><![CDATA[LofiVN]]></creator><location><![CDATA[https://cdn.nct.vn/piano.mp3]]></location></track></tracklist>', { status: 200 });
    }
    throw new Error('Unexpected URL: ' + u);
  };

  const res = await handleMusicRequest(new Request('https://app.test/api/music?provider=nct&action=stream&id=abCD1234efGH'), {}, mockFetch);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.streamUrl, 'https://cdn.nct.vn/piano.mp3');
});

test('Spotify Web API Client Credentials search & zero-key URL resolve', async () => {
  const mockFetch = async (url, opts) => {
    const u = String(url);
    if (u === 'https://accounts.spotify.com/api/token') {
      assert.equal(opts.method, 'POST');
      return new Response(JSON.stringify({ access_token: 'mock_sp_tok_1234567890', expires_in: 3600 }), { status: 200 });
    }
    if (u.startsWith('https://api.spotify.com/v1/search')) {
      return new Response(JSON.stringify({
        tracks: {
          items: [{ id: '4uLU6hMCjMI75M1A2tKUQC', name: 'Deep Study Track', duration_ms: 180000, artists: [{ name: 'Alpha' }], album: { images: [{ url: 'https://i.scdn.co/a.jpg' }] } }],
        },
        playlists: { items: [] },
      }), { status: 200 });
    }
    if (u.startsWith('https://open.spotify.com/oembed')) {
      return new Response(JSON.stringify({ title: 'Lofi Beats', thumbnail_url: 'https://i.scdn.co/lofi.jpg' }), { status: 200 });
    }
    throw new Error('Unexpected URL: ' + u);
  };

  const env = { SPOTIFY_CLIENT_ID: 'cid_test', SPOTIFY_CLIENT_SECRET: 'csec_test' };
  const sRes = await handleMusicRequest(new Request('https://app.test/api/music?provider=spotify&action=search&q=study'), env, mockFetch);
  assert.equal(sRes.status, 200);
  const sj = await sRes.json();
  assert.equal(sj.items[0].provider, 'spotify');
  assert.equal(sj.items[0].title, 'Deep Study Track');

  // Resolve works without credentials via oEmbed + Embed URL
  const rRes = await handleMusicRequest(
    new Request('https://app.test/api/music?action=resolve&url=' + encodeURIComponent('https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn')),
    {},
    mockFetch
  );
  assert.equal(rRes.status, 200);
  const rj = await rRes.json();
  assert.equal(rj.item.title, 'Lofi Beats');
  assert.ok(rj.item.embedUrl.includes('open.spotify.com/embed/playlist/37i9dQZF1DWWQRwui0ExPn'));
});

test('MTMusic strict exam lock stops active music and blocks playback until exiting strict mode', () => {
  let lockCalls = 0;
  let blockedCalls = 0;
  const c = MTMusic.createMusicController({
    onStrictLock: () => lockCalls++,
    onBlocked: () => blockedCalls++,
  });

  // 1. Practice exam / normal study allows music & opening bubble
  c.setExamMode('practice');
  assert.equal(c.isStrictLocked(), false);
  assert.equal(c.openPanel(), true);
  assert.equal(c.startTrack({ provider: 'zing', id: 'Z1', title: 'Lofi Study' }), true);
  assert.equal(c.state.playing, true);
  assert.equal(c.state.open, true);

  // 2. Switching to Strict Exam immediately terminates playback, closes panel, and locks controls
  c.setExamMode('strict');
  assert.equal(c.isStrictLocked(), true);
  assert.equal(c.state.playing, false);
  assert.equal(c.state.open, false);
  assert.equal(c.state.spotifyEmbedUrl, '');
  assert.equal(lockCalls, 1);

  assert.equal(c.openPanel(), false);
  assert.equal(c.startTrack({ provider: 'nct', id: 'N1', title: 'Chill' }), false);
  assert.equal(c.startTrack({ provider: 'spotify', id: 'S1', embedUrl: 'https://open.spotify.com/embed/track/S1' }), false);
  assert.equal(blockedCalls, 3);
  assert.equal(c.state.playing, false);

  // 3. Exiting strict exam unlocks music again
  c.setExamMode(null);
  assert.equal(c.isStrictLocked(), false);
  assert.equal(c.openPanel(), true);

  // 4. Endpoint resolution from MT_CONFIG (uses /music, avoiding static-boot.js /api/ interception)
  assert.equal(MTMusic.resolveMusicEndpoint({ musicProxyUrl: 'https://music.example.com/api/' }), 'https://music.example.com/api');
  assert.equal(MTMusic.resolveMusicEndpoint({ aiProxyUrl: 'https://my-vercel.app/ai' }), 'https://my-vercel.app/music');
  assert.equal(MTMusic.resolveMusicEndpoint({}), '/music');

  // 5. Verify bubble anchors under avatar (#mt-music-slot in core.js, no pointer drag offsets) & no Pinterest GIF code
  const musicSrc = fs.readFileSync(path.join(process.cwd(), 'js', 'mt-music.js'), 'utf8');
  assert.equal(musicSrc.includes('fab.style.left'), false, 'Music bubble must stay fixed without drag style.left');
  assert.equal(musicSrc.includes('fab.style.bottom'), false, 'Music bubble must stay fixed without drag style.bottom');
  assert.ok(musicSrc.includes('mt-music-slot'), 'Music button must mount into #mt-music-slot under user avatar');
  assert.equal(/pinterest/i.test(musicSrc), false, 'Pinterest GIF UI must be removed from mt-music.js');

  const homeSrc = fs.readFileSync(path.join(process.cwd(), 'js', 'v-home.js'), 'utf8');
  assert.equal(/pinterest|home-vibe/i.test(homeSrc), false, 'Pinterest GIF card must be removed from v-home.js');

  const coreSrc = fs.readFileSync(path.join(process.cwd(), 'js', 'core.js'), 'utf8');
  assert.ok(coreSrc.includes('hdr-user-wrap') && coreSrc.includes('mt-music-slot'), 'core.js must render #mt-music-slot inside .hdr-user-wrap below avatar');

  const idxHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  const errHtml = fs.readFileSync(path.join(process.cwd(), '404.html'), 'utf8');
  assert.equal(idxHtml, errHtml, 'index.html and 404.html must remain byte-identical');
  assert.ok(idxHtml.includes('js/mt-music.js'));
  assert.ok(idxHtml.includes('css/music-player.css'));
});

test('Account playlist loaders for Spotify, Zing MP3, and NhacCuaTui + server/dev-server config', async () => {
  // 1. Verify vercel.json & package.json dev server setup
  const vercelCfg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'vercel.json'), 'utf8'));
  const rewrites = vercelCfg.rewrites || [];
  assert.ok(rewrites.some((r) => r.source === '/music' && r.destination === '/api/music'));
  assert.ok(rewrites.some((r) => r.source === '/music/' && r.destination === '/api/music'));

  const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));
  assert.equal(pkg.scripts && pkg.scripts.dev, 'node scripts/dev-server.mjs');
  assert.ok(fs.existsSync(path.join(process.cwd(), 'scripts', 'dev-server.mjs')));

  // 2. Account URL & NCT playlist HTML parsers
  const spUser = parseAccountUrl('https://open.spotify.com/user/alice_study?si=123');
  assert.equal(spUser.provider, 'spotify');
  assert.equal(spUser.kind, 'user');
  assert.equal(spUser.id, 'alice_study');

  const nctUser = parseAccountUrl('https://www.nhaccuatui.com/user/minhtoan12.playlist.html');
  assert.equal(nctUser.provider, 'nct');
  assert.equal(nctUser.kind, 'user');
  assert.equal(nctUser.id, 'minhtoan12');

  const nctHtml = `
    <li>
      <img src="https://avatar.nct.vn/pl1.jpg" />
      <a href="/playlist/on-thi-toan-12.plABC12345.html" title="Ôn Thi Toán 12">Ôn Thi Toán 12</a>
    </li>
  `;
  const parsedPls = parseNctUserPlaylistsHtml(nctHtml);
  assert.equal(parsedPls.length, 1);
  assert.equal(parsedPls[0].id, 'plABC12345');
  assert.equal(parsedPls[0].title, 'Ôn Thi Toán 12');
  assert.equal(parsedPls[0].mediaType, 'playlist');

  // 3. Spotify account playlists (user profile + /me/playlists via x-spotify-token)
  const mockFetch = async (url, opts) => {
    const u = String(url);
    if (u.includes('api.spotify.com/v1/users/alice_study/playlists')) {
      return new Response(JSON.stringify({
        items: [{ id: 'plSp1', name: 'Ôn Đề Deep Focus', owner: { display_name: 'Alice' }, tracks: { total: 18 }, images: [{ url: 'https://i.scdn.co/pl.jpg' }] }],
      }), { status: 200 });
    }
    if (u.includes('api.spotify.com/v1/me/playlists')) {
      assert.ok(String(opts && opts.headers && opts.headers.authorization).includes('user_tok_98765432109876543210'));
      return new Response(JSON.stringify({
        items: [{ id: 'plSpMe', name: 'Nhạc Riêng Của Tôi', owner: { display_name: 'Me' }, tracks: { total: 42 }, images: [] }],
      }), { status: 200 });
    }
    if (u.includes('nhaccuatui.com/user/minhtoan12')) {
      return new Response(nctHtml, { status: 200 });
    }
    throw new Error('Unexpected fetch URL: ' + u);
  };

  const spUserRes = await handleMusicRequest(
    new Request('https://app.test/music?provider=spotify&action=playlists&user=alice_study', {
      headers: { 'x-spotify-token': 'user_tok_98765432109876543210' },
    }),
    {},
    mockFetch
  );
  assert.equal(spUserRes.status, 200);
  const spUserJson = await spUserRes.json();
  assert.equal(spUserJson.items[0].id, 'plSp1');
  assert.equal(spUserJson.items[0].trackCount, 18);

  const spMeRes = await handleMusicRequest(
    new Request('https://app.test/music?provider=spotify&action=playlists', {
      headers: { 'x-spotify-token': 'user_tok_98765432109876543210' },
    }),
    {},
    mockFetch
  );
  assert.equal(spMeRes.status, 200);
  assert.equal((await spMeRes.json()).items[0].id, 'plSpMe');

  // 4. Zing MP3 playlists search
  const mockZingClient = {
    async search(kw) {
      return {
        playlists: [{ encodeId: 'ZPL999', title: 'Playlist ' + kw, artistsNames: 'Zing User', thumbnailM: 'https://img.zing.vn/pl.jpg' }],
      };
    },
  };
  const zPlRes = await handleMusicRequest(
    new Request('https://app.test/music?provider=zing&action=playlists&q=Lofi'),
    {},
    mockFetch,
    { zingClient: mockZingClient }
  );
  assert.equal(zPlRes.status, 200);
  const zPlJson = await zPlRes.json();
  assert.equal(zPlJson.items[0].id, 'ZPL999');
  assert.equal(zPlJson.items[0].mediaType, 'playlist');

  // 5. NhacCuaTui user playlists + search playlists
  const nctUserRes = await handleMusicRequest(
    new Request('https://app.test/music?provider=nct&action=playlists&user=minhtoan12'),
    {},
    mockFetch
  );
  assert.equal(nctUserRes.status, 200);
  assert.equal((await nctUserRes.json()).items[0].id, 'plABC12345');

  const nctSearchRes = await handleMusicRequest(
    new Request('https://app.test/music?provider=nct&action=playlists&q=Chill'),
    {},
    mockFetch,
    {
      nctClient: {
        async searchByKeyword() {
          return { search: { playlist: { playlist: [{ key: 'nctPl77', title: 'Chill Night', numOfItems: 12 }] } } };
        },
      },
    }
  );
  assert.equal(nctSearchRes.status, 200);
  const nctSearchJson = await nctSearchRes.json();
  assert.equal(nctSearchJson.items[0].id, 'nctPl77');
  assert.equal(nctSearchJson.items[0].trackCount, 12);

  assert.equal(MTMusic.parseAccountInput('https://open.spotify.com/user/hocsinh12').kind, 'user');
});

test('server-secrets loader parses env, respects layer precedence, and keeps secrets ignored by git & build', async () => {
  const parsed = parseEnvText(
    '# Comment\r\nGEMINI_API_KEY="AIzaTestKey123"\r\nexport SPOTIFY_CLIENT_ID=\'sp_cid_456\'\r\nAI_OPEN=1 # inline comment\r\nEMPTY_KEY=\r\n'
  );
  assert.equal(parsed.GEMINI_API_KEY, 'AIzaTestKey123');
  assert.equal(parsed.SPOTIFY_CLIENT_ID, 'sp_cid_456');
  assert.equal(parsed.AI_OPEN, '1');
  assert.equal(parsed.EMPTY_KEY, '');

  const tmpRoot = fs.mkdtempSync(path.join(process.cwd(), '.scratch-env-'));
  try {
    fs.mkdirSync(path.join(tmpRoot, 'lib'), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, '.env'), 'GEMINI_API_KEY=from_env\nSPOTIFY_CLIENT_ID=env_cid\n');
    fs.writeFileSync(path.join(tmpRoot, '.env.local'), 'GEMINI_API_KEY=from_env_local\n');
    fs.writeFileSync(
      path.join(tmpRoot, 'lib', 'server-secrets.local.mjs'),
      "export default { GEMINI_API_KEY: 'from_js', ADMIN_TOKEN: 'js_admin_tok_1234567890' };"
    );

    const merged = await loadServerEnv({ SPOTIFY_CLIENT_SECRET: 'proc_sec', GEMINI_API_KEY: 'from_process_env' }, { rootDir: tmpRoot, noCache: true });
    assert.equal(merged.GEMINI_API_KEY, 'from_process_env', 'process.env must take highest precedence');
    assert.equal(merged.SPOTIFY_CLIENT_ID, 'env_cid');
    assert.equal(merged.SPOTIFY_CLIENT_SECRET, 'proc_sec');
    assert.equal(merged.ADMIN_TOKEN, 'js_admin_tok_1234567890');

    const localFirst = await loadServerEnv({}, { rootDir: tmpRoot, noCache: true });
    assert.equal(localFirst.GEMINI_API_KEY, 'from_env_local', '.env.local must override .env and server-secrets.local.mjs');
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  }

  const gi = fs.readFileSync(path.join(process.cwd(), '.gitignore'), 'utf8');
  assert.ok(gi.includes('.env.local'), '.gitignore must ignore .env.local');
  assert.ok(gi.includes('server-secrets.local.mjs'), '.gitignore must ignore server-secrets.local.mjs');

  const buildScript = fs.readFileSync(path.join(process.cwd(), 'scripts', 'build-world.mjs'), 'utf8');
  assert.equal(buildScript.includes("'lib'"), false, 'dist/ static build must never copy server-side lib/');
});

test('whoant/ZingMp3API (`zingmp3-api`) is installed and integrates with fallback safety', async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));
  assert.ok(pkg.dependencies && pkg.dependencies['zingmp3-api'], 'package.json must list zingmp3-api dependency');

  const reqMod = createRequire(import.meta.url);
  const zingPkg = reqMod('zingmp3-api');
  assert.equal(typeof zingPkg.search, 'function');
  assert.equal(typeof zingPkg.getFullInfo, 'function');
  assert.equal(typeof zingPkg.getDetailPlaylist, 'function');
  assert.equal(typeof zingPkg.getChartHome, 'function');

  // Verify handleMusicRequest delegates search, playlist, and info/stream through a ZingMp3API client
  const mockZingClient = {
    async search(kw) {
      return { songs: [{ encodeId: 'ZW123456', title: 'Nhạc ' + kw, artistsNames: 'Zing Artist', duration: 200 }] };
    },
    async getChartHome() {
      return { RTChart: { items: [{ encodeId: 'ZC001', title: 'Top 1', artistsNames: 'Ca sĩ A', duration: 180 }] } };
    },
    async getDetailPlaylist(id) {
      return { title: 'Tuyển tập Ôn thi ' + id, song: { items: [{ encodeId: 'ZP01', title: 'Bài 1', artistsNames: 'Piano', duration: 150 }] } };
    },
    async getFullInfo(id) {
      return { encodeId: id, title: 'Chill Night', artistsNames: 'Artist', streaming: { 128: 'https://cdn.zing.vn/chill128.mp3' } };
    },
    async getStreaming() {
      return { 128: 'https://cdn.zing.vn/stream-pkg.mp3' };
    },
  };

  const statusRes = await handleMusicRequest(new Request('https://app.test/music?action=status'), {}, fetch, { zingClient: mockZingClient });
  assert.equal((await statusRes.json()).providers.zingLibrary, 'zingmp3-api (whoant/ZingMp3API)');

  const srRes = await handleMusicRequest(new Request('https://app.test/music?provider=zing&action=search&q=lofi'), {}, fetch, { zingClient: mockZingClient });
  assert.equal(srRes.status, 200);
  assert.equal((await srRes.json()).items[0].id, 'ZW123456');

  const plRes = await handleMusicRequest(
    new Request('https://app.test/music?action=resolve&url=' + encodeURIComponent('https://zingmp3.vn/album/On-Thi/ZWZB96C8.html')),
    {},
    fetch,
    { zingClient: mockZingClient }
  );
  assert.equal(plRes.status, 200);
  const plJson = await plRes.json();
  assert.equal(plJson.mediaType, 'playlist');
  assert.equal(plJson.items[0].id, 'ZP01');

  const stRes = await handleMusicRequest(new Request('https://app.test/music?provider=zing&action=stream&id=ZWBOW9CO'), {}, fetch, { zingClient: mockZingClient });
  assert.equal((await stRes.json()).streamUrl, 'https://cdn.zing.vn/stream-pkg.mp3');

  // Clean up cookie file created by requiring zingmp3-api during test if present
  const strayCookie = path.join(process.cwd(), 'ZingMp3.json');
  if (fs.existsSync(strayCookie)) fs.rmSync(strayCookie, { force: true });
});

test('nhaccuatui-api-full is installed and integrates with search, chart, playlist, info, stream, and fallback', async () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), 'package.json'), 'utf8'));
  assert.ok(pkg.dependencies && pkg.dependencies['nhaccuatui-api-full'], 'package.json must list nhaccuatui-api-full dependency');

  const reqMod = createRequire(import.meta.url);
  const rawNctMod = reqMod('nhaccuatui-api-full');
  const nctPkg = (rawNctMod && rawNctMod.default && typeof rawNctMod.default.getSong === 'function') ? rawNctMod.default : rawNctMod;
  assert.equal(typeof nctPkg.searchByKeyword, 'function');
  assert.equal(typeof nctPkg.getSong, 'function');
  assert.equal(typeof nctPkg.getPlaylistDetail, 'function');
  assert.equal(typeof nctPkg.getChart, 'function');
  assert.equal(typeof nctPkg.getLyric, 'function');

  const mockNctClient = {
    async searchByKeyword(kw) {
      return {
        search: {
          song: {
            song: [
              {
                key: 'nctSong123',
                title: 'Lo-Fi ' + kw,
                artists: [{ name: 'Nho' }, { name: 'Chill Band' }],
                thumbnail: 'https://avatar.nct.vn/1.jpg',
                duration: '03:20',
                streamUrls: [{ quality: '128', streamUrl: 'https://stream.nct.vn/lofi-128.mp3' }],
              },
            ],
          },
        },
      };
    },
    async getChart() {
      return {
        ranking: {
          song: [
            {
              songKey: 'nctTop01',
              title: 'Top Nhạc Việt',
              artists: [{ name: 'Ca Sĩ NCT' }],
              duration: '04:05',
            },
          ],
        },
      };
    },
    async getPlaylistDetail(plId) {
      return {
        playlist: {
          key: plId,
          title: 'Tuyển Tập Ôn Thi NCT',
          songs: [
            {
              key: 'nctPlSong1',
              title: 'Piano Ôn Thi',
              artists: [{ name: 'NCT Piano' }],
              duration: '02:30',
              streamUrls: [{ quality: '320', streamUrl: 'https://stream.nct.vn/piano-320.mp3' }],
            },
          ],
        },
      };
    },
    async getSong(id) {
      return {
        song: {
          key: id,
          title: 'Chiếc Lá Đầu Tiên',
          artists: [{ name: 'Acoustic VN' }],
          thumbnail: 'https://avatar.nct.vn/song.jpg',
          duration: '03:45',
          streamUrls: [
            { quality: '128', streamUrl: 'https://stream.nct.vn/leaf-128.mp3' },
            { quality: '320', streamUrl: 'https://stream.nct.vn/leaf-320.mp3' },
          ],
        },
      };
    },
    async getLyric() {
      return { lyric: { lyric: 'Lời bài hát thử nghiệm...' } };
    },
  };

  const statusRes = await handleMusicRequest(new Request('https://app.test/music?action=status'), {}, fetch, { nctClient: mockNctClient });
  assert.equal((await statusRes.json()).providers.nctLibrary, 'nhaccuatui-api-full');

  const srRes = await handleMusicRequest(new Request('https://app.test/music?provider=nct&action=search&q=lofi'), {}, fetch, { nctClient: mockNctClient });
  assert.equal(srRes.status, 200);
  const srJson = await srRes.json();
  assert.equal(srJson.items[0].id, 'nctSong123');
  assert.equal(srJson.items[0].artist, 'Nho, Chill Band');
  assert.equal(srJson.items[0].durationSec, 200);

  const chRes = await handleMusicRequest(new Request('https://app.test/music?provider=nct&action=chart'), {}, fetch, { nctClient: mockNctClient });
  assert.equal(chRes.status, 200);
  const chJson = await chRes.json();
  assert.equal(chJson.items[0].id, 'nctTop01');
  assert.equal(chJson.items[0].durationSec, 245);

  const plRes = await handleMusicRequest(
    new Request('https://app.test/music?action=resolve&url=' + encodeURIComponent('https://www.nhaccuatui.com/playlist/tuyen-tap-on-thi.plKey12345.html')),
    {},
    fetch,
    { nctClient: mockNctClient }
  );
  assert.equal(plRes.status, 200);
  const plJson = await plRes.json();
  assert.equal(plJson.provider, 'nct');
  assert.equal(plJson.mediaType, 'playlist');
  assert.equal(plJson.title, 'Tuyển Tập Ôn Thi NCT');
  assert.equal(plJson.items[0].id, 'nctPlSong1');
  assert.equal(plJson.items[0].streamUrl, 'https://stream.nct.vn/piano-320.mp3');

  const stRes = await handleMusicRequest(new Request('https://app.test/music?provider=nct&action=stream&id=nctSong123'), {}, fetch, { nctClient: mockNctClient });
  assert.equal(stRes.status, 200);
  const stJson = await stRes.json();
  assert.equal(stJson.streamUrl, 'https://stream.nct.vn/leaf-320.mp3');

  const infoRes = await handleMusicRequest(new Request('https://app.test/music?provider=nct&action=info&id=nctSong123'), {}, fetch, { nctClient: mockNctClient });
  assert.equal(infoRes.status, 200);
  const infoJson = await infoRes.json();
  assert.equal(infoJson.item.title, 'Chiếc Lá Đầu Tiên');
  assert.equal(infoJson.lyric, 'Lời bài hát thử nghiệm...');

  // Fallback verification when nhaccuatui-api-full fails
  const mockFailingNctClient = {
    async getSong() {
      throw new Error('NCT API rate limit');
    },
  };
  const mockFallbackFetch = async (url) => {
    const u = String(url);
    if (u.includes('/bai-hat/x.abCD1234efGH.html')) {
      return new Response('<script>player.peConfig.xmlURL = "https://www.nhaccuatui.com/flash/xml?html5=true&key1=fb";</script>', { status: 200 });
    }
    if (u.includes('flash/xml')) {
      return new Response('<tracklist><track><title><![CDATA[Fallback Song]]></title><creator><![CDATA[NCT]]></creator><location><![CDATA[https://cdn.nct.vn/fallback.mp3]]></location></track></tracklist>', { status: 200 });
    }
    throw new Error('Unexpected URL: ' + u);
  };
  const fbRes = await handleMusicRequest(
    new Request('https://app.test/music?provider=nct&action=stream&id=abCD1234efGH'),
    {},
    mockFallbackFetch,
    { nctClient: mockFailingNctClient }
  );
  assert.equal(fbRes.status, 200);
  const fbJson = await fbRes.json();
  assert.equal(fbJson.streamUrl, 'https://cdn.nct.vn/fallback.mp3');
});

test('Local dev-server routes /music and /music/ without HTTP 404', async () => {
  const { createDevServer } = await import('../scripts/dev-server.mjs');
  const srv = createDevServer();
  await new Promise((resolve) => srv.listen(0, '127.0.0.1', resolve));
  const { port } = srv.address();
  try {
    const r1 = await fetch(`http://127.0.0.1:${port}/music?action=status`);
    assert.equal(r1.status, 200);
    const j1 = await r1.json();
    assert.equal(j1.ok, true);
    assert.equal(j1.providers.zing, true);
    assert.equal(j1.providers.nct, true);

    const r2 = await fetch(`http://127.0.0.1:${port}/music/?action=status`);
    assert.equal(r2.status, 200);

    const rHtml = await fetch(`http://127.0.0.1:${port}/`);
    assert.equal(rHtml.status, 200);
    assert.ok((await rHtml.text()).includes('MathTutor'));
  } finally {
    await new Promise((resolve) => srv.close(resolve));
  }
});

test('static-boot excludes /api/music, 3D hero has waitUntilConnected + 2D wireframe fallback, and Zing search omits q from signature', () => {
  const staticBootSrc = fs.readFileSync(path.join(process.cwd(), 'js', 'static-boot.js'), 'utf8');
  assert.ok(
    staticBootSrc.includes('music|ai|cloud-delete'),
    'static-boot.js must not intercept /api/music, /api/ai, or /api/cloud-delete'
  );

  const hero3dSrc = fs.readFileSync(path.join(process.cwd(), 'js', 'mt-hero-3d.js'), 'utf8');
  assert.ok(hero3dSrc.includes('waitUntilConnected'), 'mt-hero-3d.js must wait until detached container mounts in DOM');
  assert.ok(hero3dSrc.includes('render2DFrame'), 'mt-hero-3d.js must provide animated 2D Canvas 3D wireframe fallback');

  const musicCoreSrc = fs.readFileSync(path.join(process.cwd(), 'lib', 'music-core.mjs'), 'utf8');
  assert.ok(musicCoreSrc.includes("k !== 'q'"), 'music-core.mjs must exclude q/count/page from Zing v2 HMAC signature fields');
  assert.ok(musicCoreSrc.includes('deezerSearch'), 'music-core.mjs must include zero-key Deezer public search fallback');
});

test('NCT Nuxt URLs, __NUXT_DATA__ playlists, zero-key Spotify playlists, Deezer dzpl_ fallback, and numeric NCT ID hint', async () => {
  // 1. New NCT Nuxt URLs + client parseAccountInput kind property
  const nctPlUrl = 'https://www.nhaccuatui.com/playlist/GW2j23Ayiuzy?st=abc';
  const nctAlbUrl = 'https://www.nhaccuatui.com/album/u9k7glpTdavZ';
  const nctSongUrl = 'https://www.nhaccuatui.com/song/HOEpeSvjlrrY';

  const pmPl = parseMusicUrl(nctPlUrl);
  assert.equal(pmPl.provider, 'nct');
  assert.equal(pmPl.mediaType, 'playlist');
  assert.equal(pmPl.id, 'GW2j23Ayiuzy');

  const pmAlb = parseMusicUrl(nctAlbUrl);
  assert.equal(pmAlb.provider, 'nct');
  assert.equal(pmAlb.mediaType, 'playlist');
  assert.equal(pmAlb.isAlbum, true);
  assert.equal(pmAlb.id, 'u9k7glpTdavZ');

  const pmSong = parseMusicUrl(nctSongUrl);
  assert.equal(pmSong.provider, 'nct');
  assert.equal(pmSong.mediaType, 'song');
  assert.equal(pmSong.id, 'HOEpeSvjlrrY');

  const acctNctPl = parseAccountUrl(nctPlUrl);
  assert.equal(acctNctPl.kind, 'playlist');
  assert.equal(acctNctPl.id, 'GW2j23Ayiuzy');

  assert.equal(MTMusic.parseAccountInput(nctPlUrl).kind, 'playlist');
  assert.equal(MTMusic.parseAccountInput(nctAlbUrl).kind, 'playlist');
  assert.equal(MTMusic.parseAccountInput('https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn').kind, 'playlist');
  assert.equal(MTMusic.parseAccountInput('https://zingmp3.vn/album/Study-Lofi/ZWBOW9CO.html').kind, 'playlist');

  // 2. decodeNuxtData + mocked Nuxt HTML for NCT search, playlist detail, and song stream
  const nuxtSearchPayload = [
    ['ShallowReactive', 1],
    { data: 2 },
    ['ShallowReactive', 3],
    { 'search-category-result': 4 },
    { tab: 'all', data: 5 },
    { songs: 6, playlists: 7, albums: 8 },
    [],
    [9],
    [],
    { key: 'GW2j23Ayiuzy', name: 'Lofi Buồn Study', artistName: 'Dương P.M', image: 'https://img.nct.vn/lofi.jpg', totalSongs: 36, linkShare: 'https://www.nhaccuatui.com/playlist/GW2j23Ayiuzy' },
  ];
  const nuxtPlDetailPayload = [
    ['ShallowReactive', 1],
    { data: 2 },
    ['ShallowReactive', 3],
    { 'dataDetail:GW2j23Ayiuzy': 4 },
    { key: 'GW2j23Ayiuzy', name: 'Lofi Buồn Study', artistName: 'Dương P.M', image: 'https://img.nct.vn/lofi.jpg', totalSongs: 1, listSong: 5 },
    [6],
    { key: 'HOEpeSvjlrrY', name: 'Nếu Có Hai Trái Tim', artistName: 'Dương P.M', image: 'https://img.nct.vn/s1.jpg', duration: 222 },
  ];
  const nuxtSongPayload = [
    ['ShallowReactive', 1],
    { data: 2 },
    ['ShallowReactive', 3],
    { 'dataDetail:HOEpeSvjlrrY': 4 },
    { key: 'HOEpeSvjlrrY', name: 'Nếu Có Hai Trái Tim', artistName: 'Dương P.M', image: 'https://img.nct.vn/s1.jpg', streamURL: 5 },
    [6, 7],
    { type: '320', onlyVIP: true, stream: 'https://stream.nct.vn/vip320.mp3' },
    { type: '128', onlyVIP: false, stream: 'https://stream.nct.vn/free128.mp3' },
  ];

  const wrapNuxt = (arr) => `<script id="__NUXT_DATA__">${JSON.stringify(arr)}</script>`;
  const decodedCheck = decodeNuxtData(wrapNuxt(nuxtPlDetailPayload));
  assert.equal(decodedCheck.data['dataDetail:GW2j23Ayiuzy'].listSong[0].key, 'HOEpeSvjlrrY');

  const mockFetch = async (url) => {
    const u = String(url);
    if (u.includes('nhaccuatui.com/search?key=lofi')) {
      return new Response(wrapNuxt(nuxtSearchPayload), { status: 200 });
    }
    if (u.includes('nhaccuatui.com/playlist/GW2j23Ayiuzy')) {
      return new Response(wrapNuxt(nuxtPlDetailPayload), { status: 200 });
    }
    if (u.includes('nhaccuatui.com/song/HOEpeSvjlrrY')) {
      return new Response(wrapNuxt(nuxtSongPayload), { status: 200 });
    }
    if (u.includes('nhaccuatui.com/search?key=49542240') || u.includes('nhaccuatui.com/tim-kiem/playlist?q=49542240')) {
      return new Response('<html></html>', { status: 200 });
    }
    if (u.startsWith('https://open.spotify.com/oembed')) {
      return new Response(JSON.stringify({ title: 'Deep Focus Mix', thumbnail_url: 'https://i.scdn.co/df.jpg' }), { status: 200 });
    }
    if (u === 'https://api.deezer.com/playlist/12345/tracks?limit=30') {
      return new Response(JSON.stringify({
        data: [{ id: 999, title: 'Lo-Fi Breeze', duration: 30, preview: 'https://cdnt-preview.dzcdn.net/lofi.mp3', artist: { name: 'Chillhop' }, album: { cover_medium: 'https://cdn-images.dzcdn.net/c.jpg' } }],
      }), { status: 200 });
    }
    throw new Error('Unexpected fetch: ' + u);
  };

  // NCT Nuxt playlist search (with empty nctClient fallback)
  const failingNct = { async searchByKeyword() { throw new Error('beta 404'); }, async getPlaylistDetail() { throw new Error('beta 404'); }, async getSong() { throw new Error('beta 404'); } };
  const nctPlSearchRes = await handleMusicRequest(
    new Request('https://app.test/music?provider=nct&action=playlists&q=lofi'),
    {},
    mockFetch,
    { nctClient: failingNct }
  );
  assert.equal(nctPlSearchRes.status, 200);
  const nctPlSearchJson = await nctPlSearchRes.json();
  assert.equal(nctPlSearchJson.items[0].id, 'GW2j23Ayiuzy');
  assert.equal(nctPlSearchJson.items[0].trackCount, 36);

  // NCT Nuxt playlist URL + direct action=playlist
  const nctPlDetailRes = await handleMusicRequest(
    new Request('https://app.test/music?provider=nct&action=playlist&id=GW2j23Ayiuzy'),
    {},
    mockFetch,
    { nctClient: failingNct }
  );
  assert.equal(nctPlDetailRes.status, 200);
  const nctPlDetailJson = await nctPlDetailRes.json();
  assert.equal(nctPlDetailJson.items[0].id, 'HOEpeSvjlrrY');

  // NCT Nuxt song stream selects non-VIP 128 stream over VIP 320
  const nctStreamRes = await handleMusicRequest(
    new Request('https://app.test/music?provider=nct&action=stream&id=HOEpeSvjlrrY'),
    {},
    mockFetch,
    { nctClient: failingNct }
  );
  assert.equal(nctStreamRes.status, 200);
  assert.equal((await nctStreamRes.json()).streamUrl, 'https://stream.nct.vn/free128.mp3');

  // Numeric NCT account ID gives helpful guidance note instead of generic error
  const nctNumRes = await handleMusicRequest(
    new Request('https://app.test/music?provider=nct&action=playlists&q=49542240'),
    {},
    mockFetch,
    { nctClient: failingNct }
  );
  assert.equal(nctNumRes.status, 200);
  const nctNumJson = await nctNumRes.json();
  assert.equal(nctNumJson.items.length, 0);
  assert.ok(nctNumJson.note && nctNumJson.note.includes('nhaccuatui.com/playlist/'));

  // Zero-key Spotify playlist URL works via oEmbed even without SPOTIFY_CLIENT_ID
  const spUrlRes = await handleMusicRequest(
    new Request('https://app.test/music?provider=spotify&action=playlists&url=' + encodeURIComponent('https://open.spotify.com/playlist/37i9dQZF1DWWQRwui0ExPn')),
    {},
    mockFetch
  );
  assert.equal(spUrlRes.status, 200);
  const spUrlJson = await spUrlRes.json();
  assert.equal(spUrlJson.items[0].title, 'Deep Focus Mix');
  assert.ok(spUrlJson.items[0].embedUrl.includes('open.spotify.com/embed/playlist/37i9dQZF1DWWQRwui0ExPn'));

  // Deezer dzpl_ playlist tracklist works for both zing and nct
  for (const p of ['zing', 'nct']) {
    const dzRes = await handleMusicRequest(
      new Request(`https://app.test/music?provider=${p}&action=playlist&id=dzpl_12345`),
      {},
      mockFetch
    );
    assert.equal(dzRes.status, 200);
    const dzJson = await dzRes.json();
    assert.equal(dzJson.items[0].id, 'dz_999');
    assert.equal(dzJson.items[0].streamUrl, 'https://cdnt-preview.dzcdn.net/lofi.mp3');
  }
});

test('MTMusicOffline custom playlists, local uploads, remote downloads, per-user isolation, and allowlisted audio proxy', async () => {
  // 1. Filename & format helpers
  assert.deepEqual(MTMusicOffline.parseAudioFilename('Đen Vâu - Mang Tiền Về Cho Mẹ.mp3'), {
    title: 'Mang Tiền Về Cho Mẹ',
    artist: 'Đen Vâu',
  });
  assert.deepEqual(MTMusicOffline.parseAudioFilename('lofi_study_beat.wav'), {
    title: 'lofi study beat',
    artist: 'Nhạc của tôi',
  });
  assert.equal(MTMusicOffline.isSupportedAudioFile({ name: 'song.mp3', type: '' }), true);
  assert.equal(MTMusicOffline.isSupportedAudioFile({ name: 'script.exe', type: 'application/octet-stream' }), false);

  // 2. Store CRUD + per-user isolation + deduplication + cascading delete
  const mockWin = { App: { state: { user: { uid: 'uid_student_1' } } } };
  const store = MTMusicOffline.createOfflineMusicStore({
    backend: MTMusicOffline.createMemoryBackend(),
    window: mockWin,
  });

  const pl1 = await store.createPlaylist('Lofi Ôn Thi 12');
  assert.equal(pl1.provider, 'offline');
  assert.equal(pl1.mediaType, 'playlist');
  assert.equal(pl1.trackCount, 0);

  const mp3File = new Blob([new Uint8Array([1, 2, 3, 4])], { type: 'audio/mpeg' });
  mp3File.name = 'Chillhop - Deep Focus.mp3';
  const badFile = new Blob([new Uint8Array([9, 9])], { type: 'text/plain' });
  badFile.name = 'notes.txt';
  const tooBig = { name: 'huge.mp3', type: 'audio/mpeg', size: MTMusicOffline.MAX_FILE_BYTES + 1 };

  const upRes = await store.addUploadedFiles([mp3File, badFile, tooBig], { playlistId: pl1.id });
  assert.equal(upRes.added.length, 1);
  assert.equal(upRes.skipped.length, 2);
  assert.equal(upRes.added[0].title, 'Deep Focus');
  assert.equal(upRes.added[0].artist, 'Chillhop');

  const remoteBlob = new Blob([new Uint8Array(2048)], { type: 'audio/mpeg' });
  const rSaved1 = await store.saveRemoteTrackBlob({
    title: 'Nếu Có Hai Trái Tim',
    artist: 'Dương P.M',
    source: 'nct',
    sourceId: 'HOEpeSvjlrrY',
    durationSec: 222,
  }, remoteBlob, { playlistId: pl1.id });
  // Saving the same remote source + sourceId deduplicates instead of creating a duplicate
  const rSaved2 = await store.saveRemoteTrackBlob({
    title: 'Nếu Có Hai Trái Tim (Updated)',
    artist: 'Dương P.M',
    source: 'nct',
    sourceId: 'HOEpeSvjlrrY',
    durationSec: 222,
  }, remoteBlob);
  assert.equal(rSaved1.id, rSaved2.id);

  const tracksU1 = await store.listTracks();
  assert.equal(tracksU1.length, 2);
  assert.equal('blob' in tracksU1[0], false, 'listTracks metadata must omit raw Blob');
  const fetchedBlob = await store.getTrackBlob(upRes.added[0].id);
  assert.ok(fetchedBlob && fetchedBlob.size === 4);

  let plTracks = await store.getPlaylistTracks(pl1.id);
  assert.equal(plTracks.length, 2);
  await store.renamePlaylist(pl1.id, 'Toán 12 Focus');
  const plsU1 = await store.listPlaylists();
  assert.equal(plsU1[0].title, 'Toán 12 Focus');
  assert.equal(plsU1[0].trackCount, 2);

  // Removing track from playlist keeps it in offline library
  await store.removeTrackFromPlaylist(pl1.id, rSaved1.id);
  assert.equal((await store.getPlaylistTracks(pl1.id)).length, 1);
  assert.equal((await store.listTracks()).length, 2);

  // Deleting track removes it from library AND cascades out of playlists
  await store.deleteTrack(upRes.added[0].id);
  assert.equal((await store.getPlaylistTracks(pl1.id)).length, 0);
  assert.equal((await store.listTracks()).length, 1);

  const sumU1 = await store.getStorageSummary();
  assert.equal(sumU1.trackCount, 1);
  assert.equal(sumU1.playlistCount, 1);
  assert.equal(sumU1.totalBytes, 2048);

  // Switching active user isolates playlists & tracks completely
  mockWin.App.state.user = { uid: 'uid_student_2' };
  assert.equal((await store.listTracks()).length, 0);
  assert.equal((await store.listPlaylists()).length, 0);

  // 3. Strict exam lock also blocks & stops 'offline' playback
  const c = MTMusic.createMusicController();
  c.setTab('offline');
  assert.equal(c.state.activeTab, 'offline');
  assert.equal(c.startTrack({ provider: 'offline', id: rSaved1.id, title: 'Offline Track' }), true);
  assert.equal(c.state.playing, true);
  c.setExamMode('strict');
  assert.equal(c.state.playing, false);
  assert.equal(c.startTrack({ provider: 'offline', id: rSaved1.id, title: 'Offline Track' }), false);

  // 4. Allowlisted audio proxy endpoint (`action=audio`)
  assert.equal(isAllowedAudioProxyUrl('https://stream.nct.vn/track.mp3'), true);
  assert.equal(isAllowedAudioProxyUrl('https://cdnt-preview.dzcdn.net/a.mp3'), true);
  assert.equal(isAllowedAudioProxyUrl('http://stream.nct.vn/track.mp3'), false);
  assert.equal(isAllowedAudioProxyUrl('https://127.0.0.1/secret.mp3'), false);
  assert.equal(isAllowedAudioProxyUrl('https://evil.example.com/a.mp3'), false);

  const audioMockFetch = async (url) => {
    assert.equal(String(url), 'https://stream.nct.vn/Warner_Audio/song.mp3');
    return new Response(new Uint8Array([10, 20, 30, 40]), {
      status: 200,
      headers: { 'content-type': 'audio/mpeg' },
    });
  };
  const okProxy = await handleMusicRequest(
    new Request('https://app.test/music?action=audio&url=' + encodeURIComponent('https://stream.nct.vn/Warner_Audio/song.mp3')),
    {},
    audioMockFetch
  );
  assert.equal(okProxy.status, 200);
  assert.equal(okProxy.headers.get('content-type'), 'audio/mpeg');
  assert.equal((await okProxy.arrayBuffer()).byteLength, 4);

  const blockedProxy = await handleMusicRequest(
    new Request('https://app.test/music?action=audio&url=' + encodeURIComponent('https://evil.example.com/hack.mp3')),
    {},
    audioMockFetch
  );
  assert.equal(blockedProxy.status, 403);

  // 5. HTML inclusion & parity
  const idx = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  const err = fs.readFileSync(path.join(process.cwd(), '404.html'), 'utf8');
  assert.equal(idx, err);
  assert.ok(idx.includes('js/mt-music-offline.js'));
});

test('Exact playlist-name search, mobile share text parsing, empty shell bypass & unindexed NCT hint', async () => {
  // 1. Mobile share text parsing on backend & frontend
  const sharedUrl = 'Nghe playlist trên NhacCuaTui https://www.nhaccuatui.com/playlist/abc123456789!';
  const pm = parseMusicUrl(sharedUrl);
  assert.ok(pm && pm.provider === 'nct' && pm.mediaType === 'playlist' && pm.id === 'abc123456789');

  const pa = parseAccountUrl(sharedUrl);
  assert.ok(pa && pa.provider === 'nct' && pa.kind === 'playlist' && pa.id === 'abc123456789');

  const frontParsed = MTMusic.parseAccountInput(sharedUrl, 'nct');
  assert.ok(frontParsed && frontParsed.kind === 'playlist' && frontParsed.id === 'abc123456789');

  // 2. Accent-insensitive exact playlist ranking
  const ranked = rankPlaylistsByQuery(
    [
      { id: '1', title: 'Tuyển Tập Ôn Thi Toán' },
      { id: '2', title: 'On Thi Toan 12 Vip' },
      { id: '3', title: 'Ôn thi Toán' },
    ],
    'on thi toan'
  );
  assert.equal(ranked[0].id, '3');
  assert.equal(ranked[1].id, '2');

  // 3. Empty Nuxt playlist shell does not swallow a search, and &tab=playlist returns exact match
  const nuxtExactHtml =
    '<script id="__NUXT_DATA__" type="application/json">' +
    JSON.stringify([
      { data: 1 },
      { 'search-category-result': 2 },
      { data: 3 },
      { playlists: 4, songs: 9 },
      [5, 7],
      { key: 6, title: 10 },
      'pl_other_1',
      { key: 8, title: 11 },
      'pl_exact_1',
      [],
      'Nhạc Chill Khác',
      'DVFHdUt054',
    ]) +
    '</script>';
  const emptyShellHtml =
    '<script id="__NUXT_DATA__" type="application/json">' +
    JSON.stringify([
      { data: 1 },
      { 'dataDetail:DVFHdUt054': 2 },
      { name: 3, listSong: 4 },
      '',
      [],
    ]) +
    '</script>';

  const seenUrls = [];
  const foundMockFetch = async (url) => {
    const s = String(url);
    seenUrls.push(s);
    if (s.includes('/playlist/DVFHdUt054') || s.includes('/album/DVFHdUt054')) {
      return new Response(emptyShellHtml, { status: 200, headers: { 'content-type': 'text/html' } });
    }
    if (s.includes('/search?') && s.includes('tab=playlist')) {
      return new Response(nuxtExactHtml, { status: 200, headers: { 'content-type': 'text/html' } });
    }
    return new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } });
  };

  const foundRes = await handleMusicRequest(
    new Request('https://app.test/music?provider=nct&action=playlists&q=DVFHdUt054'),
    {},
    foundMockFetch
  );
  assert.equal(foundRes.status, 200);
  const foundJson = await foundRes.json();
  assert.equal(foundJson.ok, true);
  assert.ok(seenUrls.some((u) => u.includes('tab=playlist')));
  assert.ok(Array.isArray(foundJson.items) && foundJson.items.length >= 1);
  assert.equal(foundJson.items[0].id, 'pl_exact_1');
  assert.equal(foundJson.items[0].title, 'DVFHdUt054');

  // 4. Unindexed / private playlist returns empty items with helpful Vietnamese note
  const emptyMockFetch = async () =>
    new Response('<html></html>', { status: 200, headers: { 'content-type': 'text/html' } });
  const missRes = await handleMusicRequest(
    new Request('https://app.test/music?provider=nct&action=playlists&q=DVFHdUt054'),
    {},
    emptyMockFetch
  );
  assert.equal(missRes.status, 200);
  const missJson = await missRes.json();
  assert.equal(missJson.items.length, 0);
  assert.ok(missJson.note && missJson.note.includes('DVFHdUt054') && missJson.note.includes('Chia sẻ'));
});
