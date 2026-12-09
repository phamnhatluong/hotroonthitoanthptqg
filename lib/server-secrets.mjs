// Bộ nạp khóa API tập trung phía máy chủ (Node.js / Vercel Function).
// Ưu tiên: process.env (Vercel) > .env.local > .env > lib/server-secrets.local.mjs
// Mọi tệp chứa khóa thật đều được liệt kê trong .gitignore để KHÔNG lộ lên GitHub hay trình duyệt.
import fs from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const dirCache = new Map();

export function parseEnvText(text) {
  const out = {};
  const lines = String(text || '').split(/\r?\n/);
  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const line = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
    const eq = line.indexOf('=');
    if (eq <= 0) continue;
    const key = line.slice(0, eq).trim();
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    let val = line.slice(eq + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      const q = val[0];
      val = val.slice(1, -1);
      if (q === '"') {
        val = val.replace(/\\n/g, '\n').replace(/\\r/g, '\r').replace(/\\t/g, '\t');
      }
    } else {
      const hashIdx = val.indexOf(' #');
      if (hashIdx >= 0) val = val.slice(0, hashIdx).trim();
    }
    out[key] = val;
  }
  return out;
}

async function readLocalLayer(rootDir) {
  const merged = {};
  const assignIfUnset = (obj) => {
    if (!obj || typeof obj !== 'object') return;
    for (const [k, v] of Object.entries(obj)) {
      if (v === undefined || v === null) continue;
      const s = String(v).trim();
      if (!s) continue;
      if (merged[k] === undefined || merged[k] === '') {
        merged[k] = s;
      }
    }
  };

  // Precedence inside project files: .env.local > .env > lib/server-secrets.local.mjs
  const envLocalPath = path.join(rootDir, '.env.local');
  if (existsSync(envLocalPath)) {
    try {
      assignIfUnset(parseEnvText(await fs.readFile(envLocalPath, 'utf8')));
    } catch (_) {}
  }

  const envPath = path.join(rootDir, '.env');
  if (existsSync(envPath)) {
    try {
      assignIfUnset(parseEnvText(await fs.readFile(envPath, 'utf8')));
    } catch (_) {}
  }

  const localJsPath = path.join(rootDir, 'lib', 'server-secrets.local.mjs');
  if (existsSync(localJsPath)) {
    try {
      const mod = await import(`${pathToFileURL(localJsPath).href}?t=${Date.now()}`);
      assignIfUnset(mod.default || mod.SERVER_SECRETS || mod);
    } catch (_) {}
  }

  return merged;
}

export async function loadServerEnv(baseEnv = process.env, opts = {}) {
  const rootDir = opts.rootDir || process.cwd();
  let fileEnv;
  if (!opts.noCache && dirCache.has(rootDir)) {
    fileEnv = dirCache.get(rootDir);
  } else {
    fileEnv = await readLocalLayer(rootDir);
    if (!opts.noCache) dirCache.set(rootDir, fileEnv);
  }

  const result = { ...fileEnv };
  if (baseEnv && typeof baseEnv === 'object') {
    for (const [k, v] of Object.entries(baseEnv)) {
      if (v !== undefined && v !== null && String(v) !== '') {
        result[k] = String(v);
      }
    }
  }
  return result;
}
