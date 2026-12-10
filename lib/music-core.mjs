// Cổng nhạc học tập đa nguồn (Zing MP3 v2 · NhacCuaTui v2 · Spotify Web API) cho MathTutor.
// Chạy trong Vercel Serverless Function (api/music.js) bằng Node >= 20 (crypto & fetch tích hợp sẵn).
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
let cachedZingPkg = undefined;
let cachedNctPkg = undefined;

export function loadZingMp3Api(customClient) {
  if (customClient) return customClient;
  if (cachedZingPkg !== undefined) return cachedZingPkg;
  try {
    cachedZingPkg = require('zingmp3-api');
  } catch (_) {
    cachedZingPkg = null;
  }
  return cachedZingPkg;
}

export function loadNctApi(customClient) {
  if (customClient) return customClient;
  if (cachedNctPkg !== undefined) return cachedNctPkg;
  try {
    const mod = require('nhaccuatui-api-full');
    cachedNctPkg = (mod && mod.default && typeof mod.default.getSong === 'function') ? mod.default : mod;
  } catch (_) {
    cachedNctPkg = null;
  }
  return cachedNctPkg;
}

const DEFAULT_CONFIG = {
  ZING_API_KEY: '88265e23d4284f25963e6eedac8fbfa3',
  ZING_SECRET_KEY: '2aa2d1c561e809b267f3638c4a307aab',
  ZING_VERSION: '1.6.34',
  SPOTIFY_CLIENT_ID: '',
  SPOTIFY_CLIENT_SECRET: '',
  ALLOWED_ORIGINS: '',
};

const USER_AGENT =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

const J = (obj, status = 200, extra = {}) =>
  new Response(JSON.stringify(obj), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...extra,
    },
  });

const zingCookieCache = { cookie: '', expiresAt: 0 };
const spotifyTokenCache = { token: '', expiresAt: 0 };

