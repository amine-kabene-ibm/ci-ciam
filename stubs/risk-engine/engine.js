'use strict';
// STUB: IFC risk and fraud engine (UC-05). The part Verify does NOT do on this trial [LIVE]: score sign-in activity, keep the source signals,
// accept IFC's own fraud signals, and decide. It reads Verify's real-time authentication events (notification webhook, or the events API as a
// fallback) and ACTS through Verify controls that are proven on the tenant: group membership (step-up / deny rules), the IP deny list of the
// access policy, and nothing else. There is NO Verify risk engine behind the score: it is a handful of explicit, deterministic rules [INFER].
//
// Subjects are users and IPs. Every change of level or action creates a DECISION record with the reasons and the source signals, which is the
// "admin view of a specific risk decision and its source signals" asked for in the RFP.
const LEVELS = [['high', 60], ['medium', 30], ['low', 0]];
const levelOf = (score) => LEVELS.find(([, min]) => score >= min)[0];

const DEFAULTS = {
  windowMs: 90000,            // sliding window for the failure counters
  userFails: 3,               // failures on one account -> medium (step-up)
  userFailsHigh: 5,           // the tenant locks the account at the 5th wrong password [LIVE]
  ipUsers: 4,                 // distinct accounts failing from one IP -> credential stuffing
  ipFails: 10,                // failures from one IP, whatever the accounts
  distIps: 4,                 // distinct IPs failing against ONE account -> distributed attack
  automationUa: /axios|curl|python|requests|httpclient|go-http|java\/|bot|headless|scrapy/i,
  weights: { USER_FAILS: 35, USER_FAILS_HIGH: 65, IP_MANY_USERS: 65, IP_FAIL_RATE: 40, DISTRIBUTED_USER: 60, UA_AUTOMATION: 10 },
  signalTtlMs: 15 * 60 * 1000,
  watchPrefix: '',            // demo only: ignore events of users that do not start with this prefix (the tenant is shared with other demos)
};

const lc = (s) => String(s || '').toLowerCase();

// Verify event (webhook delivery or events API item; same shape [LIVE]) -> flat record.
function normalise(raw, receivedAt) {
  const d = raw.data || {}; const g = raw.geoip || {};
  const subtype = d.subtype || '';
  return {
    id: raw.id || `${raw.time}-${d.username}`, t: receivedAt || Number(raw.time) || Date.now(), eventTime: Number(raw.time) || null,
    ip: d.origin || g.ip || '', ua: d.devicetype || '', user: lc(d.username), ok: d.result === 'success', subtype,
    cause: (d.cause || '').slice(0, 120), country: g.country_iso_code || '', city: g.city_name || '', org: g.as_org || '',
  };
}

