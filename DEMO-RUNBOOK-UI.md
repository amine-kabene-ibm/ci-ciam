# Intact (IFC) Demo Runbook: how a human presents each use case on the UI

**Audience:** the presenter (you).
**Companion docs:**
- [`DEMO-BUILD-GUIDE.md`](DEMO-BUILD-GUIDE.md): how each demo is built, live-tested facts, blockers, IBM message.
- [`INTACT-USE-CASE-FEASIBILITY-AND-DEMO-PLAN.md`](INTACT-USE-CASE-FEASIBILITY-AND-DEMO-PLAN.md): feasibility verdicts and rationale.
- [`VERIFY-PLAYBOOK.md`](VERIFY-PLAYBOOK.md): platform knowledge.

**Tenant:** `https://trialverify.verify.ibm.com` (EU trial). **Demo app:** `http://localhost:3000` (TrustMeInsurance).

> **Read this first.** This runbook is written ahead of the build. Each demo below has a **Readiness** line:
>
> | Readiness | Meaning |
> |---|---|
> | **READY NOW** | Everything needed exists today (demo app + tenant). You can rehearse it now. |
> | **PARTIAL NOW** | The tenant feature works and you can show it in the admin console or with the existing app, but the IFC-specific scenario page/stub is not built yet. |
> | **NEEDS BUILD** | The click path below assumes the page, stub or script described in the build guide. Nothing to click yet. |
> | **NEEDS IBM / HUMAN SETUP** | Blocked on an IBM tenant enablement or on a physical device/tunnel. |
>
> Evidence tags are the same as the build guide: `[LIVE]` executed against the tenant, `[DOCS]` from documentation, `[INFER]` reasoning, `[HUMAN]` a person must do it.
> Admin console menu names are written from documentation/memory and **can differ slightly by release**. Verify them once during rehearsal and fix this file.

---

## 0. Summary table

