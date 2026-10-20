const { boot } = require('./harness');
(async () => {
  const t = await boot();
  console.log('migration', JSON.stringify(t.b.migration));
  const r = await t.call('GET', '/api/formulas?q=delta');
  console.log('formulas status', r.status, r.json.formulas && r.json.formulas.length, r.json.total);
  const m = await t.call('GET', '/api/mastery'); console.log('mastery', m.status, m.json.enough, m.json.note);
  const p = await t.call('GET', '/api/me'); console.log('me', p.status, JSON.stringify(p.json).slice(0,100));
})().catch(e => { console.error('FAIL', e); process.exit(1); });
