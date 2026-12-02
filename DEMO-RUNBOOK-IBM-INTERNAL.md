# IBM internal demo runbook: UC-13 (visual) and UC-09 (terminal)

**Audience:** the presenter, for the IBM internal team session.
**Tenant:** `https://trialverify.verify.ibm.com` (EU trial). **Repo:** `ci-ciam`.
**Context:** both demos were built for the Intact Financial Corp (IFC) RFP on IBM Verify SaaS. They map to IFC use cases UC-13 and UC-09 in `IAM Modernization Use Cases.pdf`.

Evidence tags: `[LIVE]` measured on the tenant on 2026-12-02 from this machine.

---

## 0. Status of this machine `[LIVE]`

| Check | Result |
|---|---|
| `.env` credentials | Token request returns HTTP 200 |
| Tenant probe (`node demo/00-probe.js`) | 12/12 as expected |
| UC-13 `run.js` / `verify.js` | 18/18 PASS, `VERIFICATION PASSED`. Revocation measured at 393 ms and 429 ms |
| UC-09 `run.js` / `verify.js` | 25/25 PASS, `VERIFY PASSED` |
| Run time | UC-13 about 5 s, UC-09 about 11 s |
| Node | v26.14.0 (Homebrew, arm64), npm 11.21.3 |

### Rules that matter
- **Both demos use port 4040.** UC-13's dashboard and UC-09's API stub clash. Run one at a time. Stop one with Ctrl-C before starting the other.
- Prefix every command with `export PATH=/opt/homebrew/bin:$PATH` if `node` is not found in a new terminal.
- Never show `.env` or `demo/out/*.state.json` on screen: they hold secrets.
- Do not screen-share the terminal that runs `node ./bin/www`: the base app prints tokens.
- Do not run the OTP/e-mail demos in loops (trial e-mail quota). These two demos do not send e-mail.

---

## 1. Before the session (10 minutes, once)

```bash
cd /Users/amine/Documents/GitHub/ci-ciam
export PATH=/opt/homebrew/bin:$PATH

node demo/00-probe.js                  # expect 12/12 as expected
node demo/uc13-lifecycle/setup.js      # idempotent
node demo/uc09-api/setup.js            # idempotent
```

Dry run both (UC-13 first, then UC-09 with its stub, see sections 3 and 4). Then leave the tenant as it is: both `run.js` scripts reset their own state, so they can be re-run in front of the audience.

**Windows to prepare**

| # | Window | Content |
|---|---|---|
| 1 | Browser tab A | `http://localhost:4040` (UC-13 dashboard, after `serve.js`) |
| 2 | Browser tab B | Verify admin console `https://trialverify.verify.ibm.com`, signed in as tenant admin |
| 3 | Terminal 1 | Repo root, large font (18 pt or more), dark theme |
| 4 | Terminal 2 | Repo root (UC-09 only: the API stub) |

**Reset between rehearsal and live session:** nothing is required. To start the dashboard empty, `curl -s -X POST http://localhost:4040/api/clear`.

---

## 2. Suggested order and timing (about 15 minutes)

| Time | Step |
|---|---|
| 0:00 | UC-13 context in one sentence (section 3, talk track) |
| 1:00 | Start the dashboard, show it empty |
| 2:00 | Run UC-13, narrate the output, show the dashboard fill |
| 6:00 | Admin console: Elena's status and events |
| 8:00 | Stop UC-13 dashboard. Start UC-09 stub |
| 9:00 | Run UC-09, walk through scenarios A to J |
| 14:00 | Honest limits and questions |

---

## 3. Demo 1, visual: UC-13 Broker lifecycle and immediate revocation

**IFC ask:** a broker is hired, transfers or leaves in the source system. The CIAM must follow by SCIM 2.0 and, on termination, cut access at once: tokens, sessions and new logins, not just the directory entry. Provisioning errors go to an operations queue.

**What it proves `[LIVE]`:** SCIM 2.0 create and enterprise attributes, in-flight role change, **deactivation revokes an already-issued token in about 0.4 s**, the downstream API then returns 401, a new login is refused (`CSIAQ0281E`), reactivation restores access, and SCIM errors are logged with correlation IDs.

### Steps

1. **Terminal 1:** start the dashboard (leave it running).
   ```bash
   node demo/uc13-lifecycle/serve.js
   ```
