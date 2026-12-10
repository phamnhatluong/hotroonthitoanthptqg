#!/usr/bin/env node
// Tạo sẵn tệp cấu hình Apple `.mobileconfig` tĩnh vào thư mục `downloads/` để nhúng app web & DNS mã hóa về iOS.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildIosMobileConfigXml, sanitizePublicUrl } from '../lib/mobile-download-core.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rawUrl = process.argv[2] || process.env.MT_APP_URL || '';
const appUrl = sanitizePublicUrl(rawUrl, { allowHttpLocal: true });

if (!appUrl) {
  console.error('Cách dùng: node scripts/generate-ios-profile.mjs <https://ten-mien-cua-ban.vercel.app> [cloudflare|google|adguard]');
  process.exit(1);
}

const dnsPreset = String(process.argv[3] || process.env.IOS_DNS_PRESET || 'cloudflare').trim().toLowerCase();

let iconBase64 = '';
for (const rel of ['img/icon-180.png', 'img/icon-192.png', 'pakeplus/app-icon.png']) {
  const abs = path.join(ROOT, rel);
  if (fs.existsSync(abs)) {
    iconBase64 = fs.readFileSync(abs).toString('base64');
    break;
  }
}

const outDir = path.join(ROOT, 'downloads');
fs.mkdirSync(outDir, { recursive: true });

const webClipXml = buildIosMobileConfigXml({
  appUrl,
  appName: 'MathTutor',
  iconBase64,
  includeDns: false,
});
const dnsWebClipXml = buildIosMobileConfigXml({
  appUrl,
  appName: 'MathTutor',
  iconBase64,
  includeDns: true,
  dnsPreset,
});

const out1 = path.join(outDir, 'MathTutor-iOS.mobileconfig');
const out2 = path.join(outDir, 'MathTutor-iOS-DNS.mobileconfig');
fs.writeFileSync(out1, webClipXml, 'utf8');
fs.writeFileSync(out2, dnsWebClipXml, 'utf8');

console.log(`Đã tạo:\n- ${out1}\n- ${out2} (DNS: ${dnsPreset}, URL: ${appUrl})`);
