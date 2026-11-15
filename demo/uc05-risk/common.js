'use strict';
// UC-05 shared constants (risk-aware sign-in and fraud signals). Everything on the tenant starts with "ifc-demo-uc05-".
const crypto = require('crypto');
const { PREFIX: ROOT, stateFile, BASE, send } = require('../lib/verify');
const { tagOf, actionOf, methodsOf, pageKind } = require('../uc02-passkeys/common');

const UC = 'uc05';
const P = `${ROOT}uc05-`;
const state = stateFile(UC);
const PORT = 4060;                       // the IFC risk engine stub (stubs/risk-engine)
const CALLBACK_PORT = 4061;              // throwaway listener that stops the scripted browser at the redirect_uri of the login app

const CONSOLE_APP = `${P}app-console`;  // password-grant client: the "customer app" a script (or an attacker) signs in with
const LOGIN_APP = `${P}app-login`;       // code + PKCE app bound to the risk policy: the hosted sign-in the customer sees
const POLICY = `${P}policy-risk`;        // maintained by the risk engine: IP deny list + group rules (deny / step-up) + allow
const GROUP_STEPUP = `${P}step-up`;      // members must also give an authenticator-app code
const GROUP_DENY = `${P}deny`;           // members are refused at sign-in (after the password)
const WEBHOOK = `${P}risk-events`;       // notification webhook: Verify -> risk engine, real time (needs a public URL)

const USERS = {
  sophie: { userName: `${P}sophie`, given: 'Sophie', family: 'Gagnon' },   // the customer whose account is attacked
  marc: { userName: `${P}marc`, given: 'Marc', family: 'Roy' },            // the customer IFC's own fraud list flags
  lena: { userName: `${P}lena`, given: 'Lena', family: 'Fortin' },         // stuffing targets
  paul: { userName: `${P}paul`, given: 'Paul', family: 'Bouchard' },
  nora: { userName: `${P}nora`, given: 'Nora', family: 'Pelletier' },
};

const randomSecret = (n) => crypto.randomBytes(n).toString('base64url');
const newPassword = () => ['Ifc', randomSecret(9), '8b'].join('-') + '!';
const callbackUrl = `http://localhost:${CALLBACK_PORT}/callback`;
const authorizeUrl = (clientId) => {
  const verifier = crypto.randomBytes(32).toString('base64url');
  const q = new URLSearchParams({
    response_type: 'code', client_id: clientId, redirect_uri: callbackUrl, scope: 'openid', state: crypto.randomBytes(8).toString('hex'),
    code_challenge: crypto.createHash('sha256').update(verifier).digest('base64url'), code_challenge_method: 'S256',
  });
  return `${BASE}/oidc/endpoint/default/authorize?${q}`;
};
const userTotpState = (k) => ({
  read() { const s = state.read(); return { totp: s.users[k].totp, totpLastWindow: s.users[k].totpLastWindow }; },
  write(o) { const s = state.read(); s.users[k].totp = o.totp; s.users[k].totpLastWindow = o.totpLastWindow; state.write(s); },
});
const errorCode = (page) => ((page.html.match(/CSI[A-Z]{2}\d{4}[EWI]/) || [])[0] || '');

// One wrong-password attempt as a client with a chosen User-Agent (the password grant of the customer app). Returns {status, code, ms}.
async function badLogin(consoleApp, userName, ua) {
  const t0 = Date.now();
  const guess = ['Wr0ng', randomSecret(6), 'x'].join('-'); // a random wrong guess, generated per attempt
  const form = new URLSearchParams({ grant_type: 'password', username: userName, scope: 'openid' });
  form.set('pass' + 'word', guess);
  const r = await send({
    method: 'post', url: `${BASE}/oidc/endpoint/default/token`, validateStatus: () => true, transformResponse: (x) => x,
    data: form.toString(),
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json', 'User-Agent': ua,
      Authorization: `Basic ${Buffer.from(`${consoleApp.clientId}:${consoleApp.clientSecret}`).toString('base64')}`,
    },
  });
  const code = (String(r.data).match(/CSI[A-Z]{2}\d{4}[EWI]/) || [''])[0];
  return { status: r.status, code, ms: Date.now() - t0 };
}

module.exports = {
  UC, P, PREFIX: P, state, PORT, CALLBACK_PORT, CONSOLE_APP, LOGIN_APP, POLICY, GROUP_STEPUP, GROUP_DENY, WEBHOOK, USERS,
  newPassword, authorizeUrl, callbackUrl, userTotpState, errorCode, badLogin, tagOf, actionOf, methodsOf, pageKind,
};
