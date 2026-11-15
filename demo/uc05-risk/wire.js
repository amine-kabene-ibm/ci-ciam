'use strict';
// UC-05 wiring shared by run.js and serve.js: starts the risk engine stub, opens a public tunnel (ssh, localhost.run), creates the Verify
// notification webhook that sends every authentication event to the engine in real time, and falls back to polling the events API
// (12 to 40 s lag [LIVE]) when no tunnel can be opened.
const crypto = require('crypto');
const { api, BASE } = require('../lib/verify');
const idem = require('../lib/idempotent');
const { createRiskEngine } = require('../../stubs/risk-engine/engine');
const { createEnforcer } = require('../../stubs/risk-engine/enforcer');
const { startServer } = require('../../stubs/risk-engine/server');
const { openTunnel } = require('../../stubs/sms-gateway/tunnel');
const c = require('./common');

async function startRisk({ port = c.PORT, cfg = {}, tunnel = true, log = () => {} } = {}) {
  const enforcer = createEnforcer({ policyName: c.POLICY, stepUpGroup: c.GROUP_STEPUP, denyGroup: c.GROUP_DENY, resolveUser: idem.findUser });
  const engine = createRiskEngine({ cfg: { watchPrefix: c.P, ...cfg }, enforcer });
  const webhookAuth = { username: 'verify', password: crypto.randomBytes(18).toString('base64url') };
  const srv = await startServer(port, { engine, webhookAuth });
  const out = { webhookAuth, engine, enforcer, srv, url: srv.url, mode: 'poll', tunnel: null, webhookId: null, closers: [() => srv.server.close()] };

  const t = tunnel ? await openTunnel(port) : null;
  if (t) {
    out.tunnel = t.url; out.closers.push(() => t.close());
    await idem.deleteWebhooksByPrefix(c.WEBHOOK);
    const w = await api('POST', '/config/v1.0/webhooks/', {
      quiet: true,
      body: {
        name: c.WEBHOOK, type: 'notification', purpose: ['notifications'], urls: [`${t.url}/events`], authentication: { type: 'basic', basic: webhookAuth },
        notification: { enabled: true, interests: [{ name: 'authentication', clauses: [{ operation: 'include', key: 'event_type', value: 'authentication' }] }] },
      },
    });
    if (w.status === 200 || w.status === 201) { out.mode = 'webhook'; out.webhookId = w.data.id; log(`webhook ${c.WEBHOOK} -> ${t.url}/events (HTTP ${w.status})`); }
    else log(`webhook creation failed: HTTP ${w.status} cid=${w.cid}; falling back to polling`);
  } else log('no tunnel (ssh to localhost.run failed): falling back to polling the events API');

  if (out.mode === 'poll') {
    const seen = new Set(); let from = Date.now() - 2000; let stop = false;
    const loop = async () => {
      while (!stop) {
        const to = Date.now();
        const r = await api('GET', '/v1.0/events', { query: { range_type: 'time', from, to, size: 500, sort_order: 'asc' }, quiet: true });
        const evs = (((r.data || {}).response || {}).events || {}).events || [];
        for (const e of evs) { if (!seen.has(e.id) && e.event_type === 'authentication') { seen.add(e.id); await engine.ingest(e, { receivedAt: Date.now() }); } }
        from = Math.max(from, to - 60000);
        await new Promise((res) => setTimeout(res, 5000));
      }
    };
    loop();
    out.closers.push(() => { stop = true; });
  }
  out.close = async () => {
    for (const f of out.closers) { try { f(); } catch (e) { /* ignore */ } }
    await idem.deleteWebhooksByPrefix(c.WEBHOOK).catch(() => {});
  };
  out.BASE = BASE;
  return out;
}

module.exports = { startRisk };
