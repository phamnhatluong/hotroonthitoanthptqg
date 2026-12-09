import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

import {
  parseMusicUrl,
  signZingParams,
  parseNctXmlStream,
  parseNctSearchHtml,
  handleMusicRequest,
} from '../lib/music-core.mjs';

const require = createRequire(import.meta.url);
const MTMusic = require('../js/mt-music.js');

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

  // 4. Endpoint resolution from MT_CONFIG
  assert.equal(MTMusic.resolveMusicEndpoint({ musicProxyUrl: 'https://music.example.com/api/' }), 'https://music.example.com/api');
  assert.equal(MTMusic.resolveMusicEndpoint({ aiProxyUrl: 'https://my-vercel.app/ai' }), 'https://my-vercel.app/api/music');
  assert.equal(MTMusic.resolveMusicEndpoint({}), '/api/music');

  // 5. Verify index.html & 404.html stay identical and wire strict mode hooks cleanly
  const idxHtml = fs.readFileSync(path.join(process.cwd(), 'index.html'), 'utf8');
  const errHtml = fs.readFileSync(path.join(process.cwd(), '404.html'), 'utf8');
  assert.equal(idxHtml, errHtml, 'index.html and 404.html must remain byte-identical');
  assert.ok(idxHtml.includes('js/mt-music.js'));
  assert.ok(idxHtml.includes('css/music-player.css'));
});
