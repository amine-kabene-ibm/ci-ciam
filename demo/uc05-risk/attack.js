'use strict';
// UC-05 live demo driver: plays the attacker / the customer against the tenant while serve.js is running.
//   node demo/uc05-risk/attack.js stuffing            wrong passwords against every demo customer (one source, many accounts)
//   node demo/uc05-risk/attack.js account sophie      8 wrong passwords against one customer (step-up at 3, deny at 5, Verify locks at 5)
//   node demo/uc05-risk/attack.js signal marc         IFC's fraud list flags a customer (needs serve.js running)
//   node demo/uc05-risk/attack.js signin sophie       open the hosted sign-in URL as the customer would (prints the URL; a scripted pass with --script)
//   node demo/uc05-risk/attack.js reset               lift every control the engine applied (IP blocks included)
//   node demo/uc05-risk/attack.js unlock sophie       analyst: clear the Verify lock (new password, kept in the state file) and release the engine
const { api } = require('../lib/verify');
const c = require('./common');
const IBM_EXT = 'urn:ietf:params:scim:schemas:extension:ibm:2.0:User';

async function main() {
  const [cmd, who] = process.argv.slice(2);
  const st = c.state.read();
  if (!st) { console.error('Run setup first: node demo/uc05-risk/setup.js'); process.exit(2); }
  const base = `http://localhost:${process.env.UC05_PORT || c.PORT}`;
  const user = (k) => { const u = st.users[k]; if (!u) { console.error(`unknown customer "${k}" (${Object.keys(st.users).join(', ')})`); process.exit(2); } return u; };
  if (cmd === 'stuffing') {
    const uas = ['python-requests/2.31.0', 'Go-http-client/2.0'];
    let i = 0;
    for (const k of Object.keys(st.users)) { const r = await c.badLogin(st.console, st.users[k].userName, uas[i++ % 2]); console.log(`${st.users[k].userName}  ${r.status} ${r.code}`); }
  } else if (cmd === 'account') {
    const u = user(who);
    for (let i = 1; i <= 8; i++) { const r = await c.badLogin(st.console, u.userName, 'curl/8.4.0'); console.log(`wrong password ${i}: ${r.status} ${r.code}`); await new Promise((x) => setTimeout(x, 600)); }
  } else if (cmd === 'signal') {
    const u = user(who);
    const r = await fetch(`${base}/signal`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'user', subject: u.userName, type: 'siu_referral', weight: 70, note: 'open SIU referral (demo)', source: 'IFC fraud list (demo)' }) });
    const d = (await r.json()).decision;
    console.log(r.status, d ? `${d.id} ${d.level} ${d.action}` : 'no decision');
  } else if (cmd === 'signin') {
    const u = user(who);
    console.log(`Open in a browser (user ${u.userName}; password is in ${c.state.file}):\n${c.authorizeUrl(st.login.clientId)}\n(the callback page is not served: a refused connection to localhost:${c.CALLBACK_PORT}/callback with ?code= in the URL means the sign-in succeeded)`);
  } else if (cmd === 'unlock') {
    const u = user(who);
    const np = c.newPassword();
    const r = await api('PATCH', `/v2.0/Users/${u.id}`, { headers: { usershouldnotneedtoresetpassword: 'true' }, body: { schemas: ['urn:ietf:params:scim:api:messages:2.0:PatchOp'], Operations: [{ op: 'replace', path: 'password', value: np }] }, quiet: true });
    if (r.status === 204) { const cur = c.state.read(); cur.users[who].password = np; c.state.write(cur); }
    const g = await api('GET', `/v2.0/Users/${u.id}`, { quiet: true });
    console.log(`password reset ${r.status}; locked now: ${!!(g.data && g.data[IBM_EXT] && g.data[IBM_EXT].pwdAccountLockedTime)}`);
    const rel = await fetch(`${base}/release`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ kind: 'user', subject: u.userName }) }).catch(() => null);
    if (rel) console.log('engine release:', rel.status);
  } else if (cmd === 'reset') {
    const r = await fetch(`${base}/reset`, { method: 'POST' });
    console.log('engine reset (all step-ups, denies and IP blocks lifted):', r.status);
  } else { console.error('usage: attack.js stuffing | account <customer> | signal <customer> | signin <customer> | unlock <customer> | reset'); process.exit(2); }
}
main().catch((e) => { console.error(e.message); process.exit(1); });
