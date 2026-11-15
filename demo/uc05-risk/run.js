'use strict';
// UC-05 test run (risk-aware sign-in and fraud signals), against the live tenant.
//   node demo/uc05-risk/run.js            (needs outbound ssh for the tunnel -> real-time webhook; without it the engine polls the events API)
// What Verify does and what IFC's stub does [LIVE 2026-11-14]:
//   Verify: the sign-in policy (group rules, IP deny rule), the account lock, the real-time authentication events (notification webhook), the audit.
//   IFC stub (stubs/risk-engine): scoring of those events, IFC's own fraud signals, the decision record, and the enforcement THROUGH Verify controls.
//   NOT usable on this trial: Verify's native adaptive access / Trusteer (licence), threat detection (activation refused), the `external_risk` policy hook.
// Scenarios:
//   A  objects and the real-time feed
//   B  baseline: a normal customer signs in, nothing extra is asked
//   C  credential stuffing: many accounts failing from one IP -> the IP is blocked in the policy
//   D  one account attacked: step-up first, then deny/lock; analyst release
//   E  IFC's own fraud signals (user flagged by SIU referral -> deny; weaker signal -> step-up)
//   F  admin view of a risk decision and its source signals
//   G  audit trail (Verify events API)
//   H  native Verify risk features probed on this trial (recorded as blocked, not faked)
const http = require('http');
const { api, evidence, sleep, oauthClient } = require('../lib/verify');
const idem = require('../lib/idempotent');
const { Browser } = require('../uc08-sso/browser');
const { totpPlayer } = require('../lib/totp');
const { startRisk } = require('./wire');
const c = require('./common');

const ev = evidence('uc05');
const results = [];
const check = (scenario, title, pass, extra = {}) => {
  results.push({ scenario, title, pass: !!pass });
  console.log(`  ${pass ? 'PASS' : 'FAIL'}  ${scenario}  ${title}`);
  ev.step(`${scenario}: ${title}`, { pass: !!pass, ...extra });
};
const info = (scenario, title, extra = {}) => { console.log(`  INFO  ${scenario}  ${title}`); ev.step(`${scenario}: ${title}`, { info: true, ...extra }); };
const head = (t) => console.log(`\n${t}`);
const IBM_EXT = 'urn:ietf:params:scim:schemas:extension:ibm:2.0:User';
const PATCH_OP = 'urn:ietf:params:scim:api:messages:2.0:PatchOp';
const UA = { bot: 'python-requests/2.31.0', curl: 'curl/8.4.0', go: 'Go-http-client/2.0' };

