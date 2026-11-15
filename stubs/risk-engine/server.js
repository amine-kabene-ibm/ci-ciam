'use strict';
// STUB: IFC risk and fraud engine (UC-05), HTTP side. Port 4060 by default.
//   POST /events          Verify notification webhook target (HTTP basic auth). Body = one Verify event (authentication).
//   POST /signal          IFC's own fraud signal: {kind:'user'|'ip', subject, type, weight?, note?, source?}
//   POST /release         analyst: {kind, subject}   lifts the enforcement
//   POST /reset           demo: forget everything and lift all enforcement
//   POST /sweep           re-score everything now (scores fall as events leave the window)
//   GET  /decisions       the decision log (newest first);  GET /decisions/:id  one decision with its reasons and SOURCE SIGNALS
//   GET  /state           who is currently stepped up / denied / blocked
//   POST /risk            probe target for the policy "webhooks" condition (UC-05 run.js records whether Verify ever calls it)
// GET / is the admin page. All scoring logic is in engine.js, all Verify calls in enforcer.js.
const express = require('express');
const http = require('http');
const crypto = require('crypto');

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>IFC - Risk and fraud engine</title>
<style>
body{font-family:-apple-system,"Segoe UI",system-ui,sans-serif;margin:0;background:#f4f4f4;color:#161616}
header{background:#c60c30;color:#fff;padding:14px 24px;font-size:18px}header small{opacity:.85;margin-left:12px}
main{max-width:1100px;margin:20px auto;padding:0 16px;display:grid;grid-template-columns:1fr 1fr;gap:16px}
section{background:#fff;border:1px solid #e0e0e0;padding:16px}h2{margin:0 0 10px;font-size:15px}.wide{grid-column:1 / span 2}
input,select{padding:7px;border:1px solid #8d8d8d;font-size:13px}button{padding:7px 12px;background:#0f62fe;color:#fff;border:0;font-size:13px;cursor:pointer;margin:2px 0}button.alt{background:#393939}
table{border-collapse:collapse;width:100%;font-size:12px}td,th{border-bottom:1px solid #e0e0e0;padding:4px;text-align:left}tr.c{cursor:pointer}tr.c:hover{background:#edf5ff}
.b{display:inline-block;padding:2px 9px;border-radius:10px;color:#fff;font-size:12px}.low,.allow{background:#198038}.medium{background:#b28600}.high{background:#da1e28}
pre{background:#f4f4f4;padding:8px;overflow:auto;font-size:12px;white-space:pre-wrap;margin:6px 0 0}.muted{color:#6f6f6f;font-size:12px}
</style></head><body>
<header>IFC <small>Risk and fraud engine - admin view (UC-05 demo stub; acts on IBM Verify through groups and the policy IP deny list)</small></header>
<main>
<section><h2>1. Who is under a control right now</h2><div id="st" class="muted">-</div>
<button class="alt" onclick="load()">Refresh</button> <button class="alt" onclick="sw()">Re-score now</button></section>
<section><h2>2. Feed an IFC fraud signal</h2>
<select id="k"><option>user</option><option>ip</option></select> <input id="s" placeholder="user name or IP"> <input id="t" placeholder="type (siu_referral)" value="siu_referral" size="14"> <input id="w" value="70" size="3">
<button onclick="sig()">Send signal</button><p class="muted">IFC's proprietary fraud list, SIU referral, device blacklist, threat-intel IP... The weight adds to the score like any built-in rule.</p><pre id="so">-</pre></section>
<section class="wide"><h2>3. Risk decisions (click one for the reasons and the source signals)</h2><div id="dec"></div></section>
<section class="wide"><h2>4. Decision detail</h2><pre id="det">Select a decision.</pre></section>
</main><script>
const $=i=>document.getElementById(i);
async function j(p,o){const r=await fetch(p,o);return {s:r.status,d:await r.json()}}
async function load(){const s=await j('/state');$('st').innerHTML=s.d.subjects.length?'<table><tr><th>type</th><th>subject</th><th>level</th><th>score</th><th>control</th><th>decision</th></tr>'+s.d.subjects.map(x=>'<tr><td>'+x.kind+'</td><td>'+x.subject+'</td><td><span class="b '+x.level+'">'+x.level+'</span></td><td>'+x.score+'</td><td>'+x.action+'</td><td>'+(x.decisionId||'')+'</td></tr>').join('')+'</table>':'Nobody. All sign-ins are allowed with the normal policy.';
 const d=await j('/decisions');$('dec').innerHTML='<table><tr><th>id</th><th>time (UTC)</th><th>subject</th><th>level</th><th>score</th><th>control</th><th>reasons</th></tr>'+d.d.decisions.slice(0,40).map(x=>'<tr class="c" onclick="show(\\''+x.id+'\\')"><td>'+x.id+'</td><td>'+x.at.slice(11,19)+'</td><td>'+x.kind+' '+x.subject+'</td><td><span class="b '+(x.action==='allow'?'allow':x.level)+'">'+x.level+'</span></td><td>'+x.score+'</td><td>'+x.action+'</td><td>'+x.reasons.map(r=>r.code).join(', ')+'</td></tr>').join('')+'</table>'}
async function show(id){const r=await j('/decisions/'+id);$('det').textContent=JSON.stringify(r.d,null,2)}
async function sig(){const r=await j('/signal',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind:$('k').value,subject:$('s').value,type:$('t').value,weight:Number($('w').value),source:'admin page'})});$('so').textContent=JSON.stringify(r.d,null,2);load()}
async function sw(){await j('/sweep',{method:'POST'});load()}
load();setInterval(load,4000);
</script></body></html>`;

function buildApp({ engine, webhookAuth, onEvent }) {
  const app = express();
  app.use(express.json({ limit: '1mb' }));
  const hits = { events: 0, risk: 0, riskBodies: [] };
  const authed = (req) => {
    if (!webhookAuth) return true;
    const h = req.headers.authorization || '';
    const want = `Basic ${Buffer.from(`${webhookAuth.username}:${webhookAuth.password}`).toString('base64')}`;
    return h.length === want.length && crypto.timingSafeEqual(Buffer.from(h), Buffer.from(want));
  };
  app.get('/', (q, r) => r.type('html').send(PAGE));
  app.get('/health', (q, r) => r.json({ ok: true }));
  app.post('/events', async (req, res) => {
    if (!authed(req)) return res.status(401).json({ error: 'unauthorized' });
    hits.events++;
    const out = await engine.ingest(req.body, { receivedAt: Date.now() }).catch((e) => ({ error: e.message, decisions: [] }));
    if (onEvent) onEvent(req.body, out);
    res.json({ received: true, decisions: (out.decisions || []).map((d) => d.id) });
  });
  app.post('/signal', async (req, res) => {
    try { res.json(await engine.signal(req.body || {})); } catch (e) { res.status(400).json({ error: e.message }); }
  });
  app.post('/release', async (req, res) => res.json({ decision: await engine.release((req.body || {}).kind, String((req.body || {}).subject || ''), 'admin') }));
  app.post('/sweep', async (q, r) => r.json({ decisions: await engine.sweep() }));
  app.post('/reset', async (q, r) => r.json(await engine.reset()));
  app.get('/decisions', (q, r) => r.json({ decisions: engine.decisions() }));
  app.get('/decisions/:id', (q, r) => { const d = engine.decision(q.params.id); return d ? r.json(d) : r.status(404).json({ error: 'unknown decision' }); });
  app.get('/state', (q, r) => r.json({ ...engine.state(), hits: { events: hits.events, risk: hits.risk } }));
  app.get('/events/recent', (q, r) => r.json({ events: engine.recentEvents(50) }));
  app.post('/risk', (req, res) => { hits.risk++; hits.riskBodies.push(JSON.stringify(req.body || {}).slice(0, 500)); res.json({ risk: 'low' }); });
  app.hits = hits;
  return app;
}

function startServer(port, opts) {
  const app = buildApp(opts);
  return new Promise((resolve, reject) => {
    const server = http.createServer(app).listen(port, '127.0.0.1', () => resolve({ server, app, hits: app.hits, url: `http://localhost:${port}` }));
    server.on('error', reject);
  });
}

module.exports = { startServer, buildApp };