function extractFirstUrl(raw) {
  const s = String(raw || '').trim();
  if (!s) return '';
  if (/^(?:https?:\/\/|spotify:)/i.test(s)) return s;
  const m = /(https?:\/\/[^\s"'<>]+|spotify:(?:track|playlist|album|episode|user):[A-Za-z0-9._-]+)/i.exec(s);
  return m ? m[1].replace(/[),.;!?]+$/, '') : s;
}

function normalizeMatchText(str) {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Ranks playlist results by exact / prefix / substring match against the user query.
 */
export function rankPlaylistsByQuery(items, query) {
  const arr = Array.isArray(items) ? items : [];
  const qNorm = normalizeMatchText(query);
  if (!qNorm || arr.length <= 1) return arr;
  return arr
    .map((item, idx) => {
      const tNorm = normalizeMatchText(item && item.title);
      let score = 0;
      if (tNorm === qNorm) score = 3;
      else if (tNorm.startsWith(qNorm)) score = 2;
      else if (tNorm.includes(qNorm)) score = 1;
      return { item, idx, score };
    })
    .sort((a, b) => (b.score - a.score) || (a.idx - b.idx))
    .map((x) => x.item);
}

/**
 * Parses Zing MP3, NhacCuaTui, or Spotify web/URI links into `{ provider, mediaType, id, canonicalUrl }`.
 */
export function parseMusicUrl(rawUrl) {
  const s = extractFirstUrl(rawUrl);
  if (!s) return null;

  // Spotify URI: spotify:track:abc123 | spotify:playlist:xyz
  const uriM = /^spotify:(track|playlist|album|episode):([A-Za-z0-9]{10,40})$/i.exec(s);
  if (uriM) {
    const mediaType = uriM[1].toLowerCase();
    const id = uriM[2];
    return {
      provider: 'spotify',
      mediaType,
      id,
      canonicalUrl: `https://open.spotify.com/${mediaType}/${id}`,
      embedUrl: `https://open.spotify.com/embed/${mediaType}/${id}?utm_source=generator&theme=0`,
    };
  }

  // Spotify Web URL: https://open.spotify.com/(intl-vi/)?(track|playlist|album|episode)/<id>
  const spM = /^https?:\/\/(?:open|play)\.spotify\.com\/(?:intl-[a-z]{2,5}\/)?(track|playlist|album|episode)\/([A-Za-z0-9]{10,40})/i.exec(s);
  if (spM) {
    const mediaType = spM[1].toLowerCase();
    const id = spM[2];
    return {
      provider: 'spotify',
      mediaType,
      id,
      canonicalUrl: `https://open.spotify.com/${mediaType}/${id}`,
      embedUrl: `https://open.spotify.com/embed/${mediaType}/${id}?utm_source=generator&theme=0`,
    };
  }

  // Zing MP3 URL: https://zingmp3.vn/bai-hat/.../ZWBOW9CO.html
  const zM = /^https?:\/\/(?:m\.)?zingmp3\.vn\/(?:bai-hat|album|playlist)\/[^?#]*\/([A-Z0-9]{6,12})\.html/i.exec(s);
  if (zM) {
    return {
      provider: 'zing',
      mediaType: /\/(?:album|playlist)\//i.test(s) ? 'playlist' : 'song',
      id: zM[1].toUpperCase(),
      canonicalUrl: s,
    };
  }

  // NhacCuaTui legacy URL: https://www.nhaccuatui.com/bai-hat/...<key>.html | /playlist/...<key>.html
  const nctM = /^https?:\/\/(?:www\.|m\.|beta\.)?nhaccuatui\.com\/(?:bai-hat|playlist|nghe)\/[^?#]*?\.([A-Za-z0-9]{8,20})\.html/i.exec(s)
    || /^https?:\/\/(?:www\.|m\.|beta\.)?nhaccuatui\.com\/(?:bai-hat|playlist)\/[^/?#]+-([A-Za-z0-9]{8,20})\.html/i.exec(s);
  if (nctM) {
    return {
      provider: 'nct',
      mediaType: /\/playlist\//i.test(s) ? 'playlist' : 'song',
      id: nctM[1],
      canonicalUrl: s,
    };
  }

  // NhacCuaTui Nuxt URL: https://www.nhaccuatui.com/(playlist|album|song)/<key>
  const nctNuxtM = /^https?:\/\/(?:www\.|m\.|beta\.)?nhaccuatui\.com\/(playlist|album|song)\/([A-Za-z0-9]{8,24})(?:[/?#]|$)/i.exec(s);
  if (nctNuxtM) {
    const kind = nctNuxtM[1].toLowerCase();
    const key = nctNuxtM[2];
    return {
      provider: 'nct',
      mediaType: kind === 'song' ? 'song' : 'playlist',
      isAlbum: kind === 'album',
      id: key,
      canonicalUrl: `https://www.nhaccuatui.com/${kind}/${key}`,
    };
  }

  return null;
}

/**
 * Parses Spotify / Zing MP3 / NhacCuaTui account profile links or playlist links.
 */
export function parseAccountUrl(raw) {
  const s = extractFirstUrl(raw);
  if (!s) return null;

  // Spotify user profile: https://open.spotify.com/(intl-vi/)?user/<userId>
  const spUserM = /^https?:\/\/(?:open|play)\.spotify\.com\/(?:intl-[a-z]{2,5}\/)?user\/([A-Za-z0-9._-]{2,64})/i.exec(s)
    || /^spotify:user:([A-Za-z0-9._-]{2,64})$/i.exec(s);
  if (spUserM) {
    return { provider: 'spotify', kind: 'user', id: spUserM[1], canonicalUrl: `https://open.spotify.com/user/${spUserM[1]}` };
  }

  // NhacCuaTui user profile: https://www.nhaccuatui.com/user/<username>(.playlist).html or /user/<username>
  const nctUserM = /^https?:\/\/(?:www\.|m\.|beta\.)?nhaccuatui\.com\/user\/([A-Za-z0-9._-]{2,64}?)(?:\.playlist)?\.html(?:[?#].*)?$/i.exec(s)
    || /^https?:\/\/(?:www\.|m\.|beta\.)?nhaccuatui\.com\/user\/([A-Za-z0-9._-]{2,64})(?:[/?#]|$)/i.exec(s);
  if (nctUserM) {
    return { provider: 'nct', kind: 'user', id: nctUserM[1], canonicalUrl: `https://www.nhaccuatui.com/user/${nctUserM[1]}.playlist.html` };
  }

  const parsedMusic = parseMusicUrl(s);
  if (parsedMusic) {
    return {
      provider: parsedMusic.provider,
      kind: parsedMusic.mediaType,
      isAlbum: !!parsedMusic.isAlbum,
      id: parsedMusic.id,
      canonicalUrl: parsedMusic.canonicalUrl,
    };
  }
  return null;
}

/**
 * Extracts playlists from NhacCuaTui user/search HTML pages.
 */
export function parseNctUserPlaylistsHtml(html) {
  const src = String(html || '');
  const results = [];
  const seen = new Set();

  // Legacy links: /playlist/...<key>.html
  const linkRe = /<a[^>]+href="(?:https?:\/\/(?:www\.|m\.|beta\.)?nhaccuatui\.com)?(\/playlist\/[^"]+?\.([A-Za-z0-9]{8,20})\.html)"[^>]*title="([^"]+)"[^>]*>/gi;
  let m;
  while ((m = linkRe.exec(src)) && results.length < 30) {
    const pathUrl = m[1];
    const key = m[2];
    const rawTitle = stripCdata(m[3]).replace(/\s*-\s*Nghe playlist.*$/i, '').trim();
    if (!key || seen.has(key) || !rawTitle) continue;
    seen.add(key);

    const headSlice = src.slice(Math.max(0, m.index - 260), m.index + 320);
    const imgM = /<img[^>]+(?:data-src|src)="(https?:\/\/[^"]+)"/i.exec(headSlice);
    const tail = src.slice(linkRe.lastIndex, linkRe.lastIndex + 360);
    const creatorM = /class="[^"]*name_singer[^"]*"[^>]*>([^<]+)</i.exec(tail)
      || /\/user\/[^"]+"[^>]*>([^<]+)</i.exec(tail);

    results.push({
      provider: 'nct',
      mediaType: 'playlist',
      id: key,
      title: rawTitle,
      artist: creatorM ? stripCdata(creatorM[1]) : 'NhacCuaTui',
      thumb: imgM ? imgM[1] : '',
      trackCount: 0,
      externalUrl: `https://www.nhaccuatui.com${pathUrl}`,
    });
  }

  // Nuxt links: <a href="/playlist/<key>">Title</a>
  const nuxtLinkRe = /<a[^>]+href="(?:https?:\/\/(?:www\.|m\.|beta\.)?nhaccuatui\.com)?(\/playlist\/([A-Za-z0-9]{8,24}))(?:[?#][^"]*)?"[^>]*>([\s\S]{1,160}?)<\/a>/gi;
  while ((m = nuxtLinkRe.exec(src)) && results.length < 30) {
    const pathUrl = m[1];
    const key = m[2];
    const text = stripCdata(String(m[3] || '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
    if (!key || seen.has(key) || !text) continue;
    seen.add(key);
    results.push({
      provider: 'nct',
      mediaType: 'playlist',
      id: key,
      title: text,
      artist: 'NhacCuaTui',
      thumb: '',
      trackCount: 0,
      externalUrl: `https://www.nhaccuatui.com${pathUrl}`,
    });
  }
  return results;
}

// ---------------------------------------------------------------------------
// Zing MP3 API v2 Protocol (`whoant/ZingMp3API`)
// ---------------------------------------------------------------------------
export function signZingParams(apiPath, params = {}, secretKey = DEFAULT_CONFIG.ZING_SECRET_KEY) {
  const sortedKeys = Object.keys(params)
    .filter((k) => params[k] !== undefined && params[k] !== null)
    .sort();
  const paramStr = sortedKeys.map((k) => `${k}=${params[k]}`).join('');
  const sha256Hex = crypto.createHash('sha256').update(paramStr).digest('hex');
  return crypto.createHmac('sha512', secretKey).update(apiPath + sha256Hex).digest('hex');
}

async function getZingCookie(fetchImpl) {
  const now = Date.now();
  if (zingCookieCache.cookie && now < zingCookieCache.expiresAt) {
    return zingCookieCache.cookie;
  }
  const resp = await fetchImpl('https://zingmp3.vn', {
    headers: { 'user-agent': USER_AGENT, accept: 'text/html' },
  });
  let rawCookies = [];
  if (typeof resp.headers.getSetCookie === 'function') {
    rawCookies = resp.headers.getSetCookie();
  } else {
    const sc = resp.headers.get('set-cookie');
    if (sc) rawCookies = sc.split(/,(?=[^ ;]+=)/);
  }
  const pairs = rawCookies
    .map((c) => String(c || '').split(';')[0].trim())
    .filter(Boolean);
  const cookieHeader = pairs.join('; ');
  if (cookieHeader) {
    zingCookieCache.cookie = cookieHeader;
    zingCookieCache.expiresAt = now + 10 * 60 * 1000;
  }
  return cookieHeader;
}

async function zingRequest(apiPath, extraParams, cfg, fetchImpl) {
  const ctime = String(Math.floor(Date.now() / 1000));
  const version = cfg.ZING_VERSION || DEFAULT_CONFIG.ZING_VERSION;
  const apiKey = cfg.ZING_API_KEY || DEFAULT_CONFIG.ZING_API_KEY;
  const secretKey = cfg.ZING_SECRET_KEY || DEFAULT_CONFIG.ZING_SECRET_KEY;

  // Zing MP3 v2 /search/multi & chart-home reject `q`, `count`, `page` inside HMAC params (`Incorect signature`).
  const signFields = { ctime, version };
  for (const [k, v] of Object.entries(extraParams || {})) {
    if (k !== 'q' && k !== 'count' && k !== 'page' && v !== undefined && v !== null) {
      signFields[k] = v;
    }
  }
  const sig = signZingParams(apiPath, signFields, secretKey);
  const qs = new URLSearchParams({
    ...extraParams,
    ctime,
    version,
    sig,
    apiKey,
  });

  const cookie = await getZingCookie(fetchImpl).catch(() => '');
  const resp = await fetchImpl(`https://zingmp3.vn${apiPath}?${qs.toString()}`, {
    headers: {
      'user-agent': USER_AGENT,
      referer: 'https://zingmp3.vn/',
      accept: 'application/json',
      ...(cookie ? { cookie } : {}),
    },
  });
  if (!resp.ok) {
    throw new Error(`Zing MP3 phản hồi HTTP ${resp.status}`);
  }
  return resp.json();
}

async function deezerSearch(query, targetProvider, fetchImpl) {
  const resp = await fetchImpl(`https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=12`, {
    headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
  });
  if (!resp.ok) return [];
  const j = await resp.json().catch(() => null);
  return ((j && j.data) || [])
    .filter((t) => t && t.id && t.title)
    .map((t) => ({
      provider: targetProvider || 'zing',
      id: 'dz_' + String(t.id),
      mediaType: 'song',
      title: String(t.title || '').trim(),
      artist: String((t.artist && t.artist.name) || 'Artist').trim(),
      thumb: String((t.album && (t.album.cover_medium || t.album.cover)) || '').trim(),
      durationSec: Number(t.duration) || 30,
      streamUrl: String(t.preview || '').trim(),
      previewUrl: String(t.preview || '').trim(),
      externalUrl: String(t.link || `https://www.deezer.com/track/${t.id}`),
      fallbackSource: 'deezer',
    }));
}

async function deezerChart(targetProvider, fetchImpl) {
  const resp = await fetchImpl('https://api.deezer.com/chart/0/tracks?limit=15', {
    headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
  });
  if (!resp.ok) return [];
  const j = await resp.json().catch(() => null);
  return ((j && j.data) || [])
    .filter((t) => t && t.id && t.title)
    .map((t) => ({
      provider: targetProvider || 'zing',
      id: 'dz_' + String(t.id),
      mediaType: 'song',
      title: String(t.title || '').trim(),
      artist: String((t.artist && t.artist.name) || 'Artist').trim(),
      thumb: String((t.album && (t.album.cover_medium || t.album.cover)) || '').trim(),
      durationSec: Number(t.duration) || 30,
      streamUrl: String(t.preview || '').trim(),
      previewUrl: String(t.preview || '').trim(),
      externalUrl: String(t.link || `https://www.deezer.com/track/${t.id}`),
      fallbackSource: 'deezer',
    }));
}

async function deezerSearchPlaylists(query, targetProvider, fetchImpl) {
  const resp = await fetchImpl(`https://api.deezer.com/search/playlist?q=${encodeURIComponent(query)}&limit=12`, {
    headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
  });
  if (!resp.ok) return [];
  const j = await resp.json().catch(() => null);
  return ((j && j.data) || [])
    .filter((p) => p && p.id && p.title)
    .map((p) => ({
      provider: targetProvider || 'zing',
      mediaType: 'playlist',
      id: 'dzpl_' + String(p.id),
      title: String(p.title || '').trim(),
      artist: String((p.user && p.user.name) || 'Deezer').trim(),
      thumb: String(p.picture_medium || p.picture || '').trim(),
      trackCount: Number(p.nb_tracks) || 0,
      externalUrl: String(p.link || `https://www.deezer.com/playlist/${p.id}`),
      fallbackSource: 'deezer',
    }));
}

async function deezerPlaylistTracks(dzPlId, targetProvider, fetchImpl) {
  const numId = String(dzPlId || '').replace(/^dzpl_/i, '').trim();
  if (!/^\d+$/.test(numId)) return [];
  const resp = await fetchImpl(`https://api.deezer.com/playlist/${encodeURIComponent(numId)}/tracks?limit=30`, {
    headers: { 'user-agent': USER_AGENT, accept: 'application/json' },
  });
  if (!resp.ok) return [];
  const j = await resp.json().catch(() => null);
  return ((j && j.data) || [])
    .filter((t) => t && t.id && t.title)
    .map((t) => ({
      provider: targetProvider || 'zing',
      id: 'dz_' + String(t.id),
      mediaType: 'song',
      title: String(t.title || '').trim(),
      artist: String((t.artist && t.artist.name) || 'Artist').trim(),
      thumb: String((t.album && (t.album.cover_medium || t.album.cover)) || '').trim(),
      durationSec: Number(t.duration) || 30,
      streamUrl: String(t.preview || '').trim(),
      previewUrl: String(t.preview || '').trim(),
      externalUrl: String(t.link || `https://www.deezer.com/track/${t.id}`),
      fallbackSource: 'deezer',
    }));
}

function parseDurationSeconds(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return Math.max(0, Math.round(val));
  const s = String(val || '').trim();
  if (!s) return 0;
  if (/^\d+(?:\.\d+)?$/.test(s)) return Math.max(0, Math.round(Number(s)));
  const parts = s.split(':').map((p) => Number(p));
  if (parts.some((n) => !Number.isFinite(n))) return 0;
  return parts.reduce((acc, n) => acc * 60 + n, 0);
}

function extractNctArtists(raw) {
  if (!raw || typeof raw !== 'object') return 'NhacCuaTui';
  if (raw.artistName && String(raw.artistName).trim()) {
    return String(raw.artistName).trim();
  }
  if (Array.isArray(raw.listArtist) && raw.listArtist.length) {
    const names = raw.listArtist
      .map((a) => (typeof a === 'string' ? a : (a && (a.name || a.title))))
      .filter(Boolean);
    if (names.length) return names.join(', ');
  }
  if (Array.isArray(raw.artists) && raw.artists.length) {
    const names = raw.artists
      .map((a) => (typeof a === 'string' ? a : (a && (a.name || a.title))))
      .filter(Boolean);
    if (names.length) return names.join(', ');
  }
  return String(raw.artist || (typeof raw.artists === 'string' ? raw.artists : '') || raw.creator || 'NhacCuaTui').trim();
}

function extractNctStreamUrl(songObj) {
  if (!songObj || typeof songObj !== 'object') return '';
  const streamArr = Array.isArray(songObj.streamURL)
    ? songObj.streamURL
    : (Array.isArray(songObj.streamUrls) ? songObj.streamUrls : null);
  if (streamArr) {
    const valid = streamArr
      .map((u) => {
        if (typeof u === 'string') return { streamUrl: u, quality: '', onlyVIP: false };
        if (u && typeof u === 'object') {
          return {
            streamUrl: u.stream || u.streamUrl || u.url || '',
            quality: String(u.type || u.quality || ''),
            onlyVIP: !!u.onlyVIP,
          };
        }
        return null;
      })
      .filter((u) => u && !u.onlyVIP && /^https?:\/\//i.test(u.streamUrl));
    const preferred = valid.find((u) => u.quality === '320') || valid.find((u) => u.quality === '128') || valid[0];
    if (preferred) return String(preferred.streamUrl).trim();
  }
  const direct = songObj.streamUrl || songObj.stream || songObj.locationHQ || songObj.location || '';
  return /^https?:\/\//i.test(String(direct)) ? String(direct).trim() : '';
}

function unwrapNctSong(res) {
  if (!res || typeof res !== 'object') return null;
  if (res.song && typeof res.song === 'object') return res.song;
  if (res.data && res.data.song && typeof res.data.song === 'object') return res.data.song;
  if (res.key || res.songKey || res.id || res.streamUrls || res.streamUrl) return res;
  return null;
}

function unwrapNctPlaylist(res) {
  if (!res || typeof res !== 'object') return null;
  if (res.playlist && typeof res.playlist === 'object') return res.playlist;
  if (res.data && res.data.playlist && typeof res.data.playlist === 'object') return res.data.playlist;
  if (Array.isArray(res.songs) || Array.isArray(res.song)) return res;
  return null;
}

function unwrapNctLyric(res) {
  if (!res) return '';
  if (typeof res === 'string') return res;
  if (typeof res.lyric === 'string') return res.lyric;
  if (res.lyric && typeof res.lyric.lyric === 'string') return res.lyric.lyric;
  if (res.data && res.data.lyric && typeof res.data.lyric.lyric === 'string') return res.data.lyric.lyric;
  if (res.data && typeof res.data.lyric === 'string') return res.data.lyric;
  return '';
}

export function normalizeTrack(raw, provider) {
  if (!raw || typeof raw !== 'object') return null;
  if (provider === 'zing') {
    const id = String(raw.encodeId || raw.id || '').trim();
    if (!id) return null;
    return {
      provider: 'zing',
      id,
      mediaType: 'song',
      title: String(raw.title || 'Không rõ tên bài').trim(),
      artist: String(raw.artistsNames || raw.artist || 'Zing MP3').trim(),
      thumb: String(raw.thumbnailM || raw.thumbnail || '').trim(),
      durationSec: Number(raw.duration) || 0,
      isVip: Number(raw.streamingStatus) === 2,
      externalUrl: raw.link ? `https://zingmp3.vn${raw.link}` : `https://zingmp3.vn/bai-hat/song/${id}.html`,
    };
  }
  if (provider === 'nct') {
    const id = String(raw.key || raw.songKey || raw.id || '').trim();
    if (!id) return null;
    const streamUrl = extractNctStreamUrl(raw);
    return {
      provider: 'nct',
      id,
      mediaType: 'song',
      title: String(raw.title || raw.name || 'Không rõ tên bài').trim(),
      artist: extractNctArtists(raw),
      thumb: String(raw.thumb || raw.thumbnail || raw.image || raw.avatar || '').trim(),
      durationSec: parseDurationSeconds(raw.durationSec ?? raw.duration),
      streamUrl,
      externalUrl: String(raw.url || raw.linkShare || `https://www.nhaccuatui.com/song/${id}`),
    };
  }
  if (provider === 'spotify') {
    const id = String(raw.id || '').trim();
    const mediaType = String(raw.type || raw.mediaType || 'track').toLowerCase();
    if (!id) return null;
    const artists = Array.isArray(raw.artists)
      ? raw.artists.map((a) => a.name).filter(Boolean).join(', ')
      : String(raw.artist || (raw.owner && raw.owner.display_name) || 'Spotify');
    const imgs = (raw.album && raw.album.images) || raw.images || [];
    const thumb = (imgs[0] && imgs[0].url) || String(raw.thumb || '');
    return {
      provider: 'spotify',
      id,
      mediaType,
      title: String(raw.name || raw.title || 'Spotify Audio').trim(),
      artist: artists.trim(),
      thumb,
      durationSec: raw.duration_ms ? Math.round(raw.duration_ms / 1000) : (Number(raw.durationSec) || 0),
      previewUrl: raw.preview_url ? String(raw.preview_url) : '',
      embedUrl: `https://open.spotify.com/embed/${mediaType}/${id}?utm_source=generator&theme=0`,
      externalUrl: (raw.external_urls && raw.external_urls.spotify) || `https://open.spotify.com/${mediaType}/${id}`,
    };
  }
  return null;
}

export function normalizePlaylist(raw, provider) {
  if (!raw || typeof raw !== 'object') return null;
  if (provider === 'spotify') {
    const id = String(raw.id || '').trim();
    if (!id) return null;
    const imgs = raw.images || [];
    return {
      provider: 'spotify',
      mediaType: 'playlist',
      id,
      title: String(raw.name || raw.title || 'Playlist Spotify').trim(),
      artist: String((raw.owner && (raw.owner.display_name || raw.owner.id)) || raw.artist || 'Spotify').trim(),
      thumb: String((imgs[0] && imgs[0].url) || raw.thumb || '').trim(),
      trackCount: Number((raw.tracks && raw.tracks.total) || raw.trackCount || 0) || 0,
      embedUrl: `https://open.spotify.com/embed/playlist/${id}?utm_source=generator&theme=0`,
      externalUrl: String((raw.external_urls && raw.external_urls.spotify) || raw.externalUrl || `https://open.spotify.com/playlist/${id}`),
    };
  }
  if (provider === 'zing') {
    const id = String(raw.encodeId || raw.id || '').trim();
    if (!id) return null;
    return {
      provider: 'zing',
      mediaType: 'playlist',
      id,
      title: String(raw.title || raw.name || 'Playlist Zing MP3').trim(),
      artist: String(raw.artistsNames || raw.userName || raw.artist || 'Zing MP3').trim(),
      thumb: String(raw.thumbnailM || raw.thumbnail || raw.thumb || '').trim(),
      trackCount: Number((raw.song && (raw.song.total || (Array.isArray(raw.song.items) && raw.song.items.length))) || raw.total || raw.trackCount || 0) || 0,
      externalUrl: raw.link ? `https://zingmp3.vn${raw.link}` : `https://zingmp3.vn/playlist/p/${id}.html`,
    };
  }
  if (provider === 'nct') {
    const id = String(raw.key || raw.playlistKey || raw.id || '').trim();
    if (!id) return null;
    const songsArr = raw.songs || raw.song || raw.listSong;
    return {
      provider: 'nct',
      mediaType: 'playlist',
      id,
      title: String(raw.title || raw.name || 'Playlist NhacCuaTui').trim(),
      artist: extractNctArtists(raw),
      thumb: String(raw.thumbnail || raw.thumb || raw.image || raw.avatar || '').trim(),
      trackCount: Number(raw.numOfItems || raw.totalSongs || (Array.isArray(songsArr) ? songsArr.length : 0) || raw.trackCount || 0) || 0,
      externalUrl: String(raw.url || raw.externalUrl || raw.linkShare || `https://www.nhaccuatui.com/playlist/${id}`),
    };
  }
  return null;
}

// ---------------------------------------------------------------------------
// NhacCuaTui (`tuannvbg/nct-api-v2` XML & search parser)
// ---------------------------------------------------------------------------
function stripCdata(val) {
  return String(val || '')
    .replace(/^<!\[CDATA\[/, '')
    .replace(/\]\]>$/, '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .trim();
}

export function parseNctXmlStream(xmlText) {
  const xml = String(xmlText || '');
  const getTag = (tag) => {
    const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, 'i').exec(xml);
    return m ? stripCdata(m[1]) : '';
  };
  const loc = getTag('locationHQ') || getTag('location') || getTag('newtab');
  const title = getTag('title');
  const creator = getTag('creator');
  const avatar = getTag('avatar');
  const key = getTag('key') || getTag('id');
  return {
    streamUrl: /^https?:\/\//i.test(loc) ? loc : '',
    title,
    artist: creator,
    thumb: /^https?:\/\//i.test(avatar) ? avatar : '',
    key,
  };
}

export function parseNctSearchHtml(html) {
  const src = String(html || '');
  const results = [];
  const seen = new Set();

  // Pattern 1: Standard NCT song list item links (`https://www.nhaccuatui.com/bai-hat/<slug>.<key>.html`)
  const linkRe = /<a[^>]+href="(https?:\/\/(?:www\.)?nhaccuatui\.com\/bai-hat\/[^"]+?\.([A-Za-z0-9]{8,20})\.html)"[^>]*title="([^"]+)"[^>]*>/gi;
  let m;
  while ((m = linkRe.exec(src)) && results.length < 15) {
    const url = m[1];
    const key = m[2];
    const rawTitle = stripCdata(m[3]).replace(/\s*-\s*Nghe nhạc.*$/i, '').trim();
    if (!key || seen.has(key) || !rawTitle) continue;
    seen.add(key);

    // Look slightly ahead for singer name inside the same block
    const tail = src.slice(linkRe.lastIndex, linkRe.lastIndex + 420);
    const singerM = /class="[^"]*name_singer[^"]*"[^>]*>([^<]+)</i.exec(tail)
      || /\/ca-si\/[^"]+"[^>]*>([^<]+)</i.exec(tail);
    const artist = singerM ? stripCdata(singerM[1]) : 'NhacCuaTui';

    results.push(normalizeTrack({ key, title: rawTitle, artist, url }, 'nct'));
  }

  return results;
}

async function nctFetchSongStream(songKey, fetchImpl) {
  const key = String(songKey || '').trim();
  if (!/^[A-Za-z0-9]{6,24}$/.test(key)) {
    throw new Error('Mã bài hát NhacCuaTui không hợp lệ.');
  }
  const pageUrl = `https://www.nhaccuatui.com/bai-hat/x.${key}.html`;
  const pageResp = await fetchImpl(pageUrl, {
    headers: { 'user-agent': USER_AGENT, accept: 'text/html' },
  });
  if (!pageResp.ok) throw new Error(`NhacCuaTui trả về HTTP ${pageResp.status}`);
  const html = await pageResp.text();

  const xmlUrlM = /player\.peConfig\.xmlURL\s*=\s*["']([^"']+)["']/i.exec(html)
    || /xmlURL\s*:\s*["']([^"']+)["']/i.exec(html);
  if (!xmlUrlM) {
    throw new Error('Không tìm thấy luồng phát NhacCuaTui cho bài hát này.');
  }
  const xmlResp = await fetchImpl(xmlUrlM[1], {
    headers: { 'user-agent': USER_AGENT, referer: 'https://www.nhaccuatui.com/' },
  });
  if (!xmlResp.ok) throw new Error(`Không đọc được XML nhạc NhacCuaTui (${xmlResp.status}).`);
  const parsed = parseNctXmlStream(await xmlResp.text());
  if (!parsed.streamUrl) {
    throw new Error('Bài hát NhacCuaTui này không có luồng MP3 công khai.');
  }
  return {
    id: key,
    provider: 'nct',
    streamUrl: parsed.streamUrl,
    title: parsed.title || 'Nhạc NhacCuaTui',
    artist: parsed.artist || 'NhacCuaTui',
    thumb: parsed.thumb || '',
  };
}

/**
 * Decodes Nuxt 3 `<script id="__NUXT_DATA__">` SSR payloads safely with cycle protection.
 */
export function decodeNuxtData(html) {
  const m = /<script[^>]+id=["']__NUXT_DATA__["'][^>]*>([\s\S]*?)<\/script>/i.exec(String(html || ''));
  if (!m) return null;
  let arr;
  try {
    arr = JSON.parse(m[1]);
  } catch (_) {
    return null;
  }
  if (!Array.isArray(arr) || !arr.length) return null;
  const wrappers = new Set(['ShallowReactive', 'Reactive', 'Ref', 'ShallowRef', 'EmptyRef']);
  const cache = new Map();
  function resolve(idx, depth = 0) {
    if (typeof idx !== 'number' || idx < 0 || idx >= arr.length || depth > 25) return idx;
    if (cache.has(idx)) return cache.get(idx);
    const val = arr[idx];
    if (val === null || typeof val !== 'object') return val;
    if (Array.isArray(val)) {
      if (typeof val[0] === 'string' && wrappers.has(val[0])) {
        const inner = resolve(val[1], depth + 1);
        cache.set(idx, inner);
        return inner;
      }
      const out = [];
      cache.set(idx, out);
      for (let i = 0; i < val.length; i++) out.push(resolve(val[i], depth + 1));
      return out;
    }
    const out = {};
    cache.set(idx, out);
    for (const [k, v] of Object.entries(val)) out[k] = resolve(v, depth + 1);
    return out;
  }
  return resolve(0);
}

function extractPlaylistsFromSearchData(scr) {
  if (!scr || typeof scr !== 'object') return [];
  const buckets = Array.isArray(scr)
    ? scr
    : [
        ...(Array.isArray(scr.playlists) ? scr.playlists : []),
        ...(Array.isArray(scr.albums) ? scr.albums : []),
        ...(Array.isArray(scr.list) ? scr.list : []),
        ...(Array.isArray(scr.items) ? scr.items : []),
        ...(Array.isArray(scr.data) ? scr.data : []),
      ];
  return buckets;
}

async function nctFetchNuxtSearch(query, fetchImpl, opts = {}) {
  const qNorm = normalizeMatchText(query);
  const urls = opts.includePlaylistTab
    ? [
        `https://www.nhaccuatui.com/search?key=${encodeURIComponent(query)}&tab=playlist`,
        `https://www.nhaccuatui.com/search?key=${encodeURIComponent(query)}`,
      ]
    : [`https://www.nhaccuatui.com/search?key=${encodeURIComponent(query)}`];

  const songs = [];
  const songSeen = new Set();
  const playlists = [];
  const plSeen = new Set();

  for (let i = 0; i < urls.length; i++) {
    const resp = await fetchImpl(urls[i], {
      headers: { 'user-agent': USER_AGENT, accept: 'text/html' },
    }).catch(() => null);
    if (!resp || !resp.ok) continue;
    const html = await resp.text();
    const decoded = decodeNuxtData(html);
    const scr = decoded && decoded.data && decoded.data['search-category-result'] && decoded.data['search-category-result'].data;
    if (scr && typeof scr === 'object') {
      const sArr = Array.isArray(scr.songs) ? scr.songs : [];
      for (const s of sArr) {
        const normS = normalizeTrack(s, 'nct');
        if (normS && !songSeen.has(normS.id)) {
          songSeen.add(normS.id);
          songs.push(normS);
        }
      }
      for (const p of extractPlaylistsFromSearchData(scr)) {
        const normP = normalizePlaylist(p, 'nct');
        if (normP && !plSeen.has(normP.id)) {
          plSeen.add(normP.id);
          playlists.push(normP);
        }
      }
    }
    if (!playlists.length) {
      for (const hp of parseNctUserPlaylistsHtml(html)) {
        if (hp && !plSeen.has(hp.id)) {
          plSeen.add(hp.id);
          playlists.push(hp);
        }
      }
    }
    if (opts.includePlaylistTab && i === 0 && playlists.length >= 5) {
      const hasExact = playlists.some((p) => normalizeMatchText(p.title) === qNorm);
      if (hasExact) break;
    }
  }
  return {
    songs,
    playlists: rankPlaylistsByQuery(playlists, query),
  };
}

async function nctFetchNuxtPlaylist(key, fetchImpl, preferAlbum = false) {
  const cleanKey = String(key || '').trim();
  if (!cleanKey) return null;
  const paths = preferAlbum ? ['album', 'playlist'] : ['playlist', 'album'];
  for (const kind of paths) {
    const resp = await fetchImpl(`https://www.nhaccuatui.com/${kind}/${encodeURIComponent(cleanKey)}`, {
      headers: { 'user-agent': USER_AGENT, accept: 'text/html' },
    }).catch(() => null);
    if (!resp || !resp.ok) continue;
    const decoded = decodeNuxtData(await resp.text());
    const dataObj = decoded && decoded.data;
    if (!dataObj || typeof dataObj !== 'object') continue;
    let detail = dataObj[`dataDetail:${cleanKey}`];
    if (!detail) {
      const firstKey = Object.keys(dataObj).find((k) => k.startsWith('dataDetail:'));
      if (firstKey) detail = dataObj[firstKey];
    }
    if (!detail || typeof detail !== 'object') continue;
    const tracks = (Array.isArray(detail.listSong) ? detail.listSong : [])
      .map((s) => normalizeTrack(s, 'nct'))
      .filter(Boolean);
    const hasTitle = String(detail.name || detail.title || '').trim().length > 0;
    if (!hasTitle && !tracks.length) continue;
    return {
      playlist: hasTitle ? normalizePlaylist(detail, 'nct') : null,
      tracks,
    };
  }
  return null;
}

async function nctFetchNuxtSongStream(key, fetchImpl) {
  const cleanKey = String(key || '').trim();
  if (!/^[A-Za-z0-9]{6,24}$/.test(cleanKey)) return null;
  const resp = await fetchImpl(`https://www.nhaccuatui.com/song/${encodeURIComponent(cleanKey)}`, {
    headers: { 'user-agent': USER_AGENT, accept: 'text/html' },
  }).catch(() => null);
  if (!resp || !resp.ok) return null;
  const decoded = decodeNuxtData(await resp.text());
  const dataObj = decoded && decoded.data;
  if (!dataObj || typeof dataObj !== 'object') return null;
  let detail = dataObj[`dataDetail:${cleanKey}`];
  if (!detail) {
    const firstKey = Object.keys(dataObj).find((k) => k.startsWith('dataDetail:'));
    if (firstKey) detail = dataObj[firstKey];
  }
  if (!detail || typeof detail !== 'object') return null;
  const streamUrl = extractNctStreamUrl(detail);
  if (!streamUrl) return null;
  const norm = normalizeTrack(detail, 'nct') || { title: 'Nhạc NhacCuaTui', artist: 'NhacCuaTui', thumb: '' };
  return {
    id: cleanKey,
    provider: 'nct',
    streamUrl,
    title: norm.title,
    artist: norm.artist,
    thumb: norm.thumb,
  };
}

// ---------------------------------------------------------------------------
// Spotify Web API (`developer.spotify.com/documentation/web-api`)
// ---------------------------------------------------------------------------
async function getSpotifyToken(cfg, userToken, fetchImpl) {
  const cleanUser = String(userToken || '').replace(/^Bearer\s+/i, '').trim();
  if (cleanUser.length >= 20) return cleanUser;

  const now = Date.now();
  if (spotifyTokenCache.token && now < spotifyTokenCache.expiresAt) {
    return spotifyTokenCache.token;
  }
  if (!cfg.SPOTIFY_CLIENT_ID || !cfg.SPOTIFY_CLIENT_SECRET) {
    return null;
  }
  const basic = Buffer.from(`${cfg.SPOTIFY_CLIENT_ID}:${cfg.SPOTIFY_CLIENT_SECRET}`).toString('base64');
  const resp = await fetchImpl('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      authorization: `Basic ${basic}`,
      'content-type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  if (!resp.ok) throw new Error(`Spotify OAuth trả về lỗi HTTP ${resp.status}`);
  const j = await resp.json();
  if (!j || !j.access_token) throw new Error('Spotify không trả về access_token.');
  spotifyTokenCache.token = j.access_token;
  spotifyTokenCache.expiresAt = now + Math.max(60, (Number(j.expires_in) || 3600) - 60) * 1000;
  return j.access_token;
}

const ALLOWED_AUDIO_HOST_RE = /(^|\.)(nct\.vn|zmdcdn\.me|dzcdn\.net|zingmp3\.vn)$/i;
const MAX_AUDIO_PROXY_BYTES = 25 * 1024 * 1024;

/**
 * Validates that an upstream audio download URL is HTTPS and on an allowlisted CDN host.
 */
export function isAllowedAudioProxyUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
  if (!s || s.length > 2000) return false;
  let u;
  try {
    u = new URL(s);
  } catch (_) {
    return false;
  }
  if (u.protocol !== 'https:') return false;
  if (u.username || u.password) return false;
  return ALLOWED_AUDIO_HOST_RE.test(u.hostname || '');
}

// ---------------------------------------------------------------------------
// Main Gateway Router (`GET /api/music?provider=zing|nct|spotify&action=...`)
// ---------------------------------------------------------------------------
export async function handleMusicRequest(request, env = {}, fetchImpl = fetch, deps = {}) {
  const zingClient = deps.zingClient || (fetchImpl === fetch ? loadZingMp3Api() : null);
  const nctClient = deps.nctClient || (fetchImpl === fetch ? loadNctApi() : null);
  const cfg = {
    ...DEFAULT_CONFIG,
    ...Object.fromEntries(
      Object.entries(env || {}).filter(([k, v]) => k in DEFAULT_CONFIG && typeof v === 'string' && v !== '')
    ),
  };

  const url = new URL(request.url);
  const origin = request.headers.get('origin');
  const allowed = String(cfg.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  let originHost = '';
  try { if (origin && origin !== 'null') originHost = new URL(origin).host; } catch (_) {}
  const isWebViewOrigin = !!(origin && /^(?:tauri:\/\/localhost|https?:\/\/tauri\.localhost|capacitor:\/\/localhost)$/i.test(origin));
  const originOk = !origin || origin === 'null' || (originHost && originHost === url.host) || isWebViewOrigin || allowed.includes(origin);
  const cors =
    origin && origin !== 'null' && originOk && originHost !== url.host
      ? {
          'access-control-allow-origin': origin,
          'access-control-allow-headers': 'content-type, x-spotify-token',
          'access-control-allow-methods': 'GET, OPTIONS',
          vary: 'origin',
        }
      : {};

  if (request.method === 'OPTIONS') {
    return new Response(null, { status: originOk ? 204 : 403, headers: cors });
  }
  if (!originOk) {
    return J({ error: 'Nguồn gọi không được phép.' }, 403, cors);
  }
  if (request.method !== 'GET') {
    return J({ error: 'Chỉ hỗ trợ phương thức GET.' }, 405, cors);
  }

  const sp = url.searchParams;
  let provider = String(sp.get('provider') || '').toLowerCase();
  const action = String(sp.get('action') || 'search').toLowerCase();
  const q = String(sp.get('q') || '').trim();
  const id = String(sp.get('id') || '').trim();
  const rawUrl = String(sp.get('url') || '').trim();

  if (action === 'status') {
    return J(
      {
        ok: true,
        providers: {
          zing: true,
          nct: true,
          spotifyWebApi: !!(cfg.SPOTIFY_CLIENT_ID && cfg.SPOTIFY_CLIENT_SECRET),
          spotifyEmbed: true,
          zingLibrary: zingClient ? 'zingmp3-api (whoant/ZingMp3API)' : 'native-v2-fallback',
          nctLibrary: nctClient ? 'nhaccuatui-api-full' : 'native-xml-fallback',
        },
      },
      200,
      cors
    );
  }

  if (action === 'audio') {
    if (!rawUrl || !isAllowedAudioProxyUrl(rawUrl)) {
      return J({ error: 'Nguồn âm thanh không nằm trong danh sách cho phép.' }, 403, cors);
    }
    try {
      const targetUrl = new URL(rawUrl);
      const host = (targetUrl.hostname || '').toLowerCase();
      const ref = host.endsWith('nct.vn')
        ? 'https://www.nhaccuatui.com/'
        : ((host.endsWith('zingmp3.vn') || host.endsWith('zmdcdn.me')) ? 'https://zingmp3.vn/' : '');
      const resp = await fetchImpl(rawUrl, {
        headers: {
          'user-agent': USER_AGENT,
          ...(ref ? { referer: ref } : {}),
        },
      });
      if (!resp.ok) {
        return J({ error: `Nguồn âm thanh trả về HTTP ${resp.status}.` }, 502, cors);
      }
      const lenHeader = Number(resp.headers.get('content-length') || 0);
      if (lenHeader > MAX_AUDIO_PROXY_BYTES) {
        return J({ error: 'Tệp âm thanh vượt quá giới hạn 25 MB.' }, 413, cors);
      }
      const buf = await resp.arrayBuffer();
      if (buf.byteLength > MAX_AUDIO_PROXY_BYTES) {
        return J({ error: 'Tệp âm thanh vượt quá giới hạn 25 MB.' }, 413, cors);
      }
      const cType = resp.headers.get('content-type') || 'audio/mpeg';
      return new Response(buf, {
        status: 200,
        headers: {
          'content-type': /^audio\//i.test(cType) ? cType : 'audio/mpeg',
          'cache-control': 'private, max-age=300',
          ...cors,
        },
      });
    } catch (e) {
      return J({ error: 'Không tải được âm thanh: ' + (e && e.message) }, 502, cors);
    }
  }

  if (action === 'resolve' && rawUrl) {
    const parsed = parseMusicUrl(rawUrl);
    if (!parsed) {
      return J({ error: 'Chưa nhận diện được liên kết Zing MP3, NhacCuaTui hoặc Spotify.' }, 400, cors);
    }
    provider = parsed.provider;
    if (provider === 'spotify') {
      let title = `Spotify ${parsed.mediaType}`;
      let thumb = '';
      try {
        const oe = await fetchImpl(
          `https://open.spotify.com/oembed?url=${encodeURIComponent(parsed.canonicalUrl)}`
        );
        if (oe.ok) {
          const oj = await oe.json();
          if (oj && oj.title) title = oj.title;
          if (oj && oj.thumbnail_url) thumb = oj.thumbnail_url;
        }
      } catch (_) {}
      return J(
        {
          ok: true,
          provider: 'spotify',
          item: {
            provider: 'spotify',
            id: parsed.id,
            mediaType: parsed.mediaType,
            title,
            artist: 'Spotify',
            thumb,
            embedUrl: parsed.embedUrl,
            externalUrl: parsed.canonicalUrl,
          },
        },
        200,
        cors
      );
    }
    if (provider === 'nct') {
      if (parsed.mediaType === 'playlist') {
        try {
          let title = 'Playlist NhacCuaTui';
          let items = [];
          if (nctClient && typeof nctClient.getPlaylistDetail === 'function') {
            const rawPl = await nctClient.getPlaylistDetail(parsed.id).catch(() => null);
            const pl = unwrapNctPlaylist(rawPl);
            const rawSongs = (pl && (pl.songs || pl.song)) || [];
            if (Array.isArray(rawSongs) && rawSongs.length) {
              items = rawSongs.map((s) => normalizeTrack(s, 'nct')).filter(Boolean);
              if (pl && pl.title) title = pl.title;
            }
          }
          if (!items.length) {
            const nuxtPl = await nctFetchNuxtPlaylist(parsed.id, fetchImpl, !!parsed.isAlbum).catch(() => null);
            if (nuxtPl && Array.isArray(nuxtPl.tracks) && nuxtPl.tracks.length) {
              items = nuxtPl.tracks;
              if (nuxtPl.playlist && nuxtPl.playlist.title) title = nuxtPl.playlist.title;
            }
          }
          if (!items.length) {
            return J({ error: 'Không tải được danh sách bài hát từ playlist NhacCuaTui này.', code: 'NCT_PLAYLIST_ERROR' }, 502, cors);
          }
          return J(
            {
              ok: true,
              provider: 'nct',
              mediaType: 'playlist',
              title,
              items,
            },
            200,
            cors
          );
        } catch (e) {
          return J({ error: e.message, code: 'NCT_PLAYLIST_ERROR' }, 502, cors);
        }
      }
      try {
        if (nctClient && typeof nctClient.getSong === 'function') {
          const songRes = await nctClient.getSong(parsed.id).catch(() => null);
          const songObj = unwrapNctSong(songRes);
          const streamUrl = extractNctStreamUrl(songObj);
          if (streamUrl) {
            const norm = normalizeTrack(songObj, 'nct') || { provider: 'nct', id: parsed.id, title: 'Nhạc NhacCuaTui', artist: 'NhacCuaTui' };
            return J({ ok: true, provider: 'nct', item: { ...norm, streamUrl } }, 200, cors);
          }
        }
        const nuxtSong = await nctFetchNuxtSongStream(parsed.id, fetchImpl).catch(() => null);
        if (nuxtSong && nuxtSong.streamUrl) {
          return J({ ok: true, provider: 'nct', item: nuxtSong }, 200, cors);
        }
        const st = await nctFetchSongStream(parsed.id, fetchImpl);
        return J({ ok: true, provider: 'nct', item: st }, 200, cors);
      } catch (e) {
        return J({ error: e.message, code: 'NCT_RESOLVE_ERROR' }, 502, cors);
      }
    }
    if (provider === 'zing') {
      if (parsed.mediaType === 'playlist') {
        try {
          let plData = null;
          if (zingClient && typeof zingClient.getDetailPlaylist === 'function') {
            plData = await zingClient.getDetailPlaylist(parsed.id).catch(() => null);
          }
          if (!plData) {
            const natPl = await zingRequest('/api/v2/page/get/playlist', { id: parsed.id }, cfg, fetchImpl);
            plData = natPl && natPl.data;
          }
          const rawList = (plData && plData.song && plData.song.items) || [];
          const items = rawList.map((s) => normalizeTrack(s, 'zing')).filter(Boolean);
          return J({ ok: true, provider: 'zing', mediaType: 'playlist', title: (plData && plData.title) || 'Playlist Zing MP3', items }, 200, cors);
        } catch (e) {
          return J({ error: e.message, code: 'ZING_PLAYLIST_ERROR' }, 502, cors);
        }
      }
      try {
        let pkgFull = null;
        if (zingClient && typeof zingClient.getFullInfo === 'function') {
          pkgFull = await zingClient.getFullInfo(parsed.id).catch(() => null);
        }
        if (pkgFull && pkgFull.streaming) {
          const songData = normalizeTrack(pkgFull, 'zing') || { provider: 'zing', id: parsed.id, title: 'Zing MP3 Track', artist: 'Zing MP3' };
          const st128 = pkgFull.streaming['128'];
          const st320 = pkgFull.streaming['320'];
          const streamUrl = (st128 && /^https?:\/\//i.test(st128) && st128) || (st320 && /^https?:\/\//i.test(st320) && st320) || '';
          if (!streamUrl) {
            return J({ error: 'Bài hát Zing MP3 yêu cầu VIP hoặc không phát trực tiếp được.', vipOnly: true }, 403, cors);
          }
          return J({ ok: true, provider: 'zing', item: { ...songData, streamUrl } }, 200, cors);
        }

        const [infoRes, stRes] = await Promise.all([
          zingRequest('/api/v2/page/get/song', { id: parsed.id }, cfg, fetchImpl).catch(() => null),
          zingRequest('/api/v2/song/get/streaming', { id: parsed.id }, cfg, fetchImpl),
        ]);
        const songData = infoRes && infoRes.data ? normalizeTrack(infoRes.data, 'zing') : { provider: 'zing', id: parsed.id, title: 'Zing MP3 Track', artist: 'Zing MP3' };
        const st128 = stRes && stRes.data && stRes.data['128'];
        const st320 = stRes && stRes.data && stRes.data['320'];
        const streamUrl = (st128 && /^https?:\/\//i.test(st128) && st128) || (st320 && /^https?:\/\//i.test(st320) && st320) || '';
        if (!streamUrl) {
          return J({ error: 'Bài hát Zing MP3 yêu cầu VIP hoặc không phát trực tiếp được.', vipOnly: true }, 403, cors);
        }
        return J({ ok: true, provider: 'zing', item: { ...songData, streamUrl } }, 200, cors);
      } catch (e) {
        return J({ error: e.message, code: 'ZING_RESOLVE_ERROR' }, 502, cors);
      }
    }
  }

  // ---------------- ZING MP3 (`whoant/ZingMp3API` + native v2 fallback) ----------------
  if (provider === 'zing') {
    try {
      if (action === 'search') {
        if (!q) return J({ error: 'Hãy nhập từ khóa bài hát.' }, 400, cors);
        let rawSongs = null;
        if (zingClient && typeof zingClient.search === 'function') {
          try {
            const zData = await zingClient.search(q);
            const inner = (zData && zData.data) || zData;
            if (inner && Array.isArray(inner.songs) && inner.songs.length) rawSongs = inner.songs;
          } catch (_) {}
        }
        if (!rawSongs) {
          try {
            const data = await zingRequest('/api/v2/search/multi', { q, count: '12', page: '1' }, cfg, fetchImpl);
            if (data && data.err && data.err !== 0) {
              if (fetchImpl !== fetch) {
                return J({ error: data.msg || 'Zing MP3 từ chối truy vấn.', code: 'ZING_ERR' }, 502, cors);
              }
            } else {
              const found = (data && data.data && data.data.songs) || [];
              if (found.length || fetchImpl !== fetch) rawSongs = found;
            }
          } catch (zErr) {
            if (fetchImpl !== fetch) throw zErr;
          }
        }
        let items = Array.isArray(rawSongs) ? rawSongs.map((s) => normalizeTrack(s, 'zing')).filter(Boolean) : [];
        let fallbackSource = '';
        if (!items.length && fetchImpl === fetch) {
          items = await deezerSearch(q, 'zing', fetchImpl).catch(() => []);
          if (items.length) fallbackSource = 'deezer';
        }
        return J(
          {
            ok: true,
            provider: 'zing',
            ...(fallbackSource ? { fallbackSource, note: 'Đang phát từ nguồn dự phòng Deezer do Zing MP3 hạn chế truy vấn.' } : {}),
            items,
          },
          200,
          cors
        );
      }
      if (action === 'chart') {
        let rawItems = null;
        if (zingClient && typeof zingClient.getChartHome === 'function') {
          try {
            const cData = await zingClient.getChartHome();
            const inner = (cData && cData.data) || cData;
            if (inner && inner.RTChart && Array.isArray(inner.RTChart.items) && inner.RTChart.items.length) {
              rawItems = inner.RTChart.items;
            }
          } catch (_) {}
        }
        if (!rawItems) {
          try {
            const data = await zingRequest('/api/v2/page/get/chart-home', {}, cfg, fetchImpl);
            const found = (data && data.data && data.data.RTChart && data.data.RTChart.items) || [];
            if (found.length || fetchImpl !== fetch) rawItems = found;
          } catch (zErr) {
            if (fetchImpl !== fetch) throw zErr;
          }
        }
        let items = Array.isArray(rawItems) ? rawItems.slice(0, 15).map((s) => normalizeTrack(s, 'zing')).filter(Boolean) : [];
        if (!items.length && fetchImpl === fetch) {
          items = await deezerChart('zing', fetchImpl).catch(() => []);
        }
        return J({ ok: true, provider: 'zing', items }, 200, cors);
      }
      if (action === 'playlist') {
        if (!id) return J({ error: 'Thiếu mã playlist Zing MP3 (id).' }, 400, cors);
        if (id.startsWith('dzpl_')) {
          const dzItems = await deezerPlaylistTracks(id, 'zing', fetchImpl);
          return J({ ok: true, provider: 'zing', title: 'Playlist dự phòng (Deezer)', fallbackSource: 'deezer', items: dzItems }, 200, cors);
        }
        let plData = null;
        if (zingClient && typeof zingClient.getDetailPlaylist === 'function') {
          try { plData = await zingClient.getDetailPlaylist(id); } catch (_) {}
        }
        if (!plData) {
          const data = await zingRequest('/api/v2/page/get/playlist', { id }, cfg, fetchImpl);
          plData = data && data.data;
        }
        const rawSongs = (plData && plData.song && plData.song.items) || [];
        return J({ ok: true, provider: 'zing', title: (plData && plData.title) || 'Playlist', items: rawSongs.map((s) => normalizeTrack(s, 'zing')).filter(Boolean) }, 200, cors);
      }
      if (action === 'playlists') {
        const acct = parseAccountUrl(rawUrl || q || id);
        const plId = id || (acct && acct.provider === 'zing' && acct.id) || '';
        if (plId) {
          if (plId.startsWith('dzpl_')) {
            const dzTracks = await deezerPlaylistTracks(plId, 'zing', fetchImpl);
            return J({ ok: true, provider: 'zing', fallbackSource: 'deezer', items: [], tracks: dzTracks }, 200, cors);
          }
          let plData = null;
          if (zingClient && typeof zingClient.getDetailPlaylist === 'function') {
            plData = await zingClient.getDetailPlaylist(plId).catch(() => null);
          }
          if (!plData) {
            const data = await zingRequest('/api/v2/page/get/playlist', { id: plId }, cfg, fetchImpl);
            plData = data && data.data;
          }
          const plNorm = normalizePlaylist(plData, 'zing');
          const rawSongs = (plData && plData.song && plData.song.items) || [];
          const tracks = rawSongs.map((s) => normalizeTrack(s, 'zing')).filter(Boolean);
          return J({ ok: true, provider: 'zing', items: plNorm ? [plNorm] : [], tracks }, 200, cors);
        }
        if (!q) return J({ error: 'Hãy nhập tên tài khoản, tên playlist hoặc dán link playlist Zing MP3.' }, 400, cors);
        let rawPls = null;
        if (zingClient && typeof zingClient.search === 'function') {
          try {
            const zData = await zingClient.search(q);
            const inner = (zData && zData.data) || zData;
            if (inner && Array.isArray(inner.playlists) && inner.playlists.length) rawPls = inner.playlists;
          } catch (_) {}
        }
        if (!rawPls) {
          try {
            const data = await zingRequest('/api/v2/search/multi', { q, count: '15', page: '1' }, cfg, fetchImpl);
            const foundPls = (data && data.data && data.data.playlists) || [];
            if (foundPls.length || fetchImpl !== fetch) rawPls = foundPls;
          } catch (zErr) {
            if (fetchImpl !== fetch) throw zErr;
          }
        }
        let items = Array.isArray(rawPls) ? rawPls.map((p) => normalizePlaylist(p, 'zing')).filter(Boolean) : [];
        let fallbackSource = '';
        if (!items.length && fetchImpl === fetch) {
          items = await deezerSearchPlaylists(q, 'zing', fetchImpl).catch(() => []);
          if (items.length) fallbackSource = 'deezer';
        }
        return J(
          {
            ok: true,
            provider: 'zing',
            ...(fallbackSource ? { fallbackSource, note: 'Đang dùng danh sách playlist dự phòng từ Deezer do Zing MP3 hạn chế truy vấn.' } : {}),
            items,
          },
          200,
          cors
        );
      }
      if (action === 'info') {
        if (!id) return J({ error: 'Thiếu mã bài hát Zing MP3 (id).' }, 400, cors);
        let infoData = null;
        if (zingClient && typeof zingClient.getFullInfo === 'function') {
          try { infoData = await zingClient.getFullInfo(id); } catch (_) {}
        }
        if (!infoData) {
          const res = await zingRequest('/api/v2/song/get/info', { id }, cfg, fetchImpl);
          infoData = res && res.data;
        }
        return J({ ok: true, provider: 'zing', item: normalizeTrack(infoData, 'zing'), raw: infoData || null }, 200, cors);
      }
      if (action === 'stream') {
        if (!id) return J({ error: 'Thiếu mã bài hát Zing MP3 (id).' }, 400, cors);
        let d = null;
        if (zingClient && typeof zingClient.getStreaming === 'function') {
          try {
            const sData = await zingClient.getStreaming(id);
            d = (sData && sData.data) || sData;
          } catch (_) {}
        }
        if (!d) {
          const stRes = await zingRequest('/api/v2/song/get/streaming', { id }, cfg, fetchImpl);
          d = stRes && stRes.data;
        }
        const streamUrl = d && ((/^https?:\/\//i.test(d['128']) && d['128']) || (/^https?:\/\//i.test(d['320']) && d['320']));
        if (!streamUrl) {
          return J(
            { ok: false, vipOnly: true, error: 'Bài hát này yêu cầu tài khoản VIP trên Zing MP3. Hãy chọn bài khác hoặc chuyển sang NhacCuaTui / Spotify.' },
            403,
            cors
          );
        }
        return J({ ok: true, provider: 'zing', id, streamUrl }, 200, cors);
      }
      return J({ error: 'Thao tác Zing MP3 không hỗ trợ.' }, 400, cors);
    } catch (e) {
      return J({ error: 'Không kết nối được Zing MP3: ' + (e && e.message), code: 'ZING_NETWORK' }, 502, cors);
    }
  }

  // ---------------- NHACCUATUI (`nhaccuatui-api-full` + native XML/HTML fallback) ----------------
  if (provider === 'nct') {
    try {
      if (action === 'search') {
        if (!q) return J({ error: 'Hãy nhập từ khóa bài hát.' }, 400, cors);
        if (nctClient && typeof nctClient.searchByKeyword === 'function') {
          try {
            const res = await nctClient.searchByKeyword(q);
            const rawSongs =
              (res && res.search && res.search.song && res.search.song.song) ||
              (res && res.data && res.data.search && res.data.search.song && res.data.search.song.song) ||
              (res && res.songs) ||
              [];
            const items = Array.isArray(rawSongs) ? rawSongs.map((s) => normalizeTrack(s, 'nct')).filter(Boolean) : [];
            if (items.length) return J({ ok: true, provider: 'nct', items }, 200, cors);
          } catch (_) {}
        }
        try {
          const nuxtFound = await nctFetchNuxtSearch(q, fetchImpl);
          if (nuxtFound && nuxtFound.songs && nuxtFound.songs.length) {
            return J({ ok: true, provider: 'nct', items: nuxtFound.songs.slice(0, 15) }, 200, cors);
          }
        } catch (_) {}
        let items = [];
        try {
          const searchUrl = `https://www.nhaccuatui.com/tim-kiem/bai-hat?q=${encodeURIComponent(q)}`;
          const resp = await fetchImpl(searchUrl, { headers: { 'user-agent': USER_AGENT, accept: 'text/html' } });
          if (resp.ok) {
            items = parseNctSearchHtml(await resp.text());
          } else if (fetchImpl !== fetch) {
            return J({ error: `NhacCuaTui trả về HTTP ${resp.status}` }, 502, cors);
          }
        } catch (nctErr) {
          if (fetchImpl !== fetch) throw nctErr;
        }
        let fallbackSource = '';
        if (!items.length && fetchImpl === fetch) {
          items = await deezerSearch(q, 'nct', fetchImpl).catch(() => []);
          if (items.length) fallbackSource = 'deezer';
        }
        return J(
          {
            ok: true,
            provider: 'nct',
            ...(fallbackSource ? { fallbackSource, note: 'Đang dùng nguồn dự phòng Deezer do NhacCuaTui chưa trả kết quả trực tiếp.' } : {}),
            items,
          },
          200,
          cors
        );
      }
      if (action === 'chart') {
        if (nctClient) {
          try {
            let rawSongs = [];
            if (typeof nctClient.getChart === 'function') {
              const cRes = await nctClient.getChart({ category: sp.get('category') || 'nhac-viet' }).catch(() => null);
              rawSongs =
                (cRes && cRes.ranking && cRes.ranking.song) ||
                (cRes && cRes.data && cRes.data.ranking && cRes.data.ranking.song) ||
                (cRes && cRes.songs) ||
                [];
            }
            if ((!Array.isArray(rawSongs) || !rawSongs.length) && typeof nctClient.getHome === 'function') {
              const hRes = await nctClient.getHome().catch(() => null);
              rawSongs =
                (hRes && (hRes.song || (hRes.newRelease && hRes.newRelease.song))) ||
                (hRes && hRes.data && (hRes.data.song || (hRes.data.newRelease && hRes.data.newRelease.song))) ||
                [];
            }
            const items = Array.isArray(rawSongs) ? rawSongs.map((s) => normalizeTrack(s, 'nct')).filter(Boolean) : [];
            if (items.length) return J({ ok: true, provider: 'nct', items: items.slice(0, 15) }, 200, cors);
          } catch (_) {}
        }
        let items = [];
        try {
          const resp = await fetchImpl('https://www.nhaccuatui.com/bai-hat/nhac-viet-hot.html', {
            headers: { 'user-agent': USER_AGENT, accept: 'text/html' },
          });
          if (resp.ok) {
            items = parseNctSearchHtml(await resp.text());
          } else if (fetchImpl !== fetch) {
            return J({ error: `NhacCuaTui trả về HTTP ${resp.status}` }, 502, cors);
          }
        } catch (nctErr) {
          if (fetchImpl !== fetch) throw nctErr;
        }
        if (!items.length && fetchImpl === fetch) {
          items = await deezerChart('nct', fetchImpl).catch(() => []);
        }
        return J({ ok: true, provider: 'nct', items }, 200, cors);
      }
      if (action === 'playlist') {
        if (!id) return J({ error: 'Thiếu mã playlist NhacCuaTui (id).' }, 400, cors);
        if (id.startsWith('dzpl_')) {
          const dzItems = await deezerPlaylistTracks(id, 'nct', fetchImpl);
          return J({ ok: true, provider: 'nct', title: 'Playlist dự phòng (Deezer)', fallbackSource: 'deezer', items: dzItems }, 200, cors);
        }
        let title = 'Playlist NhacCuaTui';
        let items = [];
        if (nctClient && typeof nctClient.getPlaylistDetail === 'function') {
          try {
            const rawPl = await nctClient.getPlaylistDetail(id);
            const pl = unwrapNctPlaylist(rawPl);
            const rawSongs = (pl && (pl.songs || pl.song)) || [];
            if (Array.isArray(rawSongs) && rawSongs.length) {
              items = rawSongs.map((s) => normalizeTrack(s, 'nct')).filter(Boolean);
              if (pl && pl.title) title = pl.title;
            }
          } catch (_) {}
        }
        if (!items.length) {
          const nuxtPl = await nctFetchNuxtPlaylist(id, fetchImpl).catch(() => null);
          if (nuxtPl && Array.isArray(nuxtPl.tracks) && nuxtPl.tracks.length) {
            items = nuxtPl.tracks;
            if (nuxtPl.playlist && nuxtPl.playlist.title) title = nuxtPl.playlist.title;
          }
        }
        return J({ ok: true, provider: 'nct', title, items }, 200, cors);
      }
      if (action === 'playlists') {
        const numericNctHint = (val) =>
          `NhacCuaTui phiên bản mới không mở công khai playlist theo ID số tài khoản (${val}). Hãy mở playlist trên NhacCuaTui → Chia sẻ → dán link dạng nhaccuatui.com/playlist/... vào đây, hoặc nhập tên playlist (VD: lofi, piano, nhạc trẻ) để tìm!`;
        const unindexedNctHint = (val) =>
          `Không tìm thấy playlist công khai khớp tên "${val}" trên NhacCuaTui (playlist cá nhân mới tạo hoặc riêng tư thường chưa hiện trong tìm kiếm). Hãy mở playlist đó trên NhacCuaTui → Chia sẻ → dán link nhaccuatui.com/playlist/... vào đây để nạp trực tiếp!`;
        const userParam = String(sp.get('user') || '').trim();
        const acct = parseAccountUrl(rawUrl || userParam || q || id);
        const keyCandidate = (!acct && !userParam && !id && /^[A-Za-z0-9]{10,16}$/.test(q) && /[A-Za-z]/.test(q)) ? q : '';
        const plTargetId = (acct && acct.provider === 'nct' && acct.kind === 'playlist' && acct.id) || id || keyCandidate;
        if (plTargetId) {
          let plNorm = null;
          let tracks = [];
          if (nctClient && typeof nctClient.getPlaylistDetail === 'function') {
            try {
              const rawPl = await nctClient.getPlaylistDetail(plTargetId);
              const pl = unwrapNctPlaylist(rawPl);
              plNorm = normalizePlaylist(pl, 'nct');
              const rawSongs = (pl && (pl.songs || pl.song)) || [];
              tracks = Array.isArray(rawSongs) ? rawSongs.map((s) => normalizeTrack(s, 'nct')).filter(Boolean) : [];
            } catch (_) {}
          }
          if (!tracks.length) {
            const nuxtPl = await nctFetchNuxtPlaylist(plTargetId, fetchImpl, !!(acct && acct.isAlbum)).catch(() => null);
            if (nuxtPl) {
              plNorm = nuxtPl.playlist || plNorm;
              tracks = nuxtPl.tracks || [];
            }
          }
          if (tracks.length || plNorm) {
            return J({ ok: true, provider: 'nct', items: plNorm ? [plNorm] : [], tracks }, 200, cors);
          }
          if (!keyCandidate) {
            return J({ error: 'Không tải được chi tiết playlist NhacCuaTui.', code: 'NCT_PLAYLIST_ERROR' }, 502, cors);
          }
        }
        const username = (acct && acct.provider === 'nct' && acct.kind === 'user' && acct.id) || userParam;
        if (username) {
          if (!/^[A-Za-z0-9._-]{2,64}$/.test(username)) {
            return J({ error: 'Tên tài khoản NhacCuaTui không hợp lệ.' }, 400, cors);
          }
          const targets = [
            `https://www.nhaccuatui.com/user/${encodeURIComponent(username)}.playlist.html`,
            `https://www.nhaccuatui.com/user/${encodeURIComponent(username)}.html`,
          ];
          let items = [];
          for (const targetUrl of targets) {
            const resp = await fetchImpl(targetUrl, { headers: { 'user-agent': USER_AGENT, accept: 'text/html' } }).catch(() => null);
            if (resp && resp.ok) {
              items = parseNctUserPlaylistsHtml(await resp.text());
              if (items.length) break;
            }
          }
          let extra = {};
          if (!items.length && fetchImpl === fetch) {
            const nuxtSearch = await nctFetchNuxtSearch(username, fetchImpl, { includePlaylistTab: true }).catch(() => null);
            if (nuxtSearch && nuxtSearch.playlists && nuxtSearch.playlists.length) {
              items = nuxtSearch.playlists;
            } else if (/^\d{4,15}$/.test(username)) {
              extra = { note: numericNctHint(username) };
            } else {
              const dz = await deezerSearchPlaylists(username, 'nct', fetchImpl).catch(() => []);
              if (dz.length) {
                items = rankPlaylistsByQuery(dz, username);
                extra = { fallbackSource: 'deezer', note: 'Đang dùng danh sách playlist dự phòng từ Deezer do NhacCuaTui chưa trả kết quả trực tiếp.' };
              }
            }
          }
          return J({ ok: true, provider: 'nct', user: username, ...extra, items }, 200, cors);
        }
        if (!q) return J({ error: 'Hãy nhập tên tài khoản (username) NhacCuaTui, liên kết nhaccuatui.com/playlist/... hoặc từ khóa playlist.' }, 400, cors);
        if (nctClient && typeof nctClient.searchByKeyword === 'function') {
          try {
            const res = await nctClient.searchByKeyword(q);
            const rawPls =
              (res && res.search && res.search.playlist && res.search.playlist.playlist) ||
              (res && res.data && res.data.search && res.data.search.playlist && res.data.search.playlist.playlist) ||
              (res && res.playlists) ||
              [];
            const items = rankPlaylistsByQuery(
              Array.isArray(rawPls) ? rawPls.map((p) => normalizePlaylist(p, 'nct')).filter(Boolean) : [],
              q
            );
            if (items.length) return J({ ok: true, provider: 'nct', items }, 200, cors);
          } catch (_) {}
        }
        try {
          const nuxtSearch = await nctFetchNuxtSearch(q, fetchImpl, { includePlaylistTab: true });
          if (nuxtSearch && nuxtSearch.playlists && nuxtSearch.playlists.length) {
            return J({ ok: true, provider: 'nct', items: nuxtSearch.playlists }, 200, cors);
          }
        } catch (_) {}
        let items = [];
        try {
          const searchPlUrl = `https://www.nhaccuatui.com/tim-kiem/playlist?q=${encodeURIComponent(q)}`;
          const resp = await fetchImpl(searchPlUrl, { headers: { 'user-agent': USER_AGENT, accept: 'text/html' } });
          if (resp.ok) {
            items = rankPlaylistsByQuery(parseNctUserPlaylistsHtml(await resp.text()), q);
          } else if (fetchImpl !== fetch) {
            return J({ error: `NhacCuaTui trả về HTTP ${resp.status}` }, 502, cors);
          }
        } catch (nctPlErr) {
          if (fetchImpl !== fetch) throw nctPlErr;
        }
        if (!items.length && /^\d{4,15}$/.test(q)) {
          return J({ ok: true, provider: 'nct', items: [], note: numericNctHint(q) }, 200, cors);
        }
        let fallbackSource = '';
        if (!items.length && fetchImpl === fetch) {
          items = rankPlaylistsByQuery(await deezerSearchPlaylists(q, 'nct', fetchImpl).catch(() => []), q);
          if (items.length) fallbackSource = 'deezer';
        }
        if (!items.length) {
          return J({ ok: true, provider: 'nct', items: [], note: unindexedNctHint(q) }, 200, cors);
        }
        return J(
          {
            ok: true,
            provider: 'nct',
            ...(fallbackSource ? { fallbackSource, note: 'Đang dùng danh sách playlist dự phòng từ Deezer do NhacCuaTui chưa trả kết quả trực tiếp.' } : {}),
            items,
          },
          200,
          cors
        );
      }
      if (action === 'info') {
        if (!id) return J({ error: 'Thiếu mã bài hát NhacCuaTui (id).' }, 400, cors);
        if (!nctClient || typeof nctClient.getSong !== 'function') {
          return J({ error: 'Không tải được thông tin bài hát NhacCuaTui.', code: 'NCT_INFO_ERROR' }, 502, cors);
        }
        const [songRes, lyricRes] = await Promise.all([
          nctClient.getSong(id).catch(() => null),
          typeof nctClient.getLyric === 'function' ? nctClient.getLyric(id).catch(() => null) : Promise.resolve(null),
        ]);
        const songObj = unwrapNctSong(songRes);
        if (!songObj) {
          return J({ error: 'Không tìm thấy bài hát NhacCuaTui.', code: 'NCT_INFO_ERROR' }, 502, cors);
        }
        return J(
          {
            ok: true,
            provider: 'nct',
            item: normalizeTrack(songObj, 'nct'),
            lyric: unwrapNctLyric(lyricRes),
          },
          200,
          cors
        );
      }
      if (action === 'stream') {
        if (!id) return J({ error: 'Thiếu mã bài hát NhacCuaTui (id).' }, 400, cors);
        if (nctClient && typeof nctClient.getSong === 'function') {
          try {
            const songRes = await nctClient.getSong(id);
            const songObj = unwrapNctSong(songRes);
            const streamUrl = extractNctStreamUrl(songObj);
            if (streamUrl) {
              const norm = normalizeTrack(songObj, 'nct') || { title: 'Nhạc NhacCuaTui', artist: 'NhacCuaTui', thumb: '' };
              return J(
                {
                  ok: true,
                  provider: 'nct',
                  id,
                  streamUrl,
                  title: norm.title,
                  artist: norm.artist,
                  thumb: norm.thumb,
                },
                200,
                cors
              );
            }
          } catch (_) {}
        }
        const nuxtSong = await nctFetchNuxtSongStream(id, fetchImpl).catch(() => null);
        if (nuxtSong && nuxtSong.streamUrl) {
          return J({ ok: true, ...nuxtSong }, 200, cors);
        }
        const st = await nctFetchSongStream(id, fetchImpl);
        return J({ ok: true, ...st }, 200, cors);
      }
      return J({ error: 'Thao tác NhacCuaTui không hỗ trợ.' }, 400, cors);
    } catch (e) {
      return J({ error: 'Không kết nối được NhacCuaTui: ' + (e && e.message), code: 'NCT_NETWORK' }, 502, cors);
    }
  }

  // ---------------- SPOTIFY WEB API ----------------
  if (provider === 'spotify') {
    try {
      const userTok = request.headers.get('x-spotify-token') || '';
      const token = await getSpotifyToken(cfg, userTok, fetchImpl);
      if (action === 'search') {
        if (!q) return J({ error: 'Hãy nhập từ khóa tìm kiếm Spotify.' }, 400, cors);
        if (!token) {
          if (fetchImpl === fetch) {
            const dzItems = await deezerSearch(q, 'spotify', fetchImpl).catch(() => []);
            if (dzItems.length) {
              return J(
                {
                  ok: true,
                  provider: 'spotify',
                  fallbackSource: 'deezer',
                  note: 'Đang tìm nhanh qua kho nhạc miễn phí (chưa cấu hình Spotify Client ID/Secret). Bạn vẫn có thể dán link open.spotify.com/... để phát Embed.',
                  items: dzItems,
                },
                200,
                cors
              );
            }
          }
          return J(
            {
              ok: false,
              needsCredentials: true,
              error: 'Tìm kiếm qua Spotify Web API cần biến SPOTIFY_CLIENT_ID & SPOTIFY_CLIENT_SECRET trên Vercel (hoặc bạn có thể dán trực tiếp link Spotify ở ô trên để phát Embed ngay).',
            },
            503,
            cors
          );
        }
        const spUrl = `https://api.spotify.com/v1/search?q=${encodeURIComponent(q)}&type=track,playlist&limit=8&market=VN`;
        const resp = await fetchImpl(spUrl, { headers: { authorization: `Bearer ${token}`, accept: 'application/json' } });
        if (!resp.ok) {
          return J({ error: `Spotify Web API trả về HTTP ${resp.status}` }, 502, cors);
        }
        const j = await resp.json();
        const tracks = ((j.tracks && j.tracks.items) || []).map((t) => normalizeTrack({ ...t, type: 'track' }, 'spotify')).filter(Boolean);
        const playlists = ((j.playlists && j.playlists.items) || []).map((pl) => normalizeTrack({ ...pl, type: 'playlist' }, 'spotify')).filter(Boolean);
        return J({ ok: true, provider: 'spotify', items: [...tracks, ...playlists] }, 200, cors);
      }
      if (action === 'playlists') {
        const userParam = String(sp.get('user') || '').trim();
        const acct = parseAccountUrl(rawUrl || userParam || q || id);
        if (acct && acct.provider === 'spotify' && (acct.kind === 'playlist' || acct.kind === 'album')) {
          let title = `Playlist Spotify`;
          let thumb = '';
          try {
            const oe = await fetchImpl(
              `https://open.spotify.com/oembed?url=${encodeURIComponent(acct.canonicalUrl)}`
            );
            if (oe.ok) {
              const oj = await oe.json();
              if (oj && oj.title) title = oj.title;
              if (oj && oj.thumbnail_url) thumb = oj.thumbnail_url;
            }
          } catch (_) {}
          return J(
            {
              ok: true,
              provider: 'spotify',
              items: [
                {
                  provider: 'spotify',
                  mediaType: acct.kind,
                  id: acct.id,
                  title,
                  artist: 'Spotify',
                  thumb,
                  trackCount: 0,
                  embedUrl: `https://open.spotify.com/embed/${acct.kind}/${acct.id}?utm_source=generator&theme=0`,
                  externalUrl: acct.canonicalUrl,
                },
              ],
            },
            200,
            cors
          );
        }
        if (!token) {
          return J(
            {
              ok: false,
              needsCredentials: true,
              error: 'Cần SPOTIFY_CLIENT_ID & SPOTIFY_CLIENT_SECRET trên máy chủ hoặc Spotify Access Token để lấy playlist từ tài khoản Spotify.',
            },
            503,
            cors
          );
        }
        const cleanUserTok = String(userTok || '').replace(/^Bearer\s+/i, '').trim();
        let targetUser = (acct && acct.provider === 'spotify' && acct.kind === 'user' && acct.id) || userParam || (!rawUrl ? q : '');
        if (targetUser && targetUser.toLowerCase() !== 'me') {
          if (!/^[A-Za-z0-9._-]{2,64}$/.test(targetUser)) {
            return J({ error: 'Spotify User ID không hợp lệ.' }, 400, cors);
          }
          const resp = await fetchImpl(`https://api.spotify.com/v1/users/${encodeURIComponent(targetUser)}/playlists?limit=30`, {
            headers: { authorization: `Bearer ${token}`, accept: 'application/json' },
          });
          if (!resp.ok) return J({ error: `Spotify Web API trả về HTTP ${resp.status}` }, 502, cors);
          const j = await resp.json();
          const items = ((j && j.items) || []).map((pl) => normalizePlaylist(pl, 'spotify')).filter(Boolean);
          return J({ ok: true, provider: 'spotify', user: targetUser, items }, 200, cors);
        }
        if (cleanUserTok.length < 20) {
          return J(
            {
              ok: false,
              needsUserToken: true,
              error: 'Hãy nhập Spotify User ID / link hồ sơ (open.spotify.com/user/...) để lấy playlist công khai, hoặc dán Spotify Access Token của bạn để lấy playlist riêng tư (/v1/me/playlists).',
            },
            400,
            cors
          );
        }
        const meResp = await fetchImpl('https://api.spotify.com/v1/me/playlists?limit=30', {
          headers: { authorization: `Bearer ${cleanUserTok}`, accept: 'application/json' },
        });
        if (!meResp.ok) return J({ error: `Spotify Web API trả về HTTP ${meResp.status}` }, 502, cors);
        const mj = await meResp.json();
        const items = ((mj && mj.items) || []).map((pl) => normalizePlaylist(pl, 'spotify')).filter(Boolean);
        return J({ ok: true, provider: 'spotify', user: 'me', items }, 200, cors);
      }
      return J({ error: 'Thao tác Spotify không hỗ trợ.' }, 400, cors);
    } catch (e) {
      return J({ error: 'Không kết nối được Spotify Web API: ' + (e && e.message), code: 'SPOTIFY_NETWORK' }, 502, cors);
    }
  }

  return J({ error: 'Hãy chọn nguồn nhạc: zing, nct hoặc spotify.' }, 400, cors);
}