2. **Browser tab A:** open `http://localhost:4040`. It shows the IFC Operations Queue with one seed event. Optional: `curl -s -X POST http://localhost:4040/api/clear` for an empty queue.
3. **Terminal 2:** run the scenarios (about 5 s).
   ```bash
   node demo/uc13-lifecycle/run.js
   ```
4. **Walk the output** (scroll back, do not rush; it prints in 5 s):

   | Scenario | Say | Look at |
   |---|---|---|
   | A | "HR creates broker Elena by SCIM. She signs in and gets a token." | `PASS ... introspecting ... active:true` |
   | B | "She transfers: department and title change in place." | HTTP 204, `Specialty Risks` |
   | C | "She leaves. One SCIM call deactivates her." | `introspects active:false`, **`= 393 ms`**, downstream **401**, new sign-in `CSIAQ0281E`, session delete 204 |
   | D | "Rehire: one call and she is back, no password reset." | `PATCH active=true` then sign-in 200 |
   | E | "Bad HR data does not vanish: it lands in an ops queue." | 404 `CSIAI0070E`, 409 `CSIAI0047E` |
   | F | "Verify can push notifications to a webhook." | Webhook configured |

5. **Browser tab A:** refresh. Show the queue: `PROVISION_USER`, `TRANSFER_ROLE`, **`OFFBOARD_IMMEDIATE_REVOKE` with its latency in ms**, `REHIRE_REACTIVATE`, and two `FAILED_NEEDS_REVIEW` rows with correlation IDs. Metrics at the top: Deactivations 1, Ops Queue Errors 2.
6. **Browser tab B (admin console):** Directory, Users, search `ifc-demo-uc13-broker-elena`. Show enterprise attributes (department, title, employee number) and Active status. Then Reports / Events: the user changes and the refused login. Menu names vary by release, so check them once in rehearsal.
7. **Verify the evidence (optional, 3 s):**
   ```bash
   node demo/uc13-lifecycle/verify.js
   ```
   Ends with `VERIFICATION PASSED` and a secret scan: clean.
8. **Stop the dashboard** (Ctrl-C in Terminal 1) before UC-09.

**Talk track:** "When IFC's broker system terminates a broker, it sends a standard SCIM call. Verify revokes the token the broker already holds in well under a second, the API behind it starts returning 401, and new logins are refused. Mistakes in the feed do not disappear: they go to an operations queue with a correlation ID."

**Honest limits to say out loud**
- The ops queue and dashboard are a **stub standing in for IFC's operations tooling**. Verify supplies the SCIM API, revocation and error codes.
- **Verify-to-local webhook delivery is not live in this demo:** it needs a public URL (tunnel). The run proves the webhook is configured and the receiver parses payloads (simulated).
- The latency is measured from this laptop (SCIM PATCH start to introspection refusal), so it includes network time.
- The dashboard rows are written by `run.js`, not pushed by Verify.

**If it breaks**

| Symptom | Fix |
|---|---|
| `EADDRINUSE` on 4040 | `pkill -f "uc09-api/serve.js"`, or stop the other server |
| `State missing or incomplete` | `node demo/uc13-lifecycle/setup.js` |
| `ENOTFOUND` for the tenant | Known laptop DNS flicker; the scripts retry. Wait 30 s and re-run |
| Sign-in fails `CSIAQ0267E` | Re-run `setup.js` (it recreates the users) |
| Dashboard empty after the run | `serve.js` was not running when `run.js` started. Start it, run again |

---

## 4. Demo 2, terminal: UC-09 API security

**IFC ask:** a partner's machine client authenticates with client credentials plus mTLS or private-key JWT, receives a scoped token, and the API enforces scope. A partner can also act for a policyholder without shared static keys.

**What it proves `[LIVE]`:** `private_key_jwt` client authentication (no shared secret), wrong key refused, scope fixed by registration, unlisted client refused by the API, DPoP sender-constrained tokens, zero-downtime key rotation, and RFC 8693 on-behalf-of exchange limited to one policyholder's own policy.

### Steps

1. **Terminal 1:** start the protected API stub (leave it running).
   ```bash
   node demo/uc09-api/serve.js
   ```
   It prints `IFC policy API stub on http://127.0.0.1:4040`. Opening it in a browser shows a 404: expected, it is an API.
2. **Terminal 2:** run all scenarios (about 11 s).
   ```bash
   node demo/uc09-api/run.js
   ```
