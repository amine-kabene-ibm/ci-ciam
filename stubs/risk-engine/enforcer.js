'use strict';
// UC-05 enforcement: how the IFC risk engine ACTS on IBM Verify. Only controls that are proven on the tenant [LIVE]:
//   step_up    -> the user joins group <P>step-up; the sign-in policy has a rule "group step-up -> ACTION_MFA_ALWAYS (authenticator app)"
//   deny_user  -> the user joins group <P>deny;     the sign-in policy has a rule "group deny    -> ACTION_DENY"
//   block_ip   -> the IP joins the ipAddress MATCH deny rule of the policy (the policy is re-saved: effective at once)
// Group membership and the policy PUT take effect on the next sign-in without delay [LIVE]. Reverse operations are `undo`.
const { api } = require('../../demo/lib/verify');
const idem = require('../../demo/lib/idempotent');

const PATCH = 'urn:ietf:params:scim:api:messages:2.0:PatchOp';

function policyRules({ stepUpGroup, denyGroup, blockedIps }) {
  const grp = (g) => [{ type: 'subjectAttributes', attributes: [{ name: 'groupIds', opCode: 'IN', values: [g] }] }];
  const rules = [];
  if (blockedIps.length) rules.push({ name: 'risk: blocked IP addresses', action: 'ACTION_DENY', conditions: [{ type: 'ipAddress', opCode: 'MATCH', values: blockedIps }] });
  rules.push({ name: 'risk: high (deny)', action: 'ACTION_DENY', conditions: grp(denyGroup) });
  rules.push({ name: 'risk: medium (step-up, authenticator app)', action: 'ACTION_MFA_ALWAYS', authnMethods: ['totp'], conditions: grp(stepUpGroup) });
  rules.push({ name: 'risk: low (allow)', action: 'ACTION_ALLOW', authnMethods: ['totp'], conditions: [] });
  return rules;
}

function createEnforcer({ policyName, stepUpGroup, denyGroup, resolveUser }) {
  const blocked = new Set(); const ids = new Map(); const groupIdOf = {};
  // Policy reads are eventually consistent [LIVE 2026-11-15]: a GET right after a PUT can return the old rules for a few seconds, so ensurePolicy's
  // drift check (GET) must not decide whether to write. The first call finds/creates the policy, every later call PUTs the full rule set.
  let base = null;
  const sync = async () => {
    const rules = policyRules({ stepUpGroup, denyGroup, blockedIps: [...blocked] });
    const description = 'UC-05: risk-aware sign-in (maintained by the IFC risk engine stub)';
    if (!base) {
      const r = await idem.ensurePolicy(policyName, description, rules);
      const g = await api('GET', `/v5.0/policyvault/accesspolicy/${r.id}`);
      base = { id: r.id, body: g.data };
    }
    const wanted = rules.map((x) => ({ alwaysRun: false, firstFactor: false, name: x.name, conditions: x.conditions || [], result: { action: x.action, authnMethods: x.authnMethods || ['totp'], serverSideActions: [] } }));
    const u = await api('PUT', `/v5.0/policyvault/accesspolicy/${base.id}`, { body: { ...base.body, description, rules: wanted }, quiet: true });
    if (u.status !== 200 && u.status !== 201) throw new Error(`update policy ${policyName}: HTTP ${u.status} cid=${u.cid}`);
    return { id: base.id };
  };
  const gid = async (name) => (groupIdOf[name] = groupIdOf[name] || (await idem.ensureGroup(name)).group.id);
  const uid = async (userName) => {
    if (!ids.has(userName)) { const u = await resolveUser(userName); if (!u) throw new Error(`unknown user ${userName}`); ids.set(userName, u.id); }
    return ids.get(userName);
  };
  const member = async (group, userName, on) => {
    const g = await gid(group); const u = await uid(userName);
    if (on) return idem.ensureGroupMember(g, u);
    const r = await api('PATCH', `/v2.0/Groups/${g}`, { body: { schemas: [PATCH], Operations: [{ op: 'remove', path: `members[value eq "${u}"]` }] }, quiet: true });
    if (r.status !== 204 && r.status !== 200) throw new Error(`remove ${userName} from ${group}: HTTP ${r.status}`);
    return { removed: true };
  };
  return {
    blocked: () => [...blocked],
    async apply(kind, subject, action) {
      const t0 = Date.now();
      if (action === 'step_up') await member(stepUpGroup, subject, true);
      else if (action === 'deny_user') await member(denyGroup, subject, true);
      else if (action === 'block_ip') { blocked.add(subject); await sync(); }
      return { via: action === 'block_ip' ? 'policy ipAddress deny rule' : `group ${action === 'step_up' ? stepUpGroup : denyGroup}`, ms: Date.now() - t0 };
    },
    async undo(kind, subject, action) {
      if (action === 'step_up') await member(stepUpGroup, subject, false);
      else if (action === 'deny_user') await member(denyGroup, subject, false);
      else if (action === 'block_ip') { blocked.delete(subject); await sync(); }
    },
    sync,
  };
}

module.exports = { createEnforcer, policyRules };