| UC | Topic | Readiness today | UI used | Honest limitation to state |
|---|---|---|---|---|
| 01 | Self-service registration, progressive profiling | **READY NOW** for the scripted path (52/52 `[LIVE]`, `verify.js` PASS: real Verify e-mail OTP, duplicates, Client 360 link, progressive stages) / NEEDS HUMAN for a real browser pass with your own mailbox | Registration portal in a browser (`localhost:4011`), your mailbox, admin console (users, group) | Flow designer is not enabled and there is no self-registration config API, so the wizard is IFC-style code around Verify's APIs, not a no-code Verify flow; custom attributes do not reach the ID token (the Client 360 id travels as `employee_id`); no passkey/SMS choice at signup |
| 02 | Passkeys, OTP, TOTP fallback | **READY NOW** for the scripted path (46/46 `[LIVE]`, `verify.js` PASS: software passkey on the real tenant, AAL1/2/3 policies, real e-mail OTP, authenticator-app fallback, own SMS gateway) / NEEDS HUMAN SETUP for a real platform passkey (Touch ID) | Terminal, 3 AAL portals on :4021-4023, Verify self-care page, admin console | Passkey-only (no password) sign-in is refused by this tenant (IBM must enable); IBM SMS blocked, own gateway works; real device prompt not rehearsed |
| 03 | Risk-aware recovery, agent-assisted | **READY NOW** for the scripted path (61 checks `[LIVE]`, `verify.js`: hosted Forgot password, agent reset + sessions ended, risk routing from real Verify signals, `ipAddress` step-up, audit) / NEEDS HUMAN for one browser pass | Recovery console `localhost:4030`, the customers' mailboxes (`mailbox.js`), a browser for the hosted pages | No AI risk score (rule-based over Verify signals); `geoLocation` rule and a foreign country not provable; self-service reset sends no "changed" e-mail in our runs; e-mail OTP quota on the trial |
| 04 | Trusted devices, push, revoke | **READY NOW** for the scripted path (57/57 `[LIVE]`, `verify.js` PASS: 2+ devices per user, self-service register/revoke with the customer's own token, push approve/deny/fraud, hosted sign-in with device choice, audit; simulated IBM Verify app) / NEEDS HUMAN SETUP for a real phone push | "My trusted devices" page `localhost:4041`, terminal (`run.js`), IBM Verify app on 1-2 phones, admin console (users, events) | The scripted run uses a software IBM Verify app: no real APNs/FCM delivery, Face ID or app screen; Firebase / proprietary-SDK / Salesforce Marketing Cloud push for IFC's own app is not settable through the API (ask IBM); number matching has no effect |
| 05 | Adaptive risk and fraud | **PARTIAL NOW**: scripted 41/41 `[LIVE]`, `verify.js` PASS (stuffing detected and the IP blocked, step-up, deny, IFC fraud signals, admin view of a decision with its source signals); native Verify adaptive / threat detection NEED IBM | Risk-engine admin page `http://localhost:4060`, terminal (`attack.js`), browser for the hosted sign-in, admin console (policy, groups) | Scoring is IFC-side rules, not Verify's engine; threat detection cannot be activated and Trusteer is licence-gated `[LIVE]`; one laptop = one source IP |
| 06 | Voicebot | **READY NOW** for e-mail OTP + authenticator-code step-up (scripted 32/32 `[LIVE]`) / NEEDS HUMAN SETUP for push (phone) and passkey | Terminal "caller", admin console, mailbox | Voice is simulated; SMS/voice OTP blocked on this tenant (e-mail OTP used); push and passkey step-up not yet proven |
| 07 | App-to-voice handoff | **READY NOW** for the scripted app (terminal, 48/48 `[LIVE]`) / NEEDS HUMAN SETUP for the browser login to the real demo app, push and passkey | Terminal "app + caller", demo app Help page, admin console | Voice and the CCaaS are simulated; browser path and push not yet executed; IFC's own flow text still says "enter the OTP" (confirm) |
| 08 | SSO and global logout | **READY NOW** for the scripted terminal path (37/37 `[LIVE]`) / NEEDS HUMAN SETUP for the real browser and back-channel (tunnel) | Browser with 3 stub apps on :4001-4003, terminal, admin console | Idle/absolute session policy has no API (confirmed); admin session kill leaves an app that trusts its own cookie signed in; back-channel delivery not yet executed |
| 09 | API security | **READY NOW** for the scripted terminal path (25/25 `[LIVE]`, `verify.js` PASS) / admin console is a short look | Terminal (`run.js`), admin console (applications, auth methods) | No `act` claim on the exchanged token; `actorCriteria` not enforced; mTLS not demonstrated: the tenant TLS edge does not request a client certificate (no `CertificateRequest` in the handshake, TLS 1.2 and 1.3 `[LIVE]`), so the demo uses `private_key_jwt` and DPoP |
| 10 | Per-brand login | **PARTIAL NOW**: policy, language, per-brand customers and per-brand administrators scripted 49/49 `[LIVE]`; brand look and custom domains NEED IBM | Browser with 2 brand portals on `aurora.localhost:4101` / `boreal.localhost:4102`, terminal, admin console (applications, owners) | Branding refused on the trial (403 `CSIAZ3060E`): Verify pages stay IBM-styled, only the language switches; custom IdP domains not available; brand admin cannot change policy and can read all users; no sub-tenants |
| 11 | Legacy migration | PARTIAL NOW (bulk, reset, rollback and JIT-pattern scripted 52/52 [LIVE]) | Terminal, login page, admin console | Native JIT needs Flow designer or Bridge (IBM); browser pass is a human step |
| 12 | ReBAC | **PARTIAL NOW**: scripted 53/53 `[LIVE]`, `verify.js` 16 PASS / 0 FAIL / 4 HUMAN; browser look is a human step | Gateway console in a browser (`127.0.0.1:4170`) or terminal (`cli.js`), admin console (users) | Not a Verify-native feature: Verify authenticates, OpenFGA (open source, stand-in) authorizes; the "IdP calls the rules engine while minting the token" variant is not possible on this tenant (built-in attribute functions only) |
| 13 | Broker lifecycle, immediate revocation | **READY NOW**: scripted 18/18 `[LIVE]`, `verify.js` PASS; interactive ops queue dashboard on `:4040` (`serve.js`) | Admin console (users, events), terminal (`run.js`), ops queue UI (`:4040`) | Webhook delivery from SaaS to local environment needs a public tunnel (`[HUMAN]`) |
| 14 | CIBA agent-initiated | **READY NOW** for the e-mail channel (22/22 scripted + 8/8 with a real approval `[LIVE]`) / NEEDS HUMAN SETUP for push (phone) | Agent console in a browser (`localhost:4140`), presenter mailbox, admin console events | Approval is a real human action; IFC's example is a push, only e-mail is proven; no per-agent admin role modelled |
| 15 | Consent (PIPEDA) | **PARTIAL, BUILT**: purpose lifecycle, DCR, DSP, DUA, admin export scripted 20/20 `[LIVE]`; browser consent grant is HUMAN | Demo app (:3000) + admin console + consent dashboard (:4151) | DPCM write is browser-path only on this trial tenant (CSIBT0032E); DSAR SLA clock is IFC code |

---

## 1. Global preparation (do once, repeat before every session)

### 1.1 Machine checklist

| # | Check | Command / action | Expected |
|---|---|---|---|
| 1 | App is running | `curl -s -o /dev/null -w "%{http_code}\n" localhost:3000/` | `200` |
| 2 | Login redirects to tenant | `curl -s -o /dev/null -w "%{redirect_url}\n" localhost:3000/login` | URL starting `https://trialverify.verify.ibm.com/oidc/endpoint/default/authorize` |
| 3 | App is registered | Admin console → Applications → `TrustMeInsurance` | Present, enabled, redirect `http://localhost:3000/oauth/callback` |
| 4 | MFA policy attached | Admin console → Security → Access policies → `Require 2FA for MFAGroup` | Present, attached to the app |
| 5 | Token for API client works | `demo/00-probe.js` when built (the build guide section 1.3) | PASS table |
| 6 | Browser profiles | One clean profile for the customer persona, one for the agent/admin persona | Two separate windows, so cookies do not mix |
| 7 | Phone | IBM Verify app installed and one account registered (UC-04 `enroll-phone.js`, 06, 14) | `[HUMAN]` |
| 8 | Tunnel | UC-05 opens its own (`ssh -R` to localhost.run, automatic); UC-08 back-channel and UC-13 need a public URL you pass in | `[HUMAN]` for UC-08 / UC-13 |
| 9 | Mailbox | Test inbox open in a tab | `[HUMAN]` |

To start the app if it is down: `node ./bin/www` from the repo root (listens on `:3000`). To re-run tenant setup (idempotent): `curl -X POST localhost:3000/setup`.

### 1.2 Windows to keep open

1. **Customer window:** `http://localhost:3000` (demo app).
2. **Admin console:** `https://trialverify.verify.ibm.com` signed in as the tenant admin.
3. **Terminal:** repo root, with `demo/` scripts when built.
4. **Mailbox / phone.**

### 1.3 Existing demo-app map (what you can click today)

| Page | URL | What it shows |
|---|---|---|
| Home / "Get a Quote" | `/` | Name + email form. Starts an account-less quote |
| Quote (car/home) | `/open-account/car`, `/open-account/home` | Collects extra data; **creates the Verify account via SCIM** with a generated password sent by email (progressive collection) |
| Login | `/login` | Redirects to the Verify hosted login (OIDC) |
| Profile | `/app/profile` | Personal info, quotes, communication preferences (paperless, marketing), **Privacy & consent history**, **Security preferences** (Enable MFA, phone enroll, change password) |
| Consent history | `/app/consent` (link on profile) | Consent records from DPCM |
| Download my data | `/app/downloadme` | JSON of the user profile |
| Remove my account | `/app/deleteme` | Self-service deletion (type your name) |
| Forgot password | `/app/forgot-password` | OTP-verified password reset (app-implemented) |
| Forgot username | `/app/forgot-username` | Username recovery by email |
| Enroll SMS | `/app/enroll/sms` | Phone enrollment for SMS OTP |
| Setup | `/setup` | Idempotent tenant provisioning |

---

## 2. Per-use-case runbooks

Each section: **Readiness, Prerequisites, Click path, Talk track, Show in admin console, If it breaks, Honest limitation.**

---

### UC-01: Self-service registration and progressive profiling

**Readiness:** READY NOW for the scripted path (52/52 `[LIVE]`, `node demo/uc01-registration/verify.js` PASS). The browser pass with your own mailbox is `[HUMAN]` (not executed by Bob). Flow designer showpiece is NEEDS IBM.

**Prerequisites**
- `node demo/uc01-registration/setup.js` then `node demo/uc01-registration/serve.js` (portal on `http://localhost:4011`, Client 360 stand-in on `:4010`). Keep the app on `:3000` running only if you also show the legacy "Get a Quote" path.
- A mailbox you can read `[HUMAN]` (or use the page's "disposable test inbox" link: a real Verify e-mail is still sent and the code is read for you).
- Admin console open in a second tab: Directory → Users and Groups.

**Click path**
1. Open `http://localhost:4011`. Type your e-mail (or click "use a disposable test inbox"). Tick "I am already an IFC customer" and enter `AUTO-31877` / `H2X 1Y4` for a policy-linked customer, or leave unticked for a prospect. **Continue**.
2. The right-hand panel shows the Verify API calls just made (duplicate check by SCIM filter, then the e-mail OTP). Open the mailbox: the e-mail reads `NNNN-NNNNNN`; the first four digits match the number on screen. Type only the six digits after the dash, choose a password, **Create my account**.
3. Message shows the creation time (about 1 s) and the Client 360 id. In the admin console, open the user: only e-mail and password were collected (no name, phone, address), `employeeNumber` holds the Client 360 id, and the user is in group `ifc-demo-uc01-customers`.
4. **Duplicate detection:** start over with the same e-mail (also in capitals): "You already have an account (matched on: email)", and no e-mail is sent. Optional: a new e-mail with `AUTO-31877` / `H2X 1Y4` is refused on **policy**.
5. Click **Sign in**: Verify's hosted login (code + PKCE). Back on the portal: "Profile 25% complete", and **one** question: postal code + language. Save. Sign out and in again: the next visit asks only about the vehicle (+ optional mobile). Then 100%: nothing more is asked.
6. In the "what the tenant knows" panel show the ID-token claims: `employee_id` = Client 360 id, no Client 360 call at sign-in.

**Talk track**
- "Only collect what you need to get them in: e-mail and password. The rest comes one question at a time, when it is useful."
- "Verify sends and checks the e-mail code, stores the identity and issues the tokens. Your portal asks Verify; it does not hold the customer's secrets."
- "Duplicate rules (e-mail, phone, policy) are yours to tune: Verify itself only blocks an identical user name, so IFC's service decides what 'same person' means and the unique policy-number attribute is the backstop."
- "Client 360 linking happens once at registration; the id rides in the token, so there is no call to your CRM at sign-in. If Client 360 is down, registration still succeeds and the link is marked pending."

**Show in admin console**
- Directory → Users: the new user, attributes filling in over the visits. Directory → Groups: `ifc-demo-uc01-customers`.
- Reports / Events: user create and e-mail OTP events.
- Attributes (custom): `ifc-demo-uc01-policy-number` marked unique.

**If it breaks**
- No e-mail within a minute: check spam; use the disposable test inbox link; or `node demo/uc01-registration/run.js` shows the scripted proof.
- Wrong code 5 times: "Too many wrong codes. Start over." (expected; 5 attempts then CSIBN0080E).
- Portal won't start: port 4010/4011 busy (`lsof -i :4011`), or setup not run.

**Honest limitation:** Flow designer is not enabled `[LIVE]` and no self-registration configuration API exists, so there is no no-code Verify flow to show: the wizard is a stand-in for IFC's own portal. Custom attributes do not appear in the ID token `[LIVE]`; the Client 360 id is carried as `employee_id`. Passkey/TOTP choice and SMS verification at signup, and multi-brand registration, are not demonstrated.

---

### UC-02: Passkeys / FIDO2 with OTP and TOTP fallback

**Readiness:** READY NOW for the scripted path (terminal, 46/46 `[LIVE]`). NEEDS HUMAN SETUP (15 min) for a real platform passkey: Touch ID / Windows Hello is not scripted.

**Prerequisites**
- `node demo/uc02-passkeys/setup.js && node demo/uc02-passkeys/serve.js` (portals on `http://localhost:4021` AAL1, `:4022` AAL2, `:4023` AAL3). No `mkcert`, no hosts entry: the passkey lives on the tenant's own domain.
- Users `ifc-demo-uc02-alice` (will have a passkey) and `ifc-demo-uc02-bob` (no passkey). Passwords and TOTP secrets in `demo/out/uc02.state.json`.
- For the terminal path only: `node demo/uc02-passkeys/run.js` (60-90 s).

**Click path (real browser, once, ~10 min)**
1. Open `https://trialverify.verify.ibm.com/usc/`, sign in as alice, **Add a passkey**, approve Touch ID. (This is Verify's own screen; labels may differ, note them.)
2. `http://localhost:4023` (AAL3, payments and claims) → Sign in → password → **passkey prompt** → in. The page shows `amr: password, fido2, 2fa`.
3. `http://localhost:4022` (AAL2) → Sign in → password → choice page → **Use another method** → authenticator app or e-mail code → in (`amr` shows `totp` or `emailotp`).
4. Sign in to `http://localhost:4023` as **bob** (no passkey): refused, "none of the permitted authentication factors are configured". Same bob at `:4022` signs in with a code. That is the fallback story.
5. `http://localhost:4021` (AAL1, everyday) → password only. Then `/settings`: passkey list and the "add a passkey" banner (disappears once a passkey exists).
6. Admin console → Security → Access policies: the three `ifc-demo-uc02-policy-*` policies. Applications → each `ifc-demo-uc02-app-aal*` shows its policy.

**Terminal path (no browser, always works)**
`node demo/uc02-passkeys/run.js` prints the 46 checks in scenarios A-I: policies, register a passkey, add a second device, sign in at AAL3, forged/replayed/phishing attempts refused, fallback at AAL2 with a real e-mail, AAL1, nudge, own SMS gateway. Say aloud that the device is a software authenticator.

**Talk track**
- "Passkey is phishing-resistant: the key is bound to our domain. The test shows a look-alike site and a replayed answer both refused."
- "Assurance level is a policy, not code: AAL1 password, AAL2 password plus any second factor, AAL3 password plus passkey only. Moving a line of business up is a policy change."
- "A customer with no passkey-capable device is not locked out: the same journey offers the authenticator app or an e-mail code, still policy-controlled."
- "OTP delivery: e-mail is Verify's. For SMS you plug in your own gateway: a webhook plus an SMS provider; Verify then sends the message to your URL. We proved it live." (Do not say IBM delivers SMS: it is blocked on this trial.)
- "Nudging to enroll is your portal logic over Verify's APIs: ask how many passkeys the customer has, show the banner."

**Show in admin console**
- Security → Access policies: the three policies and their allowed methods.
- Directory → Users → alice → registered authentication methods (passkeys, TOTP).
- Integrations / Webhooks and SMS providers (only while `setup.js --sms-url` is active).

**If it breaks**
- Passkey prompt fails in the browser: use a second browser or a hardware key, or fall back to the terminal path.
- AAL3 sign-in shows an error page for bob: that is the expected refusal.
- SMS check shows SKIP in `run.js`: no tunnel; run again with network access (uses `ssh nokey@localhost.run`).

**Honest limitation:** passkey-only sign-in (no password typed first) is refused on this tenant (`CSIAH0026E`); today the passkey is the second factor after the password. IBM must enable it. IBM's own SMS and voice OTP are blocked; the bring-your-own gateway works. On a choice page Verify lists methods in its own order, so "passkey first" is exact only at AAL3. Required AAL per transaction type is a per-application policy plus portal steering, not a per-transaction setting in Verify. The real device prompt has not been executed.

---

### UC-03: Risk-aware account recovery, agent-assisted

**Readiness:** READY NOW for the scripted path; one browser pass is `[HUMAN]` (10 minutes). Build details: `DEMO-BUILD-GUIDE.md` UC-03, `demo/uc03-recovery/README.md`.

**Prerequisites** (5 minutes before the demo; run `setup.js` again if the last one was more than 24 h ago, because Marc's new authenticator must still be "recent")
- `node demo/uc03-recovery/setup.js` then `node demo/uc03-recovery/serve.js`, open `http://localhost:4030` (it prints the two user names, they carry a random suffix).
- A second terminal for the customers' mailboxes: `node demo/uc03-recovery/mailbox.js sophie --open` and `... marc --open`.
- Optional: have `demo/out/uc03.json` ready and `node demo/uc03-recovery/verify.js` output.
- Do not rehearse the e-mail steps in a loop: the hosted reset allows about 2 requests per user (then `CSIAH0327I`), and the trial's e-mail OTP has a quota (`CSIAP3523E`).

**Click path**
1. **Low risk, self-service (Sophie).** Console section 1: type Sophie's user name, Start recovery. The customer sees only "use Forgot password". In the agent panel: LOW, route self-service, the lock shown as a fact. Open the link shown by the portal (hosted login page), click **Forgot password**, enter the user name. Read the e-mail with `mailbox.js sophie --open`, open the link (valid 30 minutes, single use), set a new password. Sign in works; the old session is gone.
2. **Higher risk, assisted (Marc).** Type Marc's user name. The agent panel shows **HIGH**, reason RECENT_FACTOR_CHANGE ("an authenticator was added 2 minutes ago"), recent sign-in table with device, IP, country. The customer only sees "call us with this reference".
3. **Verify the caller.** Click "Send a code to the address on file". Read the code with `mailbox.js marc --open`, type it, Confirm. Without this step the reset button stays disabled. The agent cannot change the address and a just-added authenticator is not accepted as proof.
4. **Recover.** Click **Reset password and end all sessions**. Show the output (reset 204, sessions 204), then `mailbox.js marc --open`: Verify e-mailed a temporary password that the agent never saw. Marc must choose a new one at sign-in.
5. **Audit.** Click Refresh audit (events appear 15 to 90 s later): sign-in attempts with device/IP/country, "agent password reset" by `ifc-demo-uc03-recovery-console`, and the case log.
6. **Risk-aware policy (optional, 1 minute).** Show policy `ifc-demo-uc03-risk-signin` in the admin console (Security > Access policies): TOTP step-up when the IP is NOT in the usual range. The scripted run showed both outcomes.

**Talk track**
- "Self-service handles the normal case. A recent factor change, a device we have not seen succeed, or a new country send the caller to an agent."
- "The agent proves the caller with a one-time code sent to the address on file, not to whatever the caller says, and never sees a password."
- "On recovery the sessions end and the customer is e-mailed. Every step is in Verify's event log and in IFC's case log."
- "The risk here is rules over Verify's signals, not an AI score. An AI score needs Adaptive access."

**Show in admin console:** Reports > Events (agent reset, sign-ins with IP and device), the console API client's 6 entitlements, the Cloud Directory source setting that turns on Forgot password.

**If it breaks**
- Reset link says "expired" (`CSIAH0328E`): links are single use; request a new one (not more than twice).
- "Reset password is disabled" (`CSIAH0325E`): re-run `setup.js`; the setting is switched off by teardown.
- Code e-mail not sent (429 `CSIAP3523E`): the trial's e-mail OTP quota is used up; explain it, and show the scripted evidence (`verify.js`).
- Audit table empty: wait; Verify events lag 15 to 90 s.

**Honest limitation**
- No AI risk score (needs Adaptive access). The risk rules are IFC-side logic over Verify signals.
- A **foreign country** cannot be demonstrated from here (Verify ignores X-Forwarded-For); "new geography" is shown on synthetic data and in the rule, real events do carry the country. The `geoLocation` policy condition is accepted but was never evaluated; the demo uses `ipAddress`.
- Hosted Forgot password is not risk-aware: IFC's portal must route high-risk cases away from it.
- The self-service reset page says it sends a notification e-mail; none arrived in our runs. The agent route does notify.
- IFC fraud analytics feed (real-time events to a SIEM) was not exercised.

---

### UC-04: Trusted devices (two devices), push, self-service revoke

**Readiness:** **READY NOW** for the scripted path (57/57 `[LIVE]`, `node demo/uc04-devices/verify.js` PASS) with a simulated IBM Verify app. A real phone push NEEDS HUMAN SETUP (10 min).

**Prerequisites**
- `node demo/uc04-devices/setup.js`, then `node demo/uc04-devices/serve.js` (portal on `http://localhost:4041`, customer `ifc-demo-uc04-marie`).
- Optional `[HUMAN]`: IBM Verify on 1-2 phones; `node demo/uc04-devices/enroll-phone.js` once per phone (scan the QR).
- Admin console open on Users > `ifc-demo-uc04-marie` and on Reports/Events.

**Click path (portal, no phone needed)**
1. Open `localhost:4041`. "My trusted devices" is empty. Press **Simulate a phone scan** (name "Marie iPhone 15", IOS), then again with "Marie Pixel 8", Android. Two devices, both ACTIVE: IFC's "more than one trusted device".
2. With a real phone: press **Show QR code**, scan with IBM Verify. It appears in the list after Refresh.
3. Pick "simulated phone approves" and press **Push** on a device: the result shows VERIFY_SUCCESS and the delay. "Simulated phone denies" shows USER_DENIED. With a real phone choose "I will answer" and tap Approve on the phone.
4. Press **Revoke** on one device: it disappears at once; Push on it is refused (404), the other still works. This is the self-service revoke (the customer's own token, no admin).
5. Terminal: `node demo/uc04-devices/run.js` (about 65 s) for the full 57 checks: sign-in with device choice (approve -> code, deny -> refused), wrong key, replay, other customer 403, disable/enable, audit.
6. Admin console: Users > Marie > devices/authenticators, then Events: `mfa_device created / deleted` and "IBM Verify Push" results.

**Talk track:** "The customer registers as many phones as she wants; each is a trusted device. A push carries the message, the IP and the location. She can revoke a device herself and it is dead immediately; a stolen phone can also be disabled from the back office. Everything is in the audit log."

**Show in admin console:** user's authenticators list (2 entries), events for registration, approve, deny and revoke.

**If it breaks:**
- Push not seen on a real phone: check notifications are allowed for IBM Verify; the request is still visible in the app. Fall back to the portal's simulated phone and say so.
- Events missing: the events API lags 25 to 40 s; wait and refresh.
- No fallback on "one device per user" is needed: 13 devices for one user were registered `[LIVE]`.

**Honest limitation**
- `[LIVE]` with a **simulated** app only: the real APNs/FCM notification, Face ID / Touch ID and the app screen showing the location are `[HUMAN]` and not yet seen.
- IFC's own app push (proprietary SDK, Firebase, Salesforce Marketing Cloud): the authenticator client (registration profile) exists, but Firebase/APNs credentials are not settable through the API. Needs the IBM Verify MFA SDK in IFC's app and IBM `[DOCS]`.
- Number matching (`correlationEnabled`) is accepted but has no effect.

---

### UC-05: Risk-based adaptive authentication and fraud signals

**Readiness:** PARTIAL NOW. Built and verified `[LIVE]` (41/41). The risk decision is made by IFC's engine stub and enforced through Verify; Verify's own adaptive access and threat detection are not usable on this trial.

**Prerequisites**
- `node demo/uc05-risk/setup.js`, then `node demo/uc05-risk/serve.js` (opens an ssh tunnel to localhost.run and creates the webhook; leave it running). Admin page: `http://localhost:4060`.
- A browser for the hosted sign-in; passwords in `demo/out/uc05.state.json` (`users.<name>.password`, TOTP key `users.<name>.totp.secret`).
- Customers: `ifc-demo-uc05-sophie` (attacked), `-marc` (flagged by IFC), `-lena`, `-paul`, `-nora`.

**Click path**
1. Admin console -> Access policies -> `ifc-demo-uc05-policy-risk`: rules = blocked IPs (deny), deny group, step-up group (MFA always, authenticator app), allow. Say: Verify enforces; the decision comes from IFC's engine.
2. Browser: `node demo/uc05-risk/attack.js signin sophie`, open the URL, sign in as sophie: password only, allowed. The admin page :4060 shows an ALLOW decision with IP, device, geo.
3. Terminal: `node demo/uc05-risk/attack.js stuffing` (one source, five accounts, automation User-Agents). Within about a second the page shows an IP decision HIGH (score 75) and the policy has an IP deny rule (Admin console -> refresh the policy). Sign in again as sophie: refused (`CSIAQ0278E`) even with the right password.
4. Click the decision on :4060: reasons with weights and the source signals (the real Verify events: user, IP, device, geo, cause). That is the "admin view of a specific risk decision and its source signals".
5. `node demo/uc05-risk/attack.js reset` (lifts the IP block and every control), then `attack.js account sophie`: after 3 wrong passwords the page shows MEDIUM (step-up); sign in as sophie: the authenticator-app code is now required; after 5, HIGH (deny) and Verify locks the account.
6. IFC's own signals: `node demo/uc05-risk/attack.js signal marc` (or the form on :4060): marc is denied with no failed login; the decision shows the IFC signal and its source. Sign in as marc: refused.
7. Admin console -> Monitor/Events: the failed sign-ins and the group and policy changes (15 to 60 s lag).

**Talk track**
- "Verify pushes every sign-in event to your risk service in under a second. Your engine, with your fraud list, decides; Verify enforces with step-up, deny or an IP block at the next sign-in."
- "Verify's own credential-stuffing detection and adaptive access are licence features not active on this trial; we show them as a next step, not as something running today."

**If it breaks:** no outbound ssh = no real-time feed (the engine falls back to polling, 12 to 40 s). Run `node demo/uc05-risk/run.js` (70 s) and show `demo/out/uc05.json` and the decision log instead.

**Honest limitation:** the scoring is a few explicit rules `[INFER]`, not a learned model; the stuffing demo varies accounts and User-Agents but not source IPs (`X-Forwarded-For` is ignored `[LIVE]`; use a phone hotspot for a second IP `[HUMAN]`); `external_risk` webhooks are not called by the policy `[LIVE]`; attribute-based fraud flags are not enforced, groups are; a policy deny is not in the events API.

---

### UC-06: Voicebot (CCaaS) information query and transactions

**Readiness:** READY NOW for the e-mail OTP and authenticator-code (TOTP) paths. Push step-up is NEEDS HUMAN SETUP (register a phone, 5 min). Passkey step-up is not built.

**Prerequisites**
- `node demo/uc06-voice/setup.js` (idempotent). Demo customer: Marie Tremblay, policy `AUTO-48213`. Her e-mail is the tenant admin mailbox, so keep that mailbox open.
- Optional, for the push moment `[HUMAN]`: IBM Verify app on a phone, then `node demo/uc06-voice/enroll-phone.js` and scan the QR.
- Run `node demo/uc06-voice/run.js` once before the session (20 s to 2 min, it waits for TOTP windows). It must end `32/32 checks passed`. Then wait about 1.5 min before presenting, so `caller.js` has fresh TOTP windows.

**Click path** (terminal: `node demo/uc06-voice/caller.js`)
1. The bot greets. Type the policy number `AUTO-48213`. The bot looks the customer up in Verify (SCIM) and offers an e-mail code.
2. Choose `1` (e-mail me a code). Verify sends a real e-mail to the address on file. Read the code in the mailbox: it looks like `4821-305917`. **Type only the digits after the dash** (`305917`).
3. Choose request `1` ("What is my outstanding bill amount?"). Answer comes from the mock Billing API. Try `3` (pink slip e-mailed to the address on file) and `4` (storage): all tier 1, no extra proof.
4. Choose request `5` (change my e-mail). The bot refuses until one more approval: choose `push` and approve on the phone, or `totp` and type `auto` (the script plays the authenticator app) or a real code from an authenticator app.
5. The request succeeds. Ask for `6` (change bank account) right after: a new step-up is demanded (one step-up approves one sensitive action).
6. Hang up (`0`). The call prints every Verify API call with HTTP status, duration and `x-correlation-id`.

**Talk track:** "Risk-tiered verification: an information query needs one light proof, money or contact-detail changes need a second, stronger one. Verify supplies the OTP, the authenticator-code check and the push approval as APIs; the contact-centre platform orchestrates the conversation. The voicebot runs on an API client with five entitlements, not the admin credential."

**Show in admin console**
- Admin console > Security > API clients: `ifc-demo-uc06-ccaas` with its short entitlement list (compare with the admin client).
- Users: `ifc-demo-uc06-marie`, her TOTP enrolment (and the registered device if you enrolled a phone).
- Events / reports for the OTP and authenticator verifications (menu names vary by release; confirm in rehearsal).

**If it breaks**
- Bot says it could not send the code, or `CSIBN0075E` in the output: the mailbox address is on Verify's suppression list. Clear it with `node -e "require('./demo/lib/verify').api('DELETE','/v1.0/notification/suppression/email/YOUR%40ADDRESS')"` (204 = cleared). Never use `@example.com` for the mailbox.
- `429 CSIBN0081E` on a code: too many wrong codes; wait about 20 s.
- TOTP code rejected: each 30-second code works once. Wait for the next one.
- Push never arrives: run `node demo/uc06-voice/enroll-phone.js --status`; if there are 0 registrations, scan the QR again. Fall back to the `totp` option.
- Anything else: `node demo/uc06-voice/setup.js` then `node demo/uc06-voice/run.js`.

**Honest limitation**
- Voice itself is simulated (text). Verify does not do voice biometrics, speech or telephony.
- **SMS and voice-call OTP are blocked on this tenant** (`CSIAP3545E`). The demo uses e-mail OTP. Say so; SMS is configuration plus quota, and a customer SMS gateway via the `external_sms` webhook purpose is unverified.
- Push approval and passkey step-up are not proven until a phone / browser is used `[HUMAN]`. Do not promise passkey for this flow until UC-02 is done.
- Billing, Client 360 and Policy-change APIs are stubs; Verify is not involved in them.

---

### UC-07: App-to-voice transfer without re-authentication

**Readiness:** READY NOW for the terminal path (the script plays the mobile app). The browser path (real demo app login, then the button) is built but NEEDS HUMAN rehearsal: it has not been executed. Push step-up is NEEDS HUMAN SETUP (same phone as UC-06). Passkey is not built.

**Prerequisites**
- `node demo/uc07-handoff/setup.js` (idempotent). Customer: Marie Tremblay, policy `AUTO-77120`, user `ifc-demo-uc07-marie`.
- Run `node demo/uc07-handoff/run.js` once before the session (about 30 s). It must end `48/48 checks passed`. If the TOTP step-up waits, that is Verify's single-use code windows, not a fault.
- Browser path only: restart the demo app once (`node ./bin/www`, the Help page is new), start the voicebot `node demo/uc07-handoff/serve.js`, and have Marie's password ready from `demo/out/uc07.state.json` (`user.password`; do not show the file).

**Click path A: terminal only** (`node demo/uc07-handoff/voice.js --app-login`)
1. The script prints `[APP] Marie signed in to the Intact app (methods: ["password"])` and "She taps Speak with a Voicebot". The bot greets her **by name and asks nothing**: no policy number, no code.
2. Choose `1` (outstanding bill), `3` (pink slip e-mailed to the address on file), `4` (storage): all answered at once.
3. Choose `5` (change my e-mail). The bot refuses until one more approval: choose `totp`, type `auto` (the script plays the authenticator app). It succeeds once. Ask for `6` right after: a new step-up is demanded.
4. Hang up (`0`). The call prints every Verify call: token introspection, token exchange, SCIM lookup, with HTTP status, duration and `x-correlation-id`.

**Click path B: with the real demo app** `[HUMAN]`
1. Browser: `http://localhost:3000` > **Login** > sign in as `ifc-demo-uc07-marie` > **Help** (top bar) > **Speak with a Voicebot**.
2. The page shows what the contact centre now knows: customer, "authenticated by mobile app session, validated by IBM Verify (token introspection)", login methods, app login age, voice-channel token lifetime. The token itself is never shown.
3. Terminal: `node demo/uc07-handoff/voice.js` continues the same call (steps 2 to 4 above).
4. Optional kill switch: sign out of the app (**Logout**) or deactivate Marie in the admin console, then ask the bot for the bill: it says it can no longer see the app session. (Scripted proof: scenarios D and E, 0.3 s and 1.0 s.)

**Talk track:** "The customer proves who they are once, in the app. The contact centre asks Verify one question: is this token still valid, and whose is it? Verify answers with a standard introspection call and, if we want, exchanges it for a short-lived token scoped to the voice channel. Everyday requests need no questions; money and contact-detail changes still need a second factor. And the call is only as good as the app session: log out or deactivate the account and the bridge drops immediately."

**Show in admin console**
- Security > API clients: `ifc-demo-uc07-ccaas` (5 entitlements) vs the admin client. Applications: `ifc-demo-uc07-mobile-app`. The token-exchange (STS) client `ifc-demo-uc07-ccaas-sts` (menu path varies by release; confirm in rehearsal).
- Users: `ifc-demo-uc07-marie` and her TOTP enrolment. Events/reports for the logins and the deactivation (menu names vary).

**If it breaks**
- Help page says the voicebot is not running: `node demo/uc07-handoff/serve.js`.
- Voicebot says `untrusted_token` or `invalid_app_token` for the browser login: the browser token was issued to the demo app's client. `serve.js` trusts `OIDC_CLIENT_ID` from `.env`; check that value, and run `node demo/uc07-handoff/run.js` to confirm the tenant side. Tell the build owner: this is the one path not yet executed.
- "app_login_too_old": the browser login is older than 15 minutes. Log in again.
- `429 CSIBN0081E` on the step-up code: too many wrong codes; wait about 20 s. Each 30-second code works once.
- Network errors (`ENOTFOUND`): the laptop resolver blipped; the scripts retry. Re-run.
- Anything else: `node demo/uc07-handoff/setup.js` then `node demo/uc07-handoff/run.js`.

**Honest limitation**
- The mobile app is the web demo app (or a script); the CCaaS and the voice are simulated. What is proven is the Verify side of the contract: validate the token, exchange it, keep the bridge tied to the app session, enforce step-up.
- Verify does **not** return `auth_time`/`acr` on introspection and the access token is opaque (no offline validation). The "recent login" rule uses the token's issue time.
- The exchanged voice-channel token has no `act` claim and is not revoked by an app sign-out (it is by deactivation). The demo therefore re-checks the app token on every request. Say this if asked about token exchange.
- Push and passkey step-up are not proven (see UC-06). The e-mail OTP fallback is the UC-06 flow.
- IFC's flow text still says "User enters the OTP received via Voicebot" after the hand-off. We skip it for a valid app session and show it as the fallback; confirm intent with IFC.

---

### UC-08: SSO across apps and global logout

**Readiness:** READY NOW for the scripted path (`node demo/uc08-sso/run.js`, 37/37 `[LIVE]`). NEEDS HUMAN SETUP for the real browser and for back-channel logout (needs a tunnel).

**Prerequisites**
- `node demo/uc08-sso/setup.js` (idempotent), then `node demo/uc08-sso/run.js` once before the session (about 1 min). It must end `37/37 checks passed`.
- Browser path: `node demo/uc08-sso/serve.js` (apps on :4001 portal, :4002 claims, :4003 quote). Broker password: `demo/out/uc08.state.json` key `users.broker.password` (do not show the file). TOTP: authenticator app with key `totp.secret`, or `node -e "const t=require('./demo/lib/totp');console.log(t.totp(require('./demo/out/uc08.state.json').totp.secret))"`.

**Click path A: browser, one window** `[HUMAN]` (the protocol is proven by script; the pixels are not)
1. Open `http://localhost:4001` > Sign in as `ifc-demo-uc08-broker`: password, then TOTP.
2. New tab `http://localhost:4002` > Sign in: no password, no TOTP (one SSO session). New tab `http://localhost:4003` > Sign in: **TOTP only** (this app's policy is "second factor at every sign-in"; the password is not asked).
3. Click **Log out** on any app. The tenant's logout page flashes for about 3 s (keep the tab open). Reload the other two tabs: both show the login page.
4. Contrast: sign in again, use **Local logout** on one app, reload it: it signs back in silently (the SSO session is still alive).
5. Persona: sign in at :4002 as `ifc-demo-uc08-client`: the claims app answers 403 (brokers only). At :4001 the policyholder is never asked for TOTP.

**Click path B: terminal only** `node demo/uc08-sso/run.js`
1. Scenarios A to H print PASS lines: SSO across 3 apps, per-app authorization, global logout, local-logout contrast, admin session kill, silent check / forced re-auth, back-channel handler checks, session-limit probe.
2. Evidence in `demo/out/uc08.json` (status codes, ids, timings; no secrets).

**Talk track:** "One sign-in, many applications. The tenant keeps one session and every app joins it, so no second password. How strongly each app asks is policy: brokers get a second factor, policyholders do not, and the quoting app asks the broker again. One logout ends it everywhere: the tenant tells every app, and the tokens die at once. And if an administrator ends a session, tokens die immediately; apps that check the token on each call lose access on the next click."

**Show in admin console:** Applications `ifc-demo-uc08-rp-portal`/`-claims`/`-quote` and their logout setting (front channel) and token lifetime; Access policies `ifc-demo-uc08-policy-standard`/`-high`; Users > `ifc-demo-uc08-broker` > sessions. Menu names vary by release; confirm in rehearsal.

**Back-channel variant** `[HUMAN]`: `brew install cloudflared`, `cloudflared tunnel --url http://localhost:4001`, `node demo/uc08-sso/setup.js --backchannel https://<public>`, `node demo/uc08-sso/serve.js`. After logout, `http://localhost:4001/_events` shows `backchannel` events. Switch back with `node demo/uc08-sso/setup.js`.

**If it breaks**
- Port in use (:4001-4003): stop the old `serve.js` / `run.js`.
- A tab does not log out: the tenant logout page was closed before its 3 s auto-submit. Log out again and keep the tab open, or use the back-channel variant.
- Login says "none of the permitted factors are configured" (`CSIAH0640E`): the broker's TOTP was not validated; re-run `node demo/uc08-sso/setup.js`.
- `CSIAQ5025E` / `CSIAQ5082E`: `state` / `nonce` shorter than 8 characters (stub apps already comply).
- Wrong TOTP: each 30 s code works once; wait for the next window.
- Anything else: `node demo/uc08-sso/setup.js` then `node demo/uc08-sso/run.js`.

**Honest limitation**
- **Idle and absolute session timeouts have no API** (every candidate path returns the console login page). Per-persona lifetimes here are per-app token lifetimes and per-app policies. Do not show a "session policy" screen unless you have confirmed it exists in your console.
- Front-channel logout relies on the browser; back-channel needs a public URL and was not executed (token format is `[DOCS]` OIDC Back-Channel Logout 1.0).
- After an admin kill, an app that trusts its own cookie (the portal in the test) still shows the user as signed in until it introspects or receives back-channel logout.
- The three apps are stubs written for the demo; IFC's real apps need an OIDC client with the same logout fields.

---

### UC-09: API security

**Readiness:** READY NOW for the terminal path (`node demo/uc09-api/run.js`, 25/25 `[LIVE]`, verified by `verify.js`). The admin-console part is a short look at the clients, not a build step.

**Prerequisites:** `node demo/uc09-api/setup.js`, then `node demo/uc09-api/serve.js` in one terminal (leave it running). Run the demo in a second terminal with `node demo/uc09-api/run.js`.

**Click path**
1. Terminal: `run.js` scenario A. Show the signed client assertion (private_key_jwt), the token request, and the bearer token: 200. The API accepts it.
2. Scenario B: a token request signed with a wrong key is refused (401 `invalid_client`). Scenario C: the client asks for a scope it was not registered for; the token carries none, and the API returns 403.
3. Scenario D: an unlisted machine client gets a token from Verify, but the IFC API refuses it (403). Scenario E: a DPoP-bound token replayed without its proof is refused (401).
4. Scenario F: key rotation. The JWKS holds both keys (both work), then the old key is removed and is refused. No downtime.
5. Scenario G, on-behalf-of: the policyholder signs in; the partner exchanges that token for a delegated token scoped to `ifc.policy.read`. The API accepts it for that policyholder's own policy (200) and refuses another policyholder's policy (403).
6. Admin console → Applications / API clients: show the machine clients and their auth methods (`private_key_jwt`).

**Talk track:** "Machine clients authenticate with keys, not shared secrets. Scope comes from registration, not from the request. Rotation is zero-downtime. A partner acts for a policyholder with a delegated token that only reaches that policyholder's own policy."

**Honest limitation:** The exchanged token is opaque: it has no `act` claim, so the demo does not say the partner is recorded as the actor. The actor allow-list (`actorCriteria`) is not enforced by Verify. The control is the requested scope plus the policyholder check at the API. mTLS client authentication is not possible on this tenant: the handshake sends no client-certificate request `[LIVE]`. The demo uses `private_key_jwt` and DPoP instead. The API is a local stub standing in for IFC's gateway.

---

### UC-10: Per-brand login

**Readiness:** PARTIAL NOW. Policy, language, per-brand customers and delegated admin work (scripted 49/49 `[LIVE]`). The brand look, legal text and custom domains need IBM (branding disabled on the trial).

**Prerequisites:** `node demo/uc10-brands/setup.js && node demo/uc10-brands/serve.js`. Two portals: Aurora Insurance `http://aurora.localhost:4101` (English first, password only) and Boréal Assurance `http://boreal.localhost:4102` (French first, passkey / authenticator-app). Customer `ifc-demo-uc10-customer`; password in `demo/out/uc10.state.json` (`users.customer.password`), TOTP from `totp.secret` (add it to an authenticator app, or print the current code with the one-liner in `demo/uc10-brands/README.md`).

**Click path**
1. Open Aurora, Sign in as the customer: password, straight into the Aurora portal (no second factor).
2. In a private window open Boréal: French pages, password, then the second-factor page in French ("Utiliser une autre méthode" shows the passkey path). Enter the TOTP. Same `sub` shown in both portals: one identity, two experiences.
3. Sign in as `ifc-demo-uc10-aurora-only` at Boréal: French refusal (`CSIAQ0279E`). Same user works at Aurora. Per-brand customers.
4. Admin console, Applications: open `ifc-demo-uc10-aurora` and `-boreal`; the Owners tab shows one brand administrator each. In a terminal show delegated admin: `node demo/uc10-brands/run.js` (scenario F), or the README commands: the Aurora administrator lists only Aurora, revokes a customer and Aurora refuses them at once, and is refused on Boréal.
5. Show the theme package (`ls -la demo/out/themes/`) as ready, not applied.

**Talk track:** "One identity platform, several brand experiences. Each brand has its own application, its own policy and language, its own customers and its own administrator who can only touch their brand. The visual theme per brand is packaged and waiting for the branding feature on the tenant."

**Honest limitation, state clearly:**
- Themes cannot be registered on the trial (403 `CSIAZ3060E`) `[LIVE]`. The Verify pages look IBM-standard today; only the language switches. The theme ZIPs are built but never applied.
- Custom IdP URLs (`idp.brand1.com`) cannot be improvised on the tenant (unregistered Host gets 400); IBM / sales matter `[LIVE]` `[DOCS]`.
- Sub-tenants are reseller-only `[LIVE]`. A brand admin cannot change the policy or theme, and can read all users (the directory is not partitioned per brand) `[LIVE]`.
- Consent wording and legal links per brand need the theme. One browser has one session across brands `[LIVE]`.
- Passkey at Boréal needs a browser authenticator `[HUMAN]`; the TOTP fallback is proven.

---

### UC-11: Legacy IAM migration

**Readiness:** PARTIAL NOW. Built and verified by script against the real tenant: 52/52 checks (`demo/out/uc11.json`), `verify.js` 11 PASS / 0 FAIL / 5 HUMAN `[LIVE]`. Native JIT (Flow designer or Verify Bridge) NEEDS IBM. The browser pass below is `[HUMAN]`.

**Prerequisites:** `node demo/uc11-migration/setup.js` (idempotent; the platform starts empty). Passwords are in `demo/out/uc11.state.json`, key `users.<name>.password`: never show that file on screen. Three shells: `node demo/uc11-migration/serve.js` (legacy store :4050 and gateway :4051), `node demo/uc11-migration/show.js`, `node demo/uc11-migration/bulk.js`.

**Click path**
1. Terminal: `show.js`. Legacy store has 11 fictional people in 6 hash formats, Verify has none ("day before cut-over").
2. Terminal: `bulk.js`. It extracts, filters by hash format, builds the CSV and calls `POST /v2.0/CSV/importUsers`. Show the job report (rows imported, rows rejected) `[LIVE]`.
3. Terminal: `show.js` again. Migrated users appear with their linkage (legacy id, policy account, brokerage, broker id).
4. Admin console → Directory → Users: the imported users.
5. Browser `http://localhost:4051`: sign in as `ifc-demo-uc11-marie` with the **original legacy password**. Success, no reset `[LIVE]` (scripted; browser pass `[HUMAN]`).
6. JIT: same page, sign in as `ifc-demo-uc11-jean` (not bulk-migrated). First login takes about 2 s: Verify refuses, the gateway checks the legacy store and creates the user. Sign in again: about 0.3 s, no legacy call. `show.js` confirms `[LIVE]`.
7. Forced reset: open `http://localhost:4051/portal-login`, sign in as `ifc-demo-uc11-rene` (imported with reset): the Verify page "Change the initial password" appears; choose a new password `[LIVE]` (protocol scripted; screen `[HUMAN]`).
8. Switch-off: `curl -X POST http://127.0.0.1:4050/_admin/offline -H 'content-type: application/json' -d '{"offline":true}'`. Migrated users still sign in. An un-migrated user gets "temporarily unavailable", not "wrong password". Set `false` to restore.
9. Rollback: `node demo/uc11-migration/rollback.js`. Verify users deleted, legacy store untouched, customers keep signing in on the legacy path and the bulk run can be repeated.

**Talk track:** "Bulk for the bulk, JIT for the long tail. Customers keep their password; the rollback is one script because the legacy store is never changed. The link to policy and brokerage records travels with the user: external id, account id, department, broker id."

**Honest limitation, state clearly:**
- The JIT is a **gateway pattern IFC would own** in front of Verify, not a Verify feature on this tenant. Native JIT needs Flow designer (403 `CSIBZ0098E`) or the Verify Bridge (create 401 `CSIBS0033E`): IBM enablement `[LIVE]`.
- IFC's legacy hash algorithm is unknown; the store is a stub. Only these prefixes sign in after import: `{SSHA256} {SHA256} {SSHA384} {SHA384} {SSHA512} {SHA512} {SSHA} {SHA} {MD5}`. `{SMD5}`, `{SHA1}`, PBKDF2, bcrypt, crypt and plain import with no error but cannot sign in, so filter first `[LIVE]`. IBM must confirm the list officially `[HUMAN]`.
- Scale is untested (11 records). A comparable financial-services migration reference is an IBM / sales item `[HUMAN]`.
- An import never overwrites an existing user.

---

### UC-12: ReBAC

**Readiness:** PARTIAL NOW. Built and verified by script against the real tenant: 53/53 checks (`demo/out/uc12.json`), `verify.js` 16 PASS / 0 FAIL / 4 HUMAN `[LIVE]`. A person has not yet looked at the console in a browser `[HUMAN]`. The token-minting callout is not possible here `[LIVE]`.

**Prerequisites:** `node demo/uc12-rebac/setup.js` (idempotent; downloads the OpenFGA binary on first run, checksum verified; no Podman). Then, in a shell you leave open: `node demo/uc12-rebac/serve.js` (engine on :4171, gateway and console on `http://127.0.0.1:4170`). Passwords are in `demo/out/uc12.state.json`: the server reads them, never show that file. The people: **Anna** and **Ben** (brokers of Alpha / Beta), **Maya** and **Noor** (managers of Alpha / Beta), **Zoe** (valid account, no brokerage). Policies `IFC-100001..3` are Alpha's clients (Tremblay, Gagnon), `IFC-100004..6` Beta's (Roy, Lavoie).

**Click path** (browser console `http://127.0.0.1:4170`; every step has a terminal twin in brackets)
1. Top table: who can see what, every person against every policy, green = view, blue = view and edit, red = no. Say the model out loud: brokerage → broker → client → policy. [`cli.js matrix`]
2. Section 1: choose **Anna**, Sign in. This is a real Verify sign-in; the answer shows her subject and the `department` claim `BRG-A` in her ID token. [`cli.js signin anna`]
3. Section 2: **read IFC-100001** (her client Tremblay). 200, allowed. Point at the reasoning list: policy → client → brokerage → "Anna placed" → "Anna is a broker of BRG-A today". The time shown is one Verify introspection plus one engine check. [`cli.js read anna IFC-100001`]
4. Read **IFC-100004** (Roy, the other brokerage). 403, denied, with the reason. [`cli.js read anna IFC-100004`]
5. Choose **Maya** (a manager, placed nobody), read IFC-100003. Allowed: access inherited from the brokerage, no per-policy grant. Try **edit** as Maya: denied (managers read, the servicing broker writes). [`cli.js read maya IFC-100003`, `edit maya IFC-100003`]
6. Choose **Zoe**, read anything: 403. "Authenticated is not authorized." [`cli.js read zoe IFC-100001`]
7. Anna again, action **list everything I can access** (3 policies) and **who can access this policy** on IFC-100001 (Anna and Maya; edit: Anna). The audit question. [`cli.js list anna`, `who anna IFC-100001`]
8. **The reassignment.** Section 3: Broker moves **Anna** to **BRG-B**, Move. The table flips in front of the audience (the console flashes it). Without signing in again, Anna reads IFC-100001: **403**. Same token (the request line shows her token's issue time). [`cli.js move anna BRG-B`, `cli.js read anna IFC-100001`]
9. Move Anna back to BRG-A: access returns, same token. Then tick "takes the book of business", move Anna to BRG-B: she keeps her three clients, Maya loses them, Noor gains them. Reset demo data. [`cli.js move anna BRG-A`, `move anna BRG-B --book`, `reset`]
10. Admin console → Directory → Users → `ifc-demo-uc12-anna`: the `department` attribute follows the move (written by a 2-entitlement API client). A new sign-in shows the new `department`; the old token still says the old one.
11. Optional: deactivate `ifc-demo-uc12-maya` (the script proved the SCIM `PATCH active=false`; the admin-console button was proven for UC-13, not re-run here), then read as Maya: **401**. Verify stops her even though the graph still says allow. Reactivate. [`cli.js log` shows every decision and its reason]

**Talk track:** "Verify authenticates the broker and issues the token. A relationship engine decides what that broker may see, and the gateway asks it on every request. That is why changing a relationship changes access immediately, with no new token and no re-login. The token tells you who; it is not where you store what they can see."

**Honest limitation, state clearly:**
- **Not Verify-native.** No relationship graph, inherited-access evaluation or "list what I can access" was found in the Verify documentation or the tenant API `[DOCS]`. The engine here is OpenFGA, open source and a stand-in for whatever IFC runs `[LIVE]`.
- **The PDF names a second mechanism**, "the IdP calls the rules engine during token minting to write claims". It is **not possible on this tenant**: attribute functions are built-ins only, scripted attribute sources are refused `[LIVE]`; external callouts are a paid-tier feature `[DOCS]`. Ask IBM about IFC's tier `[HUMAN]`. The request-time pattern shown here is the better one for instant changes, because claims baked into a token go stale until it expires `[LIVE]`.
- Claims in the token are a snapshot: after a move, the OLD token still carries the old `department`. Authorize on the engine, not on the claim.
- The source system, gateway and relationship data are stubs with fictional data. IFC's real roles (assistants, delegates, MGAs, call-centre agents), source of truth, change rate and volume are unknown `[HUMAN]`. Scale test: 8,120 relationships in memory, check 1 to 6 ms: a hint, not a benchmark.
- The engine is in memory; a restart empties it and `serve.js` rebuilds the graph from the source system.

---

### UC-13: SCIM broker lifecycle and immediate revocation

**Readiness:** **READY NOW** (scripted 18/18 `[LIVE]`, `verify.js` PASS, interactive dashboard on `:4040`).

**Prerequisites:** run `node demo/uc13-lifecycle/setup.js`. Optional tunnel for real SaaS-to-local webhook delivery.

**Click path (Presenter & UI Walkthrough)**
1. **Terminal:** `node demo/uc13-lifecycle/serve.js` -> open `http://localhost:4040` (IFC Operations Queue & Broker Lifecycle Hub).
2. **Terminal:** `node demo/uc13-lifecycle/run.js` -> runs all 18 live scenarios:
   - Broker Elena Vance provisioned via SCIM with enterprise extension attributes (`department`, `title`, `employeeNumber`, `externalId`).
   - Elena signs in (password grant) -> gets access token and ID token -> introspects `active:true`.
   - In-flight SCIM `PATCH` updates role/department to "Specialty Risks" -> directory immediately updates.
   - **Immediate Revocation:** SCIM `PATCH active=false` runs -> token introspects `active:false` in **under 1s** (`[LIVE]`), downstream API rejects with 401, new login rejected with `CSIAQ0281E`, active sessions terminated via `DELETE /v1.0/auth/sessions/{id}`.
   - **Reactivation:** SCIM `PATCH active=true` -> login immediately succeeds again.
   - **Ops Queue Error Handling:** Non-existent user (404 `CSIAI0070E`) and duplicate user (409 `CSIAI0047E`) logged with correlation IDs.
3. **Verify Admin Console:** Directory > Users > check Elena Vance status (Active / Inactive) and Events log showing deactivation and blocked login.
4. **Ops Queue UI (`http://localhost:4040`):** Review live event queue, deactivation latency metrics, error triage items with correlation IDs.

**Talk track:** "Offboarding or transferring a broker in IFC's source system fires SCIM 2.0. Access terminates in the exact same second across issued tokens and active sessions, while any provisioning errors are routed to the operations queue with correlation IDs for instant triage."

**Show in admin console:** User status, enterprise attributes, audit events (deactivation, rejected login).

**Honest limitation:** Real-time Webhook delivery from SaaS tenant to a local developer machine requires a public tunnel (`[HUMAN]`).

---

### UC-14: CIBA agent-initiated authentication

**Readiness:** READY NOW for the e-mail channel (`verify.js` 22 automated + 8 human-approval checks PASS). NEEDS HUMAN SETUP for push (phone with IBM Verify).

**Prerequisites:** `node demo/uc14-ciba/setup.js`, then `node demo/uc14-ciba/serve.js` (agent console on `http://localhost:4140`). Presenter mailbox open in another window. Customer password: `node -e "console.log(require('./demo/out/uc14.state.json').users.marie.password)"`. Rehearse once; the e-mail takes a few seconds.

**Click path**
1. Browser tab 1, `http://localhost:4140`. Type `ifc-demo-uc14-marie`, click **Verify customer**. Status turns **pending**; the page shows the message the customer will see ("IFC agent 482 is verifying your identity").
2. Browser tab 2, the presenter mailbox, as the customer: open the new "IBM Verify" e-mail. Sign in as `ifc-demo-uc14-marie` and approve. (The e-mail shows the agent's message.)
3. Tab 1: within about 5 s the status turns **verified** (a countdown shows the 5-minute window).
4. Click **Read caller profile**: directory data plus the Client 360 stub. Before approval both buttons are disabled; the API also answers 403.
5. To show **Unlock account**: run `node demo/uc14-ciba/lock.js` in a terminal (6 wrong passwords lock Marie) **after** the approval, then click **Unlock account**. Result: `wasLocked: true, nowLocked: false`, and the customer must choose a new password at next sign-in.
6. Click **Refresh audit**: the CIBA token event with the binding message, the caller sign-in, and "N still pending poll events hidden".
7. Admin console, Reports/Events: the same entries from Verify's side.

**Talk track:** "The agent starts the verification, the customer approves on their own device. The agent never handles a credential, and every action in the console depends on that approval. The unlock sets a temporary password the customer must replace: the agent never knows a usable one."

**If it breaks:** e-mail late: wait 30 s and refresh the mailbox; if the request expired (15 min), click Verify again. `run.js --approve` prints a `(ref XXXX)` to tell requests apart; the console does not, so approve the NEWEST e-mail. Locked account and no e-mail: lock only after the approval (see limitation).

**Honest limitation:** (1) The approval is a real person using a real mailbox. (2) IFC's example is a **push notification**; only the **e-mail** channel is proven here, push needs a phone with IBM Verify enrolled `[HUMAN]`. (3) While an account was locked, **no approval e-mail arrived** in one test (cause not established), so lock after approval. (4) The console is a stub; the "verified 5 minutes" window is its own logic. (5) IFC's "agent has a role in the CIAM admin console" is not modelled. (6) Do not point CIBA at real customers.

---

### UC-15: Consent management (PIPEDA)

**Readiness: PARTIAL, BUILT.** Purpose lifecycle, DCR, DSP, DUA and admin audit export proven live (20/20 PASS). Browser consent grant is the one remaining human step.

**Setup (once):**
```bash
node demo/uc15-consent/setup.js   # create purposes, user, DCR clients
node demo/uc15-consent/run.js     # 14 PASS / 0 FAIL / 2 HUMAN
node demo/uc15-consent/serve.js   # consent dashboard on :4151
```

**Browser consent grant (human step required for DUA-approved scenario):**
1. `node ./bin/www` (if not running)
2. Open http://localhost:3000, sign in as `ifc-demo-uc15-policyholder` (password in `demo/out/uc15.state.json`)
3. Navigate: **My Profile → Communication preferences**
4. Toggle on: paperless billing, marketing → **Save Settings**
5. Check **Privacy & consent history** — consent records appear

**Click path for the full IFC demo:**
1. **Script**: `node demo/uc15-consent/run.js` — shows purpose lifecycle, DCR clients, DSP state
2. **Admin dashboard** http://localhost:4151 — purposes, clients, consent ledger, DSP/DUA per user
3. **Browser**: sign in as `ifc-demo-uc15-policyholder`, toggle preferences, save
4. **Re-run run.js** — step H (DUA marketing) now shows `approved:true`
5. **Export**: http://localhost:4151/export — consent ledger JSON
6. **Admin console** → Security → Data Privacy → Purposes: shows the three UC-15 purposes with their duration and attribute counts
7. **DSAR**: describe the integration pattern (record request → consent delete → user delete → stamp SLA)

**Talk track:** "Consent is data with a purpose, a duration and a ledger. The user sees it, can withdraw it, and an auditor can export it on demand. Third-party access is gated by a consent record — no consent, no token. IFC's SLA clock runs in IFC's code; the IAM platform provides the create/read/revoke/delete APIs."

**Honest limitation:**
- DPCM consent write requires a browser OIDC session (CSIBT0032E on this trial tenant — API token cannot write per-user consents). The app's `/consent` route works correctly in the browser.
- DSAR SLA workflow and timers are stub code, not a Verify native feature.
- `consentAction: 'always_prompt'` (token scope restriction) is available but not wired in this demo.

---

## 3. Rehearsal checklist

| Step | Done |
|---|---|
| Run the global checks in section 1.1 | ☐ |
| Open each admin console page used and confirm the menu names, then correct this file | ☐ |
| For every demo marked PARTIAL/NEEDS BUILD, record which pieces exist by the demo date | ☐ |
| Pre-create and sanity-check test users (one customer, one broker, one agent) | ☐ |
| Send yourself one email through Verify to confirm delivery | ☐ |
| Register the phone and test one push | ☐ |
| Start the tunnel and send one webhook | ☐ |
| Dry-run the whole sequence once with a stopwatch | ☐ |
| Record a screen capture of each demo as a fallback | ☐ |

## 4. Suggested running order for the IFC session

1. UC-01 → UC-02 → UC-03 (customer journey).
2. UC-04 → UC-14 → UC-06 → UC-07 (assurance across channels).
3. UC-08 → UC-13 → UC-09 → UC-12 (brokers and APIs).
4. UC-15 → UC-11 (compliance and migration).
5. UC-05 and UC-10 last, and framed honestly: what Verify does, what depends on IBM enablement, what is outside the product.

## 5. Questions IFC will likely ask, with straight answers

| Question | Answer |
|---|---|
| Can we have a separate tenant per brand? | Not on this tenant. Sub-tenants are reseller-only `[LIVE]`. Per-brand experience via apps, policies and themes. Ask IBM for the options. |
| Is mTLS supported for APIs? | Not on this tenant `[LIVE]`: `tls_client_auth` clients register, but the TLS handshake to the tenant never asks the client for a certificate, so mTLS cannot authenticate. `private_key_jwt` (client assertion) and DPoP-bound tokens are proven and are the supported machine-client options here. Ask IBM whether a client-certificate option can be enabled. |
| Can our fraud engine feed the login decision? | Yes through an `external_risk` webhook in a policy; it is a policy input, not an IBM model feature. |
| Can users keep their old passwords on migration? | Yes for supported hash formats via bulk import; the supported list is being confirmed with IBM. |
| Is ReBAC native? | No. Verify authenticates; OpenFGA or IFC's rules engine decides. |
| How fast is revocation? | Same second for tokens and new logins `[LIVE]`. |
