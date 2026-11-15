'use strict';
// UC-05 live demo: the IFC risk engine admin page on http://localhost:4060, wired to the tenant (tunnel + notification webhook).
//   node demo/uc05-risk/serve.js
// Then attack a customer (another terminal):   node demo/uc05-risk/attack.js stuffing   |   attack.js account sophie   |   attack.js signal marc
const { startRisk } = require('./wire');
const c = require('./common');

async function main() {
  const st = c.state.read();
  if (!st || !st.login) { console.error('Run setup first: node demo/uc05-risk/setup.js'); process.exit(2); }
  const port = parseInt(process.env.UC05_PORT || c.PORT, 10);
  const r = await startRisk({ port, log: (m) => console.log('  ' + m) });
  console.log(`\nIFC risk and fraud engine (UC-05): ${r.url}   events from Verify: ${r.mode}${r.tunnel ? ' via ' + r.tunnel : ''}`);
  console.log('Sign-in app (hosted login, policy ' + c.POLICY + '): node demo/uc05-risk/attack.js signin <sophie|marc|lena|paul|nora>');
  console.log('Ctrl+C to stop (removes the webhook).');
  const bye = async () => { await r.close(); process.exit(0); };
  process.on('SIGINT', bye); process.on('SIGTERM', bye);
}

if (require.main === module) {
  main().catch((e) => { console.error('Failed to start:', e.message); process.exit(1); });
}
module.exports = { main };
