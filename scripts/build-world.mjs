#!/usr/bin/env node
import { build } from 'vite';
import { cp, mkdir, rm, stat } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function main() {
  // 1. Bundle Three.js + RoomEnvironment for zero-build static SPA & world.html
  const outVendor = path.join(root, 'vendor', 'three');
  await mkdir(outVendor, { recursive: true });
  await build({
    root,
    logLevel: 'warn',
    build: {
      outDir: outVendor,
      emptyOutDir: true,
      sourcemap: false,
      minify: true,
      lib: {
        entry: path.join(root, 'scripts', 'three-entry.mjs'),
        name: 'THREE',
        formats: ['iife'],
        fileName: () => 'three.bundle.js',
      },
    },
  });

  // 2. Emit static production build into dist/ so both static preview & check_evidence.py verify cleanly
  const dist = path.join(root, 'dist');
  await rm(dist, { recursive: true, force: true });
  await mkdir(dist, { recursive: true });

  const copyItems = [
    'index.html',
    '404.html',
    'world.html',
    'manifest.webmanifest',
    'sw.js',
    'share.jpg',
    'avt.png',
    'config.js',
    'cloud-config.js',
    'mt-norm.js',
    'seed.db',
    'css',
    'js',
    'vendor',
    'img',
    'assets',
  ];
  for (const item of copyItems) {
    const src = path.join(root, item);
    if (!existsSync(src)) continue;
    await cp(src, path.join(dist, item), { recursive: true });
  }

  const bundleStat = await stat(path.join(outVendor, 'three.bundle.js'));
  console.log(`Built vendor/three/three.bundle.js (${(bundleStat.size / 1024).toFixed(1)} kB) and static dist/ bundle.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
