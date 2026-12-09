// Cổng nhạc học tập đa nguồn (Zing MP3 v2 · NhacCuaTui v2 · Spotify Web API) cho MathTutor.
// Chạy trong Vercel Serverless Function (api/music.js) bằng Node >= 20 (crypto & fetch tích hợp sẵn).
import crypto from 'node:crypto';

const DEFAULT_CONFIG = {
  ZING_API_KEY: '88265e209428a1090364d9d0f6a09446',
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

/**
 * Parses Zing MP3, NhacCuaTui, or Spotify web/URI links into `{ provider, mediaType, id, canonicalUrl }`.
 */
export function parseMusicUrl(rawUrl) {
  const s = String(rawUrl || '').trim();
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

  // NhacCuaTui URL: https://www.nhaccuatui.com/bai-hat/...<key>.html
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

  return null;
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

  const signFields = { ctime, version, ...extraParams };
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
    const id = String(raw.key || raw.id || '').trim();
    if (!id) return null;
    return {
      provider: 'nct',
      id,
      mediaType: 'song',
      title: String(raw.title || raw.name || 'Không rõ tên bài').trim(),
      artist: String(raw.artist || raw.artists || 'NhacCuaTui').trim(),
      thumb: String(raw.thumb || raw.avatar || '').trim(),
      durationSec: Number(raw.durationSec || raw.duration) || 0,
      streamUrl: raw.streamUrl ? String(raw.streamUrl).trim() : '',
      externalUrl: String(raw.url || `https://www.nhaccuatui.com/bai-hat/x.${id}.html`),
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

// ---------------------------------------------------------------------------
// Main Gateway Router (`GET /api/music?provider=zing|nct|spotify&action=...`)
// ---------------------------------------------------------------------------
export async function handleMusicRequest(request, env = {}, fetchImpl = fetch) {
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
  const originOk = !origin || new URL(origin).host === url.host || allowed.includes(origin);
  const cors =
    origin && originOk && new URL(origin).host !== url.host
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
        },
      },
      200,
      cors
    );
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
      try {
        const st = await nctFetchSongStream(parsed.id, fetchImpl);
        return J({ ok: true, provider: 'nct', item: st }, 200, cors);
      } catch (e) {
        return J({ error: e.message, code: 'NCT_RESOLVE_ERROR' }, 502, cors);
      }
    }
    if (provider === 'zing') {
      try {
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

  // ---------------- ZING MP3 ----------------
  if (provider === 'zing') {
    try {
      if (action === 'search') {
        if (!q) return J({ error: 'Hãy nhập từ khóa bài hát.' }, 400, cors);
        const data = await zingRequest('/api/v2/search/multi', { q, count: '12', page: '1' }, cfg, fetchImpl);
        if (data && data.err && data.err !== 0) {
          return J({ error: data.msg || 'Zing MP3 từ chối truy vấn.', code: 'ZING_ERR' }, 502, cors);
        }
        const rawSongs = (data && data.data && data.data.songs) || [];
        return J({ ok: true, provider: 'zing', items: rawSongs.map((s) => normalizeTrack(s, 'zing')).filter(Boolean) }, 200, cors);
      }
      if (action === 'chart') {
        const data = await zingRequest('/api/v2/page/get/chart-home', {}, cfg, fetchImpl);
        const items = (data && data.data && data.data.RTChart && data.data.RTChart.items) || [];
        return J({ ok: true, provider: 'zing', items: items.slice(0, 15).map((s) => normalizeTrack(s, 'zing')).filter(Boolean) }, 200, cors);
      }
      if (action === 'stream') {
        if (!id) return J({ error: 'Thiếu mã bài hát Zing MP3 (id).' }, 400, cors);
        const stRes = await zingRequest('/api/v2/song/get/streaming', { id }, cfg, fetchImpl);
        const d = stRes && stRes.data;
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

  // ---------------- NHACCUATUI ----------------
  if (provider === 'nct') {
    try {
      if (action === 'search') {
        if (!q) return J({ error: 'Hãy nhập từ khóa bài hát.' }, 400, cors);
        const searchUrl = `https://www.nhaccuatui.com/tim-kiem/bai-hat?q=${encodeURIComponent(q)}`;
        const resp = await fetchImpl(searchUrl, { headers: { 'user-agent': USER_AGENT, accept: 'text/html' } });
        if (!resp.ok) return J({ error: `NhacCuaTui trả về HTTP ${resp.status}` }, 502, cors);
        const items = parseNctSearchHtml(await resp.text());
        return J({ ok: true, provider: 'nct', items }, 200, cors);
      }
      if (action === 'chart') {
        const resp = await fetchImpl('https://www.nhaccuatui.com/bai-hat/nhac-viet-hot.html', {
          headers: { 'user-agent': USER_AGENT, accept: 'text/html' },
        });
        if (!resp.ok) return J({ error: `NhacCuaTui trả về HTTP ${resp.status}` }, 502, cors);
        const items = parseNctSearchHtml(await resp.text());
        return J({ ok: true, provider: 'nct', items }, 200, cors);
      }
      if (action === 'stream') {
        if (!id) return J({ error: 'Thiếu mã bài hát NhacCuaTui (id).' }, 400, cors);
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
      return J({ error: 'Thao tác Spotify không hỗ trợ.' }, 400, cors);
    } catch (e) {
      return J({ error: 'Không kết nối được Spotify Web API: ' + (e && e.message), code: 'SPOTIFY_NETWORK' }, 502, cors);
    }
  }

  return J({ error: 'Hãy chọn nguồn nhạc: zing, nct hoặc spotify.' }, 400, cors);
}
