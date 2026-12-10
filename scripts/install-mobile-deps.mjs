import fs from 'node:fs';
import path from 'node:path';
import { execFileSync, execSync } from 'node:child_process';

const ROOT = process.cwd();
const MOBILE_DIR = path.join(ROOT, 'mobile');
const DEPS_ROOT = process.env.MT_MOBILE_DEPS_DIR || 'D:\\mathtutor-mobile-deps';
const DEPS_NM = path.join(DEPS_ROOT, 'node_modules');
const MOBILE_NM = path.join(MOBILE_DIR, 'node_modules');

fs.mkdirSync(DEPS_NM, { recursive: true });
fs.mkdirSync(path.join(DEPS_ROOT, 'tmp'), { recursive: true });
fs.mkdirSync(path.join(DEPS_ROOT, '.expo'), { recursive: true });
fs.mkdirSync('D:\\npm-cache', { recursive: true });

if (fs.existsSync(MOBILE_NM)) {
  const st = fs.lstatSync(MOBILE_NM);
  if (st.isSymbolicLink()) {
    fs.unlinkSync(MOBILE_NM);
  } else {
    throw new Error(`Thư mục thật ${MOBILE_NM} đang tồn tại trên ổ C:. Hãy xóa thủ công rồi chạy lại để liên kết sang ổ D:.`);
  }
}

fs.copyFileSync(path.join(MOBILE_DIR, 'package.json'), path.join(DEPS_ROOT, 'package.json'));
if (fs.existsSync(path.join(MOBILE_DIR, 'package-lock.json'))) {
  fs.copyFileSync(path.join(MOBILE_DIR, 'package-lock.json'), path.join(DEPS_ROOT, 'package-lock.json'));
}

const env = {
  ...process.env,
  npm_config_cache: 'D:\\npm-cache',
  TEMP: path.join(DEPS_ROOT, 'tmp'),
  TMP: path.join(DEPS_ROOT, 'tmp'),
  EXPO_HOME: path.join(DEPS_ROOT, '.expo'),
};

const npmBin = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const extraArgs = process.argv.slice(2);
const cmdArgs = extraArgs.length ? ['install', '--no-audit', '--no-fund', ...extraArgs] : ['install', '--no-audit', '--no-fund'];

execFileSync(npmBin, cmdArgs, { cwd: DEPS_ROOT, env, stdio: 'inherit', shell: process.platform === 'win32' });

fs.copyFileSync(path.join(DEPS_ROOT, 'package.json'), path.join(MOBILE_DIR, 'package.json'));
if (fs.existsSync(path.join(DEPS_ROOT, 'package-lock.json'))) {
  fs.copyFileSync(path.join(DEPS_ROOT, 'package-lock.json'), path.join(MOBILE_DIR, 'package-lock.json'));
}

if (process.platform === 'win32') {
  execSync(`cmd /c mklink /J "${MOBILE_NM}" "${DEPS_NM}"`, { stdio: 'inherit' });
} else {
  fs.symlinkSync(DEPS_NM, MOBILE_NM, 'dir');
}

console.log(`Đã cài xong gói React Native + Expo tại ${DEPS_NM} và liên kết vào ${MOBILE_NM}`);
