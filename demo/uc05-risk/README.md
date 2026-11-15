# UC-05: Risk-aware sign-in and fraud signals

IFC requirement: simulate credential stuffing and show the adaptive response; show the admin view of a risk decision and its source signals; feed IFC's own fraud signals into the risk decision.

**Honest summary.** Verify's native adaptive access (Trusteer) and Threat detection are **not usable on this trial** (`[LIVE]` licence `civ.subscription`; threat detection activation is silently refused). What is built and proven is the *pattern* IFC would run if the native engine stays unavailable: Verify's real-time authentication events go to an **IFC risk engine stub** (`stubs/risk-engine`), which scores them with IFC's own signals and acts back **through Verify controls** (groups in the sign-in policy, the policy IP deny list). The scoring is a few explicit rules, not machine learning `[INFER]`.

```
Verify sign-in ──> notification webhook (real time, ~0.5 s) ──> risk engine stub (score, reasons, decision log)
      ^                                                              |  + IFC fraud signals (POST /signal)
      └── group "step-up" (MFA always, authenticator app) / group "deny" / policy ipAddress deny rule <──┘
```

## Run it

```bash
node demo/uc05-risk/setup.js     # users, groups, policy, apps (idempotent)
node demo/uc05-risk/run.js       # 41 automated checks against the tenant -> demo/out/uc05.json  (~70 s)
node demo/uc05-risk/verify.js    # pass/fail of the evidence + what is proven / blocked
node demo/uc05-risk/teardown.js  # removes every ifc-demo-uc05-* object
```

`run.js` opens an ssh tunnel (`ssh -R` to localhost.run, no account) so Verify can reach the stub, creates the notification webhook, and removes it at the end. Without outbound ssh it falls back to polling the events API (12 to 40 s lag): the checks still run but `verify.js` fails the "real-time" requirement on purpose.

## Live demo

```bash
node demo/uc05-risk/serve.js                      # admin page http://localhost:4060 (+ tunnel + webhook)
node demo/uc05-risk/attack.js stuffing            # one source, five accounts: the IP is blocked in the policy
node demo/uc05-risk/attack.js account sophie      # step-up after 3 wrong passwords, deny after 5 (Verify also locks at 5)
node demo/uc05-risk/attack.js signal marc         # IFC fraud list flags marc: denied without a single failed login
node demo/uc05-risk/attack.js signin sophie       # prints the hosted sign-in URL to open in a browser
node demo/uc05-risk/attack.js unlock sophie       # analyst: clear the Verify lock (new password) and release her in the engine
node demo/uc05-risk/attack.js reset               # lift every control the engine applied (IP blocks included)
```

Click a decision on the admin page to see its reasons and the **source signals** (IP, device, geo, result, cause; or the IFC signal with source and weight).

## What is on the tenant (`ifc-demo-uc05-*`)

users `sophie marc lena paul nora` (each with an authenticator-app TOTP), groups `step-up` and `deny`, policy `policy-risk` (IP deny rule when the engine blocks an IP, deny group, step-up group, allow), apps `app-login` (code + PKCE on that policy) and `app-console` (password grant). The webhook `risk-events` exists only while `run.js` / `serve.js` run.

## Proven `[LIVE]`

- Real-time events to a public URL (user, IP, User-Agent, result, cause, geo), basic auth honoured.
- Step-up (group rule, MFA always) and deny (group rule) take effect on the next sign-in; the IP deny rule (`ipAddress` MATCH) refuses a correct password with `CSIAQ0278E`.
- Verify locks an account at the 5th wrong password; a SCIM password replace with a **new** password unlocks it (same password: `PWD_IN_HISTORY`).
- Policy reads are eventually consistent for a few seconds after a PUT; the enforcer always PUTs the full rule set.
- Audit: failed sign-ins, the engine's group and policy changes and the step-up success appear in `/v1.0/events` 15 to 60 s later. A policy deny (`CSIAQ0278E`) did **not** appear there.

## Blocked / not proven

| Item | Status |
|---|---|
| Native adaptive access (Trusteer condition) | `[LIVE]` stored, but `subscriptionsNeeded: civ.subscription`; sign-in fails `CSIAC5136E` |
| Threat detection (ITDR) | `[LIVE]` configuration can be created (201); `status: active` is silently ignored (204, stays inactive); `event_type=threat` query returns 400 |
| Policy condition `webhooks` (`external_risk`) | `[LIVE]` accepted, never called at sign-in; request/response contract undocumented |
| Fraud flag as user attribute in a policy | `[LIVE]` accepted, not enforced (custom and enterprise attributes); groups work |
| Varying the source IP | `[LIVE]` `X-Forwarded-For` is ignored, so one laptop = one IP. The stuffing run varies accounts and User-Agents |
| `hc.GetAsJson` external callout | `[DOCS]` paid tier only |

## [HUMAN] steps

1. Open a tunnel-capable network (outbound ssh to `localhost.run`); the URL changes at every start, which is why the webhook is created at run time.
2. Run `serve.js`, and in a real browser do `attack.js signin sophie` before and after `attack.js account sophie` to show the page change (password only, then authenticator code, then refusal). Use a phone hotspot for a second source IP.
3. Ask IBM: activate Threat detection and Adaptive access (Trusteer) on the tenant, document the `external_risk` webhook contract, and say whether IFC signals can be fed into Verify's risk score.
