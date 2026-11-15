'use strict';
// UC-05 verification: reads the evidence written by run.js (demo/out/uc05.json) and checks it. It does not call the tenant.
//   node demo/uc05-risk/verify.js
// Exit 0 only if every required automated check passed, the evidence holds no secret, and the limits are stated.
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', 'out', 'uc05.json');
if (!fs.existsSync(file)) { console.error(`No evidence at ${file}. Run: node demo/uc05-risk/run.js`); process.exit(2); }
const raw = fs.readFileSync(file, 'utf8');
const doc = JSON.parse(raw);

const REQUIRED = [
  ['A', 'the sign-in policy has the risk rules'],
  ['A', 'the five customers each have a validated authenticator app'],
  ['A', 'Verify sends authentication events to the risk engine in real time'],
  ['A', 'the webhook is registered on the tenant as a notification webhook'],
  ['B', 'a normal sign-in (correct password, no history) completes with the password alone'],
  ['B', 'the engine recorded an ALLOW decision'],
  ['C', 'every guess is refused by Verify'],
  ['C', 'the engine scores the pattern HIGH (many accounts failing from one IP) and blocks that IP'],
  ['C', 'the block is an ipAddress deny rule in the Verify access policy'],
  ['C', 'a sign-in from the blocked IP is refused with the correct password'],
  ['C', 'when the analyst lifts the block'],
  ['D', 'three wrong passwords on one account (curl client) score MEDIUM'],
  ['D', 'the step-up is a real membership of the step-up group'],
  ['D', 'her next sign-in (right password) now stops at the authenticator-app page'],
  ['D', 'with the authenticator-app code she (the real customer) signs in'],
  ['D', 'another customer is not affected'],
  ['D', 'continued guessing scores HIGH'],
  ['D', 'Verify itself also locks the account after the 5th wrong password'],
  ['D', 'the right password and a right code no longer sign her in'],
  ['D', 'analyst releases'],
  ['D', 'after release she signs in with the password alone again'],
  ['E', "IFC's fraud list flags a customer"],
  ['E', 'the flagged customer is refused at sign-in even with the right password'],
  ['E', 'a weaker IFC signal scores MEDIUM'],
  ['E', 'that customer must now give the authenticator-app code'],
  ['E', 'analyst clears the SIU referral'],
  ['E', 'a malformed signal is rejected'],
  ['E', 'an IFC threat-intel IP'],
  ['F', 'GET /decisions/{id} returns the level, score, action and every reason'],
  ['F', 'the source signals are the real Verify events'],
  ['F', "an IFC-signal decision shows IFC's signal"],
  ['F', 'the decision records the control applied'],
  ['F', 'the admin page lists the decisions; no credential'],
  ['G', 'Verify logged the failed sign-ins'],
  ['G', "Verify logged the engine's group changes"],
  ['G', "Verify logged the engine's changes to the access policy"],
  ['G', 'Verify logged the successful step-up'],
  ['H', 'a threat-detection configuration can be created (201)'],
  ['H', 'activating it is silently refused'],
  ['H', 'native adaptive access (Trusteer condition)'],
  ['H', 'the `external_risk` webhook condition is accepted'],
];

const problems = [];
const passed = (sc, frag) => (doc.results || []).some((r) => r.scenario === sc && r.pass === true && r.title.includes(frag));
const rows = REQUIRED.map(([sc, frag]) => ({ sc, frag, ok: passed(sc, frag) }));
for (const r of rows) if (!r.ok) problems.push(`${r.sc}: not passed: "${r.frag}"`);

const total = (doc.results || []).length;
const passCount = (doc.results || []).filter((r) => r.pass).length;
if (doc.total !== total || doc.passed !== passCount || doc.failed !== total - passCount) problems.push('summary counts do not match the results');
if (doc.failed !== 0) problems.push(`evidence reports ${doc.failed} failed check(s)`);
if (doc.feed !== 'webhook') problems.push(`the run used feed "${doc.feed}": the real-time webhook path was not demonstrated`);
if (doc.tenant !== (process.env.OIDC_CI_BASE_URI || doc.tenant).replace(/\/+$/, '')) problems.push('evidence tenant differs from .env');