async function main() {
  const st = c.state.read();
  if (!st || !st.users || !st.login || !st.console) { console.error('State missing. Run: node demo/uc05-risk/setup.js'); process.exit(2); }
  const t0 = Date.now();
  const U = st.users;
  const listener = http.createServer((q, r) => r.end('ok')).listen(c.CALLBACK_PORT, '127.0.0.1');
  console.log('UC-05 Run: risk-aware sign-in and fraud signals');
  const risk = await startRisk({ log: (m) => console.log('  ' + m) });
  const { engine, srv } = risk;
  const players = Object.fromEntries(Object.keys(U).map((k) => [k, totpPlayer(c.userTotpState(k))]));
  const consoleApp = st.console;

  const waitFor = async (fn, ms = 60000) => { const s = Date.now(); for (;;) { const v = await fn(); if (v) return { ok: true, ms: Date.now() - s, v }; if (Date.now() - s > ms) return { ok: false, ms: Date.now() - s }; await sleep(250); } };
  const stateOf = (kind, subject) => engine.state().subjects.find((x) => x.kind === kind && x.subject === subject.toLowerCase());
  const signedIn = (pg) => /[?&]code=/.test(pg.url);
  const loginAs = async (k, { withTotp = false } = {}) => {
    const br = new Browser();
    const pg = await br.open(c.authorizeUrl(st.login.clientId), { username: U[k].userName, password: U[k].password, ...(withTotp ? { totp: async () => (await players[k].next()).code } : {}) });
    return pg;
  };
  const clean = async () => { await engine.reset(); await risk.enforcer.sync(); await sleep(1500); };
  const locked = async (k) => { const g = await api('GET', `/v2.0/Users/${U[k].id}`, { quiet: true }); return !!(g.data && g.data[IBM_EXT] && g.data[IBM_EXT].pwdAccountLockedTime); };
  // unlock = SCIM password replace, with a NEW password: the same one is refused (400 PWD_IN_HISTORY [LIVE]). Only done when locked.
  const unlock = async (k) => {
    if (!(await locked(k))) return false;
    const np = c.newPassword();
    const r = await api('PATCH', `/v2.0/Users/${U[k].id}`, { headers: { usershouldnotneedtoresetpassword: 'true' }, body: { schemas: [PATCH_OP], Operations: [{ op: 'replace', path: 'password', value: np }] }, quiet: true });
    if (r.status === 204) { U[k].password = np; const cur = c.state.read(); cur.users[k].password = np; c.state.write(cur); }
    return r.status === 204;
  };

  try {
    for (const k of Object.keys(U)) await unlock(k);
    await clean();

    // ===== A. objects and the real-time feed =====
    head('A. Objects and the real-time feed from Verify');
    const pol = (await api('GET', `/v5.0/policyvault/accesspolicy/${st.policy.id}`)).data;
    const names = (pol.rules || []).map((r) => r.name);
    check('A', 'the sign-in policy has the risk rules: deny group, step-up group (MFA always), allow', names.some((n) => /high \(deny\)/.test(n)) && names.some((n) => /medium \(step-up/.test(n)) && names.some((n) => /low \(allow\)/.test(n)), { rules: names });
    check('A', 'the five customers each have a validated authenticator app (needed for the step-up)', Object.values(U).every((u) => u.totp && u.totp.id), { users: Object.keys(U).length });
    check('A', 'Verify sends authentication events to the risk engine in real time (notification webhook through a public tunnel)', risk.mode === 'webhook', { mode: risk.mode });
    if (risk.mode === 'webhook') {
      const wh = ((await api('GET', '/config/v1.0/webhooks/', { quiet: true })).data.webhooks || []).find((w) => w.name === c.WEBHOOK);
      check('A', 'the webhook is registered on the tenant as a notification webhook for authentication events', !!wh && wh.type === 'notification', { id: wh && wh.id, type: wh && wh.type });
    } else info('A', 'no tunnel: the engine polls the events API (12 to 40 s lag); real-time feed NOT demonstrated in this run', { mode: risk.mode });

    // ===== B. baseline =====
    head('B. Baseline: a normal customer signs in');
    let pg = await loginAs('sophie');
    check('B', 'a normal sign-in (correct password, no history) completes with the password alone, no extra step', signedIn(pg) && pg.steps.join() === 'login', { steps: pg.steps, ms: pg.ms });
    const okEv = await waitFor(() => engine.decisions().find((d) => d.action === 'allow' && d.subject === U.sophie.userName.toLowerCase()), 30000);
    check('B', 'the engine recorded an ALLOW decision for it, with the source event (IP, device, geo)', okEv.ok && okEv.v.sourceSignals[0] && !!okEv.v.sourceSignals[0].ip && okEv.v.level === 'low', { ms: okEv.ms, signal: okEv.ok ? { country: okEv.v.sourceSignals[0].country, city: okEv.v.sourceSignals[0].city, ua: okEv.v.sourceSignals[0].ua } : null });
    await clean();

    // ===== C. credential stuffing =====
    head('C. Credential stuffing: one source, many accounts');
    const victims = ['lena', 'paul', 'nora', 'marc', 'sophie'];
    const tSend = Date.now(); const sends = [];
    for (let i = 0; i < victims.length; i++) sends.push(await c.badLogin(consoleApp, U[victims[i]].userName, i % 2 ? UA.go : UA.bot));
    const tLast = Date.now();
    check('C', 'every guess is refused by Verify (wrong password, same error for each account)', sends.every((s) => s.status === 400 && s.code === 'CSIAQ0264E'), { statuses: sends.map((s) => s.status), codes: [...new Set(sends.map((s) => s.code))], perAttemptMs: sends.map((s) => s.ms) });
    const myIp = await waitFor(() => engine.state().subjects.find((x) => x.kind === 'ip' && x.action === 'block_ip'), 90000);
    const ipRec = myIp.ok ? engine.decisions().find((d) => d.kind === 'ip' && d.action === 'block_ip') : null;
    check('C', 'the engine scores the pattern HIGH (many accounts failing from one IP) and blocks that IP', myIp.ok && ipRec && ipRec.level === 'high' && ipRec.reasons.some((r) => r.code === 'IP_MANY_USERS'), { score: ipRec && ipRec.score, reasons: ipRec && ipRec.reasons.map((r) => `${r.code}:${r.weight}`), enforcement: ipRec && ipRec.enforcement && { via: ipRec.enforcement.via, ms: ipRec.enforcement.ms }, lastGuessToBlockMs: tLast - tSend + myIp.ms });
    info('C', 'time from the last wrong guess to the IP being blocked', { ms: Date.now() - tLast, feed: risk.mode });
    // policy reads are eventually consistent [LIVE]: poll until the rule shows
    const ipRuleW = await waitFor(async () => ((await api('GET', `/v5.0/policyvault/accesspolicy/${st.policy.id}`, { quiet: true })).data.rules || []).find((r) => (r.conditions || []).some((x) => x.type === 'ipAddress')), 30000);
    const ipRule = ipRuleW.v;
    check('C', 'the block is an ipAddress deny rule in the Verify access policy', !!ipRule && ipRule.result.action === 'ACTION_DENY', { rule: ipRule && ipRule.name, values: ipRule && ipRule.conditions[0].values.length, readConsistentAfterMs: ipRuleW.ms });
    pg = await loginAs('paul');
    check('C', 'a sign-in from the blocked IP is refused with the correct password (CSIAQ0278E)', !signedIn(pg) && c.errorCode(pg) === 'CSIAQ0278E', { kind: pg.kind, code: c.errorCode(pg), steps: pg.steps });
    await clean();
    pg = await loginAs('paul');
    check('C', 'when the analyst lifts the block (reset), the same sign-in works again', signedIn(pg), { steps: pg.steps });
    await clean();

    // ===== D. one account attacked =====
    head('D. One account attacked: step-up, then deny');
    const s1 = [];
    for (let i = 0; i < 3; i++) s1.push(await c.badLogin(consoleApp, U.sophie.userName, UA.curl));
    const medium = await waitFor(() => stateOf('user', U.sophie.userName) && stateOf('user', U.sophie.userName).action === 'step_up', 90000);
    const dMed = engine.decisions().find((d) => d.subject === U.sophie.userName.toLowerCase() && d.action === 'step_up');
    check('D', 'three wrong passwords on one account (curl client) score MEDIUM and put the account under step-up', medium.ok && dMed && dMed.level === 'medium' && dMed.reasons.some((r) => r.code === 'USER_FAILS'), { score: dMed && dMed.score, reasons: dMed && dMed.reasons.map((r) => `${r.code}:${r.weight}`), enforcement: dMed && dMed.enforcement });
    const gm = (await api('GET', `/v2.0/Groups/${st.groups.stepUp}`)).data;
    check('D', 'the step-up is a real membership of the step-up group on the tenant', (gm.members || []).some((m) => m.value === U.sophie.id), { members: (gm.members || []).length });
    pg = await loginAs('sophie');
    check('D', 'her next sign-in (right password) now stops at the authenticator-app page: no code without the second factor', !signedIn(pg) && pg.kind === 'totp' && pg.steps.join() === 'login,totp', { kind: pg.kind, steps: pg.steps });
    pg = await loginAs('sophie', { withTotp: true });
    check('D', 'with the authenticator-app code she (the real customer) signs in', signedIn(pg) && pg.steps.join() === 'login,totp', { steps: pg.steps, ms: pg.ms });
    pg = await loginAs('paul');
    check('D', 'another customer is not affected: password only, no extra step', signedIn(pg) && pg.steps.join() === 'login', { steps: pg.steps });
    for (let i = 0; i < 5; i++) await c.badLogin(consoleApp, U.sophie.userName, UA.curl);
    const high = await waitFor(() => stateOf('user', U.sophie.userName) && stateOf('user', U.sophie.userName).action === 'deny_user', 90000);
    const dHigh = engine.decisions().find((d) => d.subject === U.sophie.userName.toLowerCase() && d.action === 'deny_user');
    check('D', 'continued guessing scores HIGH: the account is moved from step-up to deny (group membership swapped)', high.ok && dHigh && dHigh.level === 'high' && dHigh.reasons.some((r) => r.code === 'USER_FAILS_HIGH') && dHigh.previousAction === 'step_up', { score: dHigh && dHigh.score, reasons: dHigh && dHigh.reasons.map((r) => `${r.code}:${r.weight}`) });
    const isLocked = await locked('sophie');
    check('D', 'Verify itself also locks the account after the 5th wrong password (pwdAccountLockedTime)', isLocked, { locked: isLocked });
    pg = await loginAs('sophie', { withTotp: true });
    check('D', 'the right password and a right code no longer sign her in while the account is locked and denied', !signedIn(pg), { kind: pg.kind, code: c.errorCode(pg), steps: pg.steps });
    await unlock('sophie');
    const rel = await engine.release('user', U.sophie.userName.toLowerCase(), 'analyst');
    const denyMembers = ((await api('GET', `/v2.0/Groups/${st.groups.deny}`)).data.members || []).length;
    check('D', 'analyst releases: password reset (unlock) and the engine lifts the deny; no group membership remains', !!rel && rel.action === 'none' && denyMembers === 0, { decision: rel && rel.id, denyMembers });
    pg = await loginAs('sophie');
    check('D', 'after release she signs in with the password alone again', signedIn(pg) && pg.steps.join() === 'login', { steps: pg.steps });
    await clean();

    // ===== E. IFC's own fraud signals =====
    head("E. IFC's own fraud signals");
    const tS = Date.now();
    const r1 = await fetchJson(`${srv.url}/signal`, { kind: 'user', subject: U.marc.userName, type: 'siu_referral', weight: 70, note: 'open SIU referral on claim CL-2026-0042', source: 'IFC fraud list (demo)' });
    const sMs = Date.now() - tS;
    check('E', "IFC's fraud list flags a customer (signal posted to the engine): decision HIGH, no failed login needed", r1.d && r1.d.decision && r1.d.decision.level === 'high' && r1.d.decision.action === 'deny_user' && r1.d.decision.reasons.some((r) => /^IFC_SIU_REFERRAL/.test(r.code)), { decision: r1.d && r1.d.decision && r1.d.decision.id, reasons: r1.d && r1.d.decision && r1.d.decision.reasons.map((r) => `${r.code}:${r.weight}`), signalToEnforcedMs: sMs });
    pg = await loginAs('marc');
    check('E', 'the flagged customer is refused at sign-in even with the right password (CSIAQ0278E)', !signedIn(pg) && c.errorCode(pg) === 'CSIAQ0278E', { code: c.errorCode(pg), steps: pg.steps });
    const r2 = await fetchJson(`${srv.url}/signal`, { kind: 'user', subject: U.nora.userName, type: 'new_device_watch', weight: 35, note: 'device seen on another flagged policy', source: 'IFC device intelligence (demo)' });
    check('E', 'a weaker IFC signal scores MEDIUM: step-up', r2.d && r2.d.decision && r2.d.decision.level === 'medium' && r2.d.decision.action === 'step_up', { decision: r2.d && r2.d.decision && r2.d.decision.id });
    pg = await loginAs('nora');
    check('E', 'that customer must now give the authenticator-app code', !signedIn(pg) && pg.kind === 'totp', { steps: pg.steps });
    const r3 = await fetchJson(`${srv.url}/release`, { kind: 'user', subject: U.marc.userName });
    pg = await loginAs('marc');
    check('E', 'analyst clears the SIU referral: the customer signs in again', r3.d && r3.d.decision && r3.d.decision.action === 'none' && signedIn(pg), { steps: pg.steps });
    const bad = await fetchJson(`${srv.url}/signal`, { kind: 'banana', subject: 'x' });
    check('E', 'a malformed signal is rejected (400), not silently scored', bad.s === 400, { http: bad.s });
    const ipSig = await fetchJson(`${srv.url}/signal`, { kind: 'ip', subject: '203.0.113.99', type: 'threat_intel_ip', weight: 70, note: 'IFC threat-intel list', source: 'IFC (demo)' });
    const polIp = await waitFor(async () => { const g = (await api('GET', `/v5.0/policyvault/accesspolicy/${st.policy.id}`, { quiet: true })).data; return JSON.stringify(g.rules || []).includes('203.0.113.99'); }, 30000);
    check('E', "an IFC threat-intel IP (203.0.113.99, documentation range) goes into the policy's IP deny rule", ipSig.d.decision && ipSig.d.decision.action === 'block_ip' && polIp.ok, { decision: ipSig.d.decision && ipSig.d.decision.id, readConsistentAfterMs: polIp.ms });
    const lastDecisionId = (engine.decisions().find((d) => d.kind === 'user' && d.subject === U.marc.userName.toLowerCase() && d.action === 'deny_user') || {}).id;
    // keep the stuffing decision for the admin view before cleaning
    await engine.release('ip', '203.0.113.99', 'analyst');

    // ===== F. admin view =====
    head('F. Admin view: one risk decision and its source signals');
    const stuffed = engine.decisions().find((d) => d.kind === 'ip' && d.action === 'block_ip' && d.reasons.some((r) => r.code === 'IP_MANY_USERS'));
    const view = stuffed ? (await fetchJson(`${srv.url}/decisions/${stuffed.id}`, null, 'GET')).d : null;
    check('F', 'GET /decisions/{id} returns the level, score, action and every reason with its weight and evidence', !!view && view.score >= 60 && view.reasons.length >= 1 && view.reasons.every((r) => r.code && r.weight && r.evidence) && !!view.action, { id: stuffed && stuffed.id, reasons: view && view.reasons.map((r) => r.code) });
    check('F', 'the source signals are the real Verify events: user, IP, device (User-Agent), result, geo, cause', !!view && view.sourceSignals.length >= 4 && view.sourceSignals.every((x) => x.user && x.ip && x.ua && x.result === 'failure' && x.country), { events: view && view.sourceSignals.length, sample: view && { ip: view.sourceSignals[0].ip, country: view.sourceSignals[0].country, city: view.sourceSignals[0].city, asOrg: view.sourceSignals[0].asOrg, ua: view.sourceSignals[0].ua, cause: view.sourceSignals[0].cause } });
    const sig = lastDecisionId ? (await fetchJson(`${srv.url}/decisions/${lastDecisionId}`, null, 'GET')).d : null;
    check('F', "an IFC-signal decision shows IFC's signal (type, weight, source, note) as its source", !!sig && sig.sourceSignals.some((x) => x.ifcSignal === 'siu_referral' && x.weight === 70 && /IFC fraud list/.test(x.source)), { sample: sig && sig.sourceSignals[0] });
    check('F', 'the decision records the control applied and how long enforcement took', !!view && !!view.enforcement && view.enforcement.applied === true && Number.isFinite(view.timings.enforcementMs), { enforcement: view && view.enforcement, timings: view && view.timings });
    check('F', 'the admin page lists the decisions; no credential (webhook password, token, client secret) appears in what it serves', (await rawGet(`${srv.url}/`)).includes('Risk decisions') && ![await rawGet(`${srv.url}/decisions`), await rawGet(`${srv.url}/state`), await rawGet(`${srv.url}/events/recent`)].some((t) => t.includes(risk.webhookAuth.password) || /client_?secret|Bearer |eyJ/.test(t)), {});
    await clean();

    // ===== G. audit =====
    head('G. Audit trail (Verify events API, can lag 15 to 60 s)');
    let evs = []; let fails = 0; let grpEv = []; let polEv = []; let mfaOk = 0;
    for (let i = 0; i < 12; i++) {
      await sleep(i === 0 ? 15000 : 10000);
      const r = await api('GET', '/v1.0/events', { query: { range_type: 'time', from: t0 - 5000, to: Date.now(), size: 1000, sort_order: 'desc' }, quiet: true });
      evs = (((r.data || {}).response || {}).events || {}).events || [];
      const mine = evs.filter((e) => e.event_type === 'authentication' && String((e.data || {}).username || '').toLowerCase().startsWith(c.P));
      fails = mine.filter((e) => e.data.result === 'failure').length;
      mfaOk = evs.filter((e) => e.event_type === 'authentication' && (e.data || {}).subtype === 'mfa' && e.data.result === 'success').length;
      grpEv = evs.filter((e) => (e.data || {}).resource === 'group' && String(e.data.target || '').startsWith(c.P) && e.data.result === 'success');
      polEv = evs.filter((e) => (e.data || {}).resource === 'access_policy' && e.data.target === c.POLICY && e.data.action === 'modified');
      process.stdout.write(`\r  polling events... ${i + 1}  failures=${fails} group-changes=${grpEv.length} policy-changes=${polEv.length}   `);
      if (fails >= 12 && grpEv.length >= 4 && polEv.length >= 2 && mfaOk >= 1) break;
    }
    console.log('');
    check('G', 'Verify logged the failed sign-ins (the same events the engine scored)', fails >= 12, { failures: fails });
    check('G', "Verify logged the engine's group changes (step-up / deny group membership), with the group name", grpEv.length >= 4, { count: grpEv.length, groups: [...new Set(grpEv.map((e) => e.data.target))] });
    check('G', "Verify logged the engine's changes to the access policy (IP deny rule added / removed)", polEv.length >= 2, { count: polEv.length });
    check('G', 'Verify logged the successful step-up (authenticator-app code accepted)', mfaOk >= 1, { count: mfaOk });
    const denied = evs.filter((e) => /CSIAQ0278E/.test(JSON.stringify(e.data || {}))).length;
    info('G', 'a sign-in refused by the policy (CSIAQ0278E) is shown to the user but did NOT appear in the events API in this run', { count: denied });

    // ===== H. native risk features, probed =====
    head('H. Verify native risk features on THIS trial (probed, not faked)');
    const cfgNow = (await api('GET', '/v1.0/itdr/configurations/default')).data;
    info('H', 'threat detection default configuration is inactive and has 5 rules (credentials stuffing, multiple failed logins, compromised credentials, login deviations, abnormal user activities)', { status: cfgNow.status, rules: (cfgNow.rules || []).map((r) => r.id) });
    const body = { ...cfgNow, config_name: `${c.P}itdr-probe`, config_desc: 'UC-05 probe' };
    for (const k of ['config_id', 'tenant_id', 'created', 'modified', 'created_by', 'modified_by', 'policy_id']) delete body[k];
    const cr = await api('POST', '/v1.0/itdr/configurations', { body, quiet: true });
    check('H', 'a threat-detection configuration can be created (201) ...', cr.status === 201 && !!(cr.data && cr.data.config_id), { http: cr.status, cid: cr.cid });
    let act = null;
    if (cr.status === 201) {
      const put = await api('PUT', `/v1.0/itdr/configurations/${cr.data.config_id}`, { body: { ...body, config_id: cr.data.config_id, status: 'active' }, quiet: true });
      const back = await api('GET', `/v1.0/itdr/configurations/${cr.data.config_id}`, { quiet: true });
      act = { putHttp: put.status, statusAfter: back.data && back.data.status };
      await api('DELETE', `/v1.0/itdr/configurations/${cr.data.config_id}`, { quiet: true });
      if (cr.data.policy_id) await api('DELETE', `/v5.0/policyvault/accesspolicy/${cr.data.policy_id}`, { quiet: true });
    }
    check('H', '... but activating it is silently refused: the PUT answers 204 and the status stays "inactive" (licence / IBM enablement) [blocked]', act && act.putHttp === 204 && act.statusAfter === 'inactive', act || {});
    const thr = await api('GET', '/v1.0/events', { query: { range_type: 'time', from: t0 - 5000, to: Date.now(), size: 5, event_type: 'threat' }, quiet: true });
    info('H', 'threat events cannot be queried while threat detection is off (400 CSIAU1017E)', { http: thr.status, code: JSON.stringify(thr.data || '').match(/CSI[A-Z]{2}\d{4}[EWI]/) ? JSON.stringify(thr.data).match(/CSI[A-Z]{2}\d{4}[EWI]/)[0] : null });
    const tru = await api('POST', '/v5.0/policyvault/accesspolicy', { quiet: true, body: { containsFirstFactor: false, description: 'probe', name: `${c.P}probe-trusteer`, meta: { state: 'ACTIVE', schema: 'urn:access:policy:5.0:schema', enforcementType: 'fedSSO' }, rules: [{ alwaysRun: false, firstFactor: false, name: 'adaptive', conditions: [{ type: 'trusteer' }], result: { action: 'ACTION_DENY', authnMethods: ['totp'], serverSideActions: [] } }] } });
    let truSubs = null;
    if (tru.status === 201) { const g = await api('GET', `/v5.0/policyvault/accesspolicy/${tru.data.id}`, { quiet: true }); truSubs = g.data && g.data.validations && g.data.validations.subscriptionsNeeded; }
    check('H', 'native adaptive access (Trusteer condition) is stored but needs the "civ.subscription" licence the trial lacks [blocked]', tru.status === 201 && Array.isArray(truSubs) && truSubs.includes('civ.subscription'), { http: tru.status, subscriptionsNeeded: truSubs });
    if (tru.status === 201) await idem.deletePoliciesByPrefix(`${c.P}probe-trusteer`);
    let ext = { hits: null };
    if (risk.mode === 'webhook') {
      const w = await api('POST', '/config/v1.0/webhooks/', { quiet: true, body: { name: `${c.P}probe-external-risk`, type: 'realtime', purpose: ['external_risk'], urls: [`${risk.tunnel}/risk`] } });
      if (w.status === 200 || w.status === 201) {
        const pp = await idem.ensurePolicy(`${c.P}probe-external`, 'probe', [{ name: 'external risk', action: 'ACTION_DENY', conditions: [{ type: 'webhooks', id: w.data.id }] }, { name: 'allow', action: 'ACTION_ALLOW', conditions: [] }]);
        const app = await idem.ensureDcrClient(`${c.P}probe-app`, { redirect_uris: [c.callbackUrl], grant_types: ['authorization_code'], response_types: ['code'], all_users_entitled: true, enforce_pkce: true, consent_action: 'never_prompt', scope: 'openid', access_policy: pp.id });
        await idem.updateApplication(`${c.P}probe-app`, (a) => { a.authPolicy = { id: pp.id }; });
        const before = srv.hits.risk;
        const br = new Browser();
        const p2 = await br.open(c.authorizeUrl(app.clientId), { username: U.paul.userName, password: U.paul.password });
        await sleep(4000);
        ext = { hits: srv.hits.risk - before, signedIn: signedIn(p2), steps: p2.steps };
        await idem.deleteApplicationsByPrefix(`${c.P}probe-`); await idem.deletePoliciesByPrefix(`${c.P}probe-`); await idem.deleteWebhooksByPrefix(`${c.P}probe-`);
      }
    }
    check('H', 'the `external_risk` webhook condition is accepted by the policy but Verify never calls the URL at sign-in (0 calls) [not working, undocumented]', risk.mode !== 'webhook' || ext.hits === 0, ext);
    info('H', 'custom or enterprise user attributes (e.g. a "fraudFlag" attribute) are accepted in a policy rule but not enforced; groups and IP rules are', { source: 'probed in exploration 2026-11-14 [LIVE]' });
    info('H', 'the browser origin IP cannot be varied from one machine (X-Forwarded-For is ignored): the stuffing run varies accounts and User-Agents, not source IPs', { source: 'explored 2026-11-14 [LIVE]' });
    info('H', 'the scoring is IFC-side deterministic rules, not machine learning: there is no Verify risk model behind it', { source: 'design' });
    info('H', 'external attribute callouts (hc.GetAsJson) are paid-tier only', { source: '[DOCS]' });
  } finally {
    try { await clean(); } catch (e) { /* ignore */ }
    for (const k of Object.keys(U)) await unlock(k).catch(() => {});
    await risk.close();
    listener.close();
    await idem.deletePoliciesByPrefix(`${c.P}probe-`).catch(() => {});
    await idem.deleteApplicationsByPrefix(`${c.P}probe-`).catch(() => {});
    await idem.deleteWebhooksByPrefix(`${c.P}probe-`).catch(() => {});
  }

  const failed = results.filter((r) => !r.pass).length;
  const passed = results.length - failed;
  console.log(`\n${passed} checks passed, ${failed} failed  (${Math.round((Date.now() - t0) / 1000)} s)`);
  ev.save({ mode: 'automated', feed: risk.mode, total: results.length, passed, failed, results });
  console.log(`Evidence written: ${ev.file}`);
  process.exit(failed ? 1 : 0);
}

async function fetchJson(url, body, method = 'POST') {
  const r = await fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: method === 'POST' ? JSON.stringify(body || {}) : undefined });
  let d = null; try { d = await r.json(); } catch (e) { /* none */ }
  return { s: r.status, d };
}
async function rawGet(url) { return (await fetch(url)).text(); }

if (require.main === module) main().catch((e) => { console.error('RUN FAILED:', e.message || e); process.exit(2); });
module.exports = { main };
