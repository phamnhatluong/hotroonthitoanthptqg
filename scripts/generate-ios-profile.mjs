#!/usr/bin/env node
// Tạo sẵn bộ tệp cấu hình Apple `.mobileconfig` (Web App & DNS mã hóa iOS) vào thư mục `downloads/`.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { buildIosMobileConfigXml, sanitizePublicUrl } from '../lib/mobile-download-core.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const rawUrl = process.argv[2] || process.env.MT_APP_URL || 'https://mathtutor-thptnd.vercel.app';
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

const files = [
  {
    name: 'MathTutor-iOS.mobileconfig',
    xml: buildIosMobileConfigXml({ appUrl, appName: 'MathTutor', iconBase64, includeWebClip: true, includeDns: false }),
  },
  {
    name: 'MathTutor-iOS-DNS.mobileconfig',
    xml: buildIosMobileConfigXml({ appUrl, appName: 'MathTutor', iconBase64, includeWebClip: true, includeDns: true, dnsPreset }),
  },
  {
    name: 'MathTutor-DNS-Cloudflare.mobileconfig',
    xml: buildIosMobileConfigXml({ appName: 'MathTutor', includeWebClip: false, includeDns: true, dnsPreset: 'cloudflare' }),
  },
  {
    name: 'MathTutor-DNS-Google.mobileconfig',
    xml: buildIosMobileConfigXml({ appName: 'MathTutor', includeWebClip: false, includeDns: true, dnsPreset: 'google' }),
  },
  {
    name: 'MathTutor-DNS-AdGuard.mobileconfig',
    xml: buildIosMobileConfigXml({ appName: 'MathTutor', includeWebClip: false, includeDns: true, dnsPreset: 'adguard' }),
  },
];

for (const f of files) {
  const abs = path.join(outDir, f.name);
  fs.writeFileSync(abs, f.xml, 'utf8');
  console.log(`Đã tạo: ${abs}`);
}
console.log(`Hoàn tất tạo ${files.length} hồ sơ iOS (URL mặc định: ${appUrl}, DNS mặc định: ${dnsPreset}).`);
