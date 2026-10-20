// Khung kiểm thử Node: nạp sql.js + backend tĩnh + ext-backend và seed.db THẬT (đọc bản sao, không ghi vào seed.db).
const fs = require('fs'), path = require('path'), vm = require('vm');
const root = path.join(__dirname, '..');
async function boot(opts) {
  opts = opts || {};
  const initSqlJs = require(path.join(root, 'vendor/sqljs/sql-wasm.js'));
  const SQL = await initSqlJs({ locateFile: f => path.join(root, 'vendor/sqljs', f) });
  vm.runInThisContext(fs.readFileSync(path.join(root, 'js/static-backend.js'), 'utf8') + '\n;globalThis.MTStatic=MTStatic;', { filename: 'static-backend.js' });
  require(path.join(root, 'js/data-formulas.js')); require(path.join(root, 'js/data-formula-status.js'));
  const bytes = opts.bytes || new Uint8Array(fs.readFileSync(path.join(root, 'seed.db')));
  const b = globalThis.MTStatic.create(SQL, bytes, opts.env || { AI_PROVIDER: 'mock' });
  const MTExt = require(path.join(root, 'js/ext-backend.js'));
  MTExt.install(b);
  return { SQL, b, MTExt, call: async (m, u, body) => { const r = await b.request(m, u, body); return r; } };
}
module.exports = { boot, root };
