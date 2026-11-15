'use strict';
// UC-05 setup (risk-aware sign-in and fraud signals). Idempotent.
//   node demo/uc05-risk/setup.js
// Creates on the tenant (everything named ifc-demo-uc05-*):
//   - users         sophie, marc, lena, paul, nora (each with an authenticator-app TOTP, validated: needed for the step-up)
//   - groups        -step-up (members must give an authenticator-app code), -deny (members are refused)
//   - policy        -policy-risk  rules: blocked IPs -> deny; group deny -> deny; group step-up -> MFA always (totp); everything else -> allow
//   - applications  -app-login (code + PKCE, bound to the policy), -app-console (password grant: the customer app an attacker hammers)
// The notification webhook (Verify -> risk engine) needs a public URL that changes on every start, so run.js / serve.js create it, not setup.
// Secrets and customer passwords stay local in demo/out/uc05.state.json (gitignored, mode 0600).
const { api } = require('../lib/verify');
const idem = require('../lib/idempotent');
const { policyRules } = require('../../stubs/risk-engine/enforcer');
const c = require('./common');

const IBM_EXT = 'urn:ietf:params:scim:schemas:extension:ibm:2.0:User';

async function main() {
  const prev = c.state.read() || {};
  const out = { users: {} };
  console.log('UC-05 Setup (risk-aware sign-in and fraud signals)\n');

  for (const [k, u] of Object.entries(c.USERS)) {
    const p = (prev.users || {})[k];
    let existing = await idem.findUser(u.userName);
    if (existing && !(p && p.id === existing.id && p.password)) { await idem.deleteUser(existing.id); existing = null; console.log(`User         ${u.userName}  password unknown (no state): recreating`); }
    const password = existing ? p.password : c.newPassword();
    const { user, created } = await idem.ensureUser({ userName: u.userName, email: `uc05.${k}@ifc-demo.invalid`, given: u.given, family: u.family, password });
    const prevTotp = existing && p.totp && p.id === user.id ? p.totp : null;
    const t = await idem.ensureTotp(user.id, `IFC UC-05 ${k}`, prevTotp);
    out.users[k] = { id: user.id, userName: u.userName, password, totp: { id: t.id, secret: t.secret }, totpLastWindow: t.created ? 0 : p.totpLastWindow || 0 };
    c.state.write({ ...prev, ...out });
    const l = await api('GET', '/v2.0/factors/totp', { query: { search: `userId="${user.id}"` } });
    const validated = ((l.data && l.data.totp) || []).some((e) => e.id === t.id && e.validated);
    if (!validated) { // a TOTP enrolment only counts at login once validated [LIVE]
      const code = await require('../lib/totp').totpPlayer(c.userTotpState(k)).next();
      const v = await api('POST', `/v2.0/factors/totp/${t.id}`, { body: { otp: code.code } });
      if (v.status !== 204) throw new Error(`TOTP validation failed: HTTP ${v.status} cid=${v.cid}`);
    }
    // a previous run may have left the account locked (5 wrong passwords). A SCIM password replace clears the lock, but NOT with the same
    // password (400 PWD_IN_HISTORY [LIVE]), so a locked account gets a new password, kept in the state file.
    const cur = await api('GET', `/v2.0/Users/${user.id}`, { quiet: true });
    if (cur.data && cur.data[IBM_EXT] && cur.data[IBM_EXT].pwdAccountLockedTime) {
      const np = c.newPassword();
      const pr = await api('PATCH', `/v2.0/Users/${user.id}`, { headers: { usershouldnotneedtoresetpassword: 'true' }, body: { schemas: ['urn:ietf:params:scim:api:messages:2.0:PatchOp'], Operations: [{ op: 'replace', path: 'password', value: np }] }, quiet: true });
      if (pr.status === 204) { out.users[k].password = np; c.state.write({ ...prev, ...out }); console.log(`User         ${u.userName}  was locked: unlocked with a new password`); }
    }
    console.log(`User         ${u.userName.padEnd(26)} ${created ? 'created' : 'exists '} id=${user.id}  TOTP ${t.created ? 'enrolled' : 'exists'}, validated ${validated ? '(already)' : '(now, HTTP 204)'}`);
  }

  const gs = await idem.ensureGroup(c.GROUP_STEPUP); const gd = await idem.ensureGroup(c.GROUP_DENY);
  out.groups = { stepUp: gs.group.id, deny: gd.group.id };
  for (const g of [gs, gd]) {
    // members left over from an earlier run would make the first sign-in look risky: start with empty groups
    const full = (await api('GET', `/v2.0/Groups/${g.group.id}`)).data;
    for (const m of full.members || []) await api('PATCH', `/v2.0/Groups/${g.group.id}`, { body: { schemas: ['urn:ietf:params:scim:api:messages:2.0:PatchOp'], Operations: [{ op: 'remove', path: `members[value eq "${m.value}"]` }] }, quiet: true });
  }
  console.log(`Groups       ${c.GROUP_STEPUP}, ${c.GROUP_DENY}  (emptied)`);

  const pol = await idem.ensurePolicy(c.POLICY, 'UC-05: risk-aware sign-in (maintained by the IFC risk engine stub)', policyRules({ stepUpGroup: c.GROUP_STEPUP, denyGroup: c.GROUP_DENY, blockedIps: [] }));
  out.policy = { id: pol.id };
  console.log(`Policy       ${c.POLICY.padEnd(26)} ${pol.created ? 'created' : pol.updated ? 'updated' : 'exists '} id=${pol.id}  (deny group / step-up group / allow; the IP deny rule appears when the engine blocks an IP)`);

  const con = await idem.ensureDcrClient(c.CONSOLE_APP, { grant_types: ['password'], response_types: ['code'], all_users_entitled: true, scope: 'openid', redirect_uris: [c.callbackUrl] }, prev.console);
  out.console = { clientId: con.clientId, clientSecret: con.clientSecret, registrationUri: con.registrationUri, registrationToken: con.registrationToken };
  console.log(`Application  ${c.CONSOLE_APP.padEnd(26)} ${con.created ? 'created' : 'exists '} clientId=${con.clientId}  (password grant: the customer app that gets attacked)`);

  const login = await idem.ensureDcrClient(c.LOGIN_APP, {
    redirect_uris: [c.callbackUrl], grant_types: ['authorization_code'], response_types: ['code'], all_users_entitled: true,
    enforce_pkce: true, consent_action: 'never_prompt', scope: 'openid', access_policy: pol.id,
  }, prev.login);
  await idem.updateApplication(c.LOGIN_APP, (a) => { a.authPolicy = { id: pol.id }; a.description = 'UC-05: risk-aware sign-in'; });
  out.login = { clientId: login.clientId, clientSecret: login.clientSecret, registrationUri: login.registrationUri, registrationToken: login.registrationToken };
  console.log(`Application  ${c.LOGIN_APP.padEnd(26)} ${login.created ? 'created' : 'exists '} clientId=${login.clientId}  policy=${c.POLICY}`);

  c.state.write(out);
  console.log(`\nState saved (secrets kept local, mode 0600): ${c.state.file}`);
  console.log('Next: node demo/uc05-risk/run.js     (automated checks; needs outbound ssh for the tunnel, else falls back to polling the events API)');
  console.log('      node demo/uc05-risk/serve.js   (risk engine admin page on http://localhost:4060)');
}

if (require.main === module) {
  main().catch((e) => { console.error('SETUP FAILED:', e.message); process.exit(1); });
}

module.exports = { main };
