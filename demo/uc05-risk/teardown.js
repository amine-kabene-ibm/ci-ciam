'use strict';
// UC-05 teardown: removes every tenant object named ifc-demo-uc05-* and the local state file. Evidence (demo/out/uc05.json) is kept.
//   node demo/uc05-risk/teardown.js
const { api } = require('../lib/verify');
const idem = require('../lib/idempotent');
const c = require('./common');

async function main() {
  console.log(`UC-05 Teardown (removing objects named ${c.PREFIX}*)\n`);
  const wh = await idem.deleteWebhooksByPrefix(c.PREFIX);
  console.log(`Deleted ${wh.length} webhook(s):`, wh.map((w) => w.name).join(', ') || 'none');
  const apps = await idem.deleteApplicationsByPrefix(c.PREFIX);
  console.log(`Deleted ${apps.length} application(s):`, apps.map((a) => a.name).join(', ') || 'none');
  const pols = await idem.deletePoliciesByPrefix(c.PREFIX);
  console.log(`Deleted ${pols.length} policy(ies):`, pols.map((a) => a.name).join(', ') || 'none');
  const users = await idem.deleteUsersByPrefix(c.PREFIX);
  console.log(`Deleted ${users.length} user(s):`, users.map((u) => u.userName).join(', ') || 'none');
  const groups = await idem.deleteGroupsByPrefix(c.PREFIX);
  console.log(`Deleted ${groups.length} group(s):`, groups.map((g) => g.displayName).join(', ') || 'none');
  // threat-detection configurations created by the run.js probe (normally already removed there)
  const it = await api('GET', '/v1.0/itdr/configurations', { quiet: true });
  const cfgs = ((it.data && (it.data.configurations || it.data)) || []);
  let n = 0;
  for (const x of Array.isArray(cfgs) ? cfgs : []) {
    if ((x.config_name || '').startsWith(c.PREFIX)) { await api('DELETE', `/v1.0/itdr/configurations/${x.config_id}`, { quiet: true }); n++; }
  }
  console.log(`Deleted ${n} threat-detection configuration(s)`);
  const pols2 = await idem.deletePoliciesByPrefix(c.PREFIX);
  if (pols2.length) console.log(`Deleted ${pols2.length} policy(ies) left by the probes:`, pols2.map((a) => a.name).join(', '));
  c.state.remove();
  console.log('Removed local state file.\nUC-05 Teardown complete.');
}

if (require.main === module) {
  main().catch((e) => { console.error('TEARDOWN FAILED:', e.message); process.exit(1); });
}

module.exports = { main };