function createRiskEngine({ cfg = {}, enforcer, now = Date.now } = {}) {
  const C = { ...DEFAULTS, ...cfg, weights: { ...DEFAULTS.weights, ...(cfg.weights || {}) } };
  let events = []; let signals = []; let decisions = []; const subjects = new Map(); let seq = 0; let chain = Promise.resolve();
  const seen = new Set();
  const key = (kind, subject) => `${kind}:${lc(subject)}`;
  const inWin = (e, t) => e.t >= t - C.windowMs && e.t <= t + 1000;
  const highIps = () => new Set([...subjects.entries()].filter(([k, s]) => k.startsWith('ip:') && s.level === 'high').map(([k]) => k.slice(3)));
  const activeSignals = (kind, subject, t) => signals.filter((s) => s.kind === kind && lc(s.subject) === lc(subject) && !s.released && t - s.at < s.ttlMs);

  // ---- the rules: pure functions of the signals, testable with synthetic events ----
  function assess(kind, subject, t = now()) {
    const reasons = []; const src = [];
    const w = C.weights; const add = (code, label, weight, evidence) => reasons.push({ code, label, weight, evidence });
    const skip = highIps();
    if (kind === 'user') {
      const fails = events.filter((e) => e.user === lc(subject) && !e.ok && inWin(e, t) && !skip.has(e.ip));
      src.push(...fails);
      if (fails.length >= C.userFailsHigh) add('USER_FAILS_HIGH', 'many wrong passwords on one account', w.USER_FAILS_HIGH, `${fails.length} failures in ${C.windowMs / 1000} s`);
      else if (fails.length >= C.userFails) add('USER_FAILS', 'repeated wrong passwords on one account', w.USER_FAILS, `${fails.length} failures in ${C.windowMs / 1000} s`);
      const ips = new Set(fails.map((e) => e.ip));
      if (ips.size >= C.distIps) add('DISTRIBUTED_USER', 'one account attacked from many IP addresses', w.DISTRIBUTED_USER, `${ips.size} distinct IPs`);
      if (fails.length >= C.userFails && fails.some((e) => C.automationUa.test(e.ua))) add('UA_AUTOMATION', 'automation-style client (User-Agent)', w.UA_AUTOMATION, [...new Set(fails.map((e) => e.ua))].join(', ').slice(0, 80));
    } else {
      const fails = events.filter((e) => e.ip === subject && !e.ok && inWin(e, t));
      src.push(...fails);
      const users = new Set(fails.map((e) => e.user));
      if (users.size >= C.ipUsers) add('IP_MANY_USERS', 'credential stuffing: one IP failing against many accounts', w.IP_MANY_USERS, `${users.size} distinct accounts, ${fails.length} failures`);
      if (fails.length >= C.ipFails) add('IP_FAIL_RATE', 'very high failure rate from one IP', w.IP_FAIL_RATE, `${fails.length} failures in ${C.windowMs / 1000} s`);
      if (fails.length >= C.userFails + 1 && fails.some((e) => C.automationUa.test(e.ua))) add('UA_AUTOMATION', 'automation-style client (User-Agent)', w.UA_AUTOMATION, [...new Set(fails.map((e) => e.ua))].join(', ').slice(0, 80));
    }
    const ifc = activeSignals(kind, subject, t);
    for (const s of ifc) add(`IFC_${s.type.toUpperCase().replace(/[^A-Z0-9]+/g, '_')}`, `IFC signal: ${s.note || s.type}`, s.weight, `source=${s.source}`);
    const score = Math.min(100, reasons.reduce((a, r) => a + r.weight, 0));
    return { score, level: levelOf(score), reasons, events: src, ifc };
  }

  const actionFor = (kind, level) => (kind === 'ip' ? (level === 'high' ? 'block_ip' : 'none') : level === 'high' ? 'deny_user' : level === 'medium' ? 'step_up' : 'none');
  const brief = (e) => ({ id: e.id, time: new Date(e.t).toISOString(), user: e.user, ip: e.ip, ua: e.ua.slice(0, 60), result: e.ok ? 'success' : 'failure', country: e.country, city: e.city, asOrg: e.org, cause: e.cause });

  async function evaluate(kind, subject, trigger) {
    const t = now(); const a = assess(kind, subject, t); const k = key(kind, subject);
    const st = subjects.get(k) || { kind, subject: lc(subject), level: 'low', action: 'none', score: 0 };
    const action = actionFor(kind, a.level);
    const changed = action !== st.action;
    st.level = a.level; st.score = a.score; st.reasons = a.reasons; subjects.set(k, st);
    if (!changed) return null;
    const rec = { id: `D-${String(++seq).padStart(4, '0')}`, at: new Date(t).toISOString(), kind, subject: lc(subject), score: a.score, level: a.level, action, previousAction: st.action, reasons: a.reasons, sourceSignals: [...a.events.slice(-20).map(brief), ...a.ifc.map((s) => ({ ifcSignal: s.type, weight: s.weight, source: s.source, note: s.note, at: new Date(s.at).toISOString() }))], trigger };
    const firstAt = a.events.length ? Math.min(...a.events.map((e) => e.t)) : t;
    const t0 = Date.now();
    rec.enforcement = { applied: false };
    if (enforcer) {
      try {
        if (st.action !== 'none') await enforcer.undo(kind, lc(subject), st.action);
        if (action !== 'none') rec.enforcement = { applied: true, ...(await enforcer.apply(kind, lc(subject), action)) };
        else rec.enforcement = { applied: true, released: true };
      } catch (e) { rec.enforcement = { applied: false, error: String(e.message || e).slice(0, 200) }; }
    }
    rec.timings = { firstSignalToDecisionMs: t - firstAt, enforcementMs: Date.now() - t0 };
    st.action = rec.enforcement.error ? st.action : action; st.decisionId = rec.id;
    decisions.push(rec);
    return rec;
  }

  const queue = (fn) => { const p = chain.then(fn); chain = p.catch(() => {}); return p; };
  const watched = (u) => !C.watchPrefix || lc(u).startsWith(lc(C.watchPrefix));

  // Ingest one Verify authentication event. Returns the decisions it caused (usually none).
  function ingest(raw, { receivedAt } = {}) {
    return queue(async () => {
      if (!raw || raw.event_type !== 'authentication') return { ignored: 'not an authentication event', decisions: [] };
      const e = normalise(raw, receivedAt || now());
      if (!e.user || !watched(e.user)) return { ignored: 'not a watched user', decisions: [] };
      if (seen.has(e.id)) return { ignored: 'duplicate', decisions: [] };
      seen.add(e.id); events.push(e); if (events.length > 2000) events = events.slice(-1500);
      const out = [];
      const ipRec = e.ip ? await evaluate('ip', e.ip, e.id) : null; if (ipRec) out.push(ipRec);
      // the failures of a user that came from an IP now judged "high" no longer count against the (victim) account
      const related = new Set([e.user, ...events.filter((x) => x.ip === e.ip && inWin(x, now())).map((x) => x.user)]);
      for (const u of related) { const r = await evaluate('user', u, e.id); if (r) out.push(r); }
      if (e.ok && !out.length && (subjects.get(key('user', e.user)) || { level: 'low' }).level === 'low' && (subjects.get(key('ip', e.ip)) || { level: 'low' }).level !== 'high') {
        const a = assess('user', e.user);
        const rec = { id: `D-${String(++seq).padStart(4, '0')}`, at: new Date(now()).toISOString(), kind: 'user', subject: e.user, score: a.score, level: a.level, action: 'allow', reasons: a.reasons, sourceSignals: [brief(e)], trigger: e.id, enforcement: { applied: false }, timings: { firstSignalToDecisionMs: 0, enforcementMs: 0 } };
        decisions.push(rec); out.push(rec);
      }
      return { decisions: out };
    });
  }

  // IFC's own fraud signal (claims fraud list, SIU referral, device blacklist, threat-intel IP...). kind: 'user' | 'ip'.
  function signal({ kind, subject, type, weight = 70, source = 'ifc', note = '', ttlMs }) {
    return queue(async () => {
      if (!['user', 'ip'].includes(kind) || !subject || !type) throw new Error('signal needs kind (user|ip), subject and type');
      const s = { kind, subject: lc(subject), type: String(type).slice(0, 40), weight: Math.max(0, Math.min(100, Number(weight) || 0)), source, note: String(note).slice(0, 120), at: now(), ttlMs: ttlMs || C.signalTtlMs };
      signals.push(s);
      const rec = await evaluate(kind, subject, `signal:${s.type}`);
      return { signal: s, decision: rec };
    });
  }

  // Re-evaluate every judged subject: scores fall as events leave the window, signals expire; the enforcement is lifted when the level drops.
  function sweep() {
    return queue(async () => {
      const out = [];
      for (const st of [...subjects.values()]) { if (st.action === 'none') continue; const r = await evaluate(st.kind, st.subject, 'sweep'); if (r) out.push(r); }
      return out;
    });
  }

  // Analyst action: drop the IFC signals and the recent failures of a subject, then lift the enforcement.
  function release(kind, subject, by = 'analyst') {
    return queue(async () => {
      for (const s of signals) if (s.kind === kind && s.subject === lc(subject)) s.released = true;
      events = events.filter((e) => !(kind === 'user' ? e.user === lc(subject) : e.ip === subject) || e.ok);
      const r = await evaluate(kind, subject, `release by ${by}`);
      return r;
    });
  }

  // Demo control: forget everything and lift all enforcement.
  function reset() {
    return queue(async () => {
      const out = [];
      for (const st of [...subjects.values()]) if (st.action !== 'none') { try { await enforcer.undo(st.kind, st.subject, st.action); } catch (e) { out.push(String(e.message)); } }
      events = []; signals = []; subjects.clear(); seen.clear();
      return { errors: out };
    });
  }

  return {
    ingest, signal, sweep, release, reset, assess, config: C,
    decisions: () => decisions.slice().reverse(), decision: (id) => decisions.find((d) => d.id === id) || null,
    state: () => ({ subjects: [...subjects.values()].filter((s) => s.action !== 'none' || s.level !== 'low').map((s) => ({ kind: s.kind, subject: s.subject, level: s.level, score: s.score, action: s.action, decisionId: s.decisionId })), eventsKept: events.length, signals: signals.filter((s) => !s.released).length }),
    recentEvents: (n = 30) => events.slice(-n).reverse().map(brief),
    drain: () => chain,
  };
}

module.exports = { createRiskEngine, normalise, levelOf, DEFAULTS };