3. **Walk the output:**

   | Scenario | Say | Look at |
   |---|---|---|
   | A | "The partner signs a token request with its private key. No shared secret travels." | token 200, API 200, scope `ifc.policy.read` |
   | B | "A token request signed with a different key is refused." | 401 `invalid_client` |
   | C | "Scope comes from registration, not from what the client asks for." | `ifc.policy.write` not granted, API 403 |
   | D | "No token, junk token, wrong scheme: refused. A real Verify client that is not an IFC partner is also refused by the API." | 401, 401, 401, then 403 |
   | E | "DPoP: a stolen token is useless without the key." | with proof 200; no proof 401; other key 401 |
   | F | "Key rotation with no downtime: both keys work in the overlap, then the old key is retired." | old and new 200, then old 401, new 200 |
   | G | "The partner acts for a policyholder. It gets a delegated token that only reaches that policyholder's own policy." | own policy 200, another policyholder's policy **403** |
   | H | "The exchange needs the actor." | 400 `CSIAQ5242E` |
   | J | "We checked mTLS." | no `CertificateRequest` (see limits) |

4. **Admin console (short look):** Applications. Show `ifc-demo-uc09-m2m-pkjwt` and `ifc-demo-uc09-m2m-dpop`, and the STS client `ifc-demo-uc09-partner`. Point at the authentication method (`private_key_jwt`).
5. **Verify the evidence (optional):**
   ```bash
   node demo/uc09-api/verify.js
   ```
   Ends with `VERIFY PASSED`, lists the limits and a clean secret scan.
6. Stop the stub (Ctrl-C in Terminal 1).

**Talk track:** "Machine clients authenticate with keys, not shared secrets. Scope comes from registration, not from the request. Rotation has no downtime. A partner can act for a policyholder, and the delegated token only reaches that policyholder's own policy."

**Honest limits to say out loud** (they come from the run output)
- **mTLS is not possible on this tenant:** the TLS handshake sends no client-certificate request `[LIVE]`. The IFC requirement accepts mTLS **or** private-key JWT, so we demonstrate private-key JWT and DPoP. Ask IBM whether a client-certificate option can be enabled.
- The exchanged token is opaque and has **no `act` claim**, so we do not claim the partner is recorded as actor. The control is scope plus the policyholder check at the API.
- The actor allow-list (`actorCriteria`) is stored but **not enforced** by Verify.
- The API is a local stub standing in for IFC's gateway. Verify is the token issuer and introspection source.

**If it breaks**

| Symptom | Fix |
|---|---|
| Many `fetch failed` / connection refused | `serve.js` is not running in the other terminal |
| `EADDRINUSE` on 4040 | UC-13 dashboard still running: stop it |
| Scenario F fails | Re-run `node demo/uc09-api/setup.js`, then `run.js` (F resets the JWKS at its end) |
| `State missing` | `node demo/uc09-api/setup.js` |

---

## 5. After the session

```bash
node demo/uc13-lifecycle/teardown.js
node demo/uc09-api/teardown.js
```

These remove every `ifc-demo-uc13-*` and `ifc-demo-uc09-*` object. `node demo/teardown-all.js` removes everything from all use cases (the tenant also holds 14 `ifc-demo-` users from earlier sessions).

## 6. Likely questions

| Question | Straight answer |
|---|---|
| Is this the real IFC environment? | No. A trial tenant plus stubs for IFC-side systems (ops queue, API gateway). Every Verify call is real. |
| How fast is revocation? | 0.4 s from this laptop for an issued token, `[LIVE]`. New logins are refused straight away. |
| Is mTLS supported? | Not demonstrable on this trial tenant: no client-certificate request in the handshake. `private_key_jwt` and DPoP are proven. |
| Does the delegated token say who the partner is? | No `act` claim today. The scope and the policyholder check at the API are the controls. |
| Does the webhook reach the dashboard? | Not without a public tunnel. Configured and parsed in the demo, delivery is a human step. |

## 7. Change made while preparing this runbook

[`demo/uc13-lifecycle/run.js`](demo/uc13-lifecycle/run.js) now also sends each event it records to the dashboard on `:4040`, if the dashboard is running. Before this, `run.js` kept the events in its own throw-away stub on port 4049, so the dashboard never showed the run. Without a dashboard running, behaviour is unchanged. Re-verified: 18/18 and `VERIFICATION PASSED`.