const secretPatterns = {
  jwt: /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  privateKeyPem: /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  tokenField: /"(access|refresh)_?token"\s*:\s*"[^"]{10,}"/i,
  secretField: /"(client_?secret|secret|password)"\s*:\s*"[^"]{6,}"/i,
};
const leaks = Object.entries(secretPatterns).filter(([, re]) => re.test(raw)).map(([k]) => k);
if (leaks.length) problems.push(`evidence contains secret-like material: ${leaks.join(', ')}`);

const limits = (doc.steps || []).filter((s) => s.info).map((s) => s.title.toLowerCase());
for (const m of ['x-forwarded-for is ignored', 'deterministic rules, not machine learning', 'hc.getasjson', 'custom or enterprise user attributes', 'did not appear in the events api']) {
  if (!limits.some((t) => t.includes(m))) problems.push(`limit not stated in evidence: "${m}"`);
}

console.log('UC-05 Verification (risk-aware sign-in and fraud signals)\n');
for (const r of rows) console.log(`  ${r.ok ? 'PASS' : 'FAIL'}  ${r.sc}  ${r.frag}`);
console.log(`\nEvidence: ${total} checks in run.js (mode: ${doc.mode}, feed: ${doc.feed}), ${passCount} passed, ${total - passCount} failed; ${rows.filter((r) => r.ok).length}/${REQUIRED.length} required checks found PASS`);
console.log(`Secret scan of evidence: ${leaks.length ? 'LEAK ' + leaks.join(', ') : 'clean (no JWT, private key, token or secret values)'}`);

console.log('\nPROVEN BEHAVIOURS [LIVE]:');
console.log('  [LIVE] Verify pushes every authentication event (user, IP, device, result, geo) to a public URL within about 0.5 s (notification webhook, basic auth).');
console.log('  [LIVE] IFC-side scoring of those events (accounts per IP, failures per account, automation User-Agent) and IFC\'s own fraud signals gives a level, reasons and the source signals.');
console.log('  [LIVE] Enforcement through Verify: group rule -> authenticator-app step-up, group rule -> deny, ipAddress deny rule in the policy; effective at the next sign-in.');
console.log('  [LIVE] Verify locks an account at the 5th wrong password; a SCIM password replace with a NEW password unlocks it.');
console.log('  [LIVE] The audit (events API) shows the failed sign-ins, the engine\'s group and policy changes and the step-up success, 15 to 60 s later.');
console.log('\nBLOCKED ON THIS TRIAL / NOT PROVEN:');
console.log('  [LIVE]  Verify native adaptive access (Trusteer) needs licence civ.subscription; threat detection cannot be activated (PUT 204, status stays inactive).');
console.log('  [LIVE]  The policy condition "webhooks" (purpose external_risk) is accepted but Verify never called the URL; its request/response contract is not documented.');
console.log('  [LIVE]  A custom/enterprise attribute (fraud flag) in a policy rule is accepted but not enforced; use a group.');
console.log('  [LIVE]  The source IP cannot be varied from this laptop (X-Forwarded-For ignored): the IP rule is proven with the one real IP; per-IP distribution needs real machines [HUMAN].');
console.log('  [INFER] The scoring is a few explicit rules, not a learned model. Verify offers no API to push IFC signals into its own risk score.');
console.log('  [HUMAN] A real browser pass of the hosted sign-in under step-up/deny, the admin page on a projector, a second network (phone hotspot) to show two IPs.');

if (problems.length) { console.error('\nVERIFICATION PROBLEMS:'); for (const p of problems) console.error(`  - ${p}`); process.exit(1); }
console.log('\nVERIFICATION PASSED');
process.exit(0);
