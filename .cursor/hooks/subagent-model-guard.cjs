#!/usr/bin/env node
// Hook Cursor subagentStart (copié dans <projet>/.cursor/hooks/ par sync-cursor.cjs) :
// bloque un rôle qui démarrerait sur un modèle hors de son niveau, et note chaque démarrage
// dans .cursor/logs/usage.jsonl. Les tokens ne sont visibles que dans https://cursor.com/dashboard/usage.
// Ici, lib-agents.cjs voit .cursor/ comme racine : rôles dans .cursor/agents/, niveaux dans .cursor/config/.
const fs = require('fs');
const path = require('path');
const { readAgent, readTiers, tierOf, tierAccepts, acceptedList, readStdin } = require('./lib-agents.cjs');

const root = path.resolve(__dirname, '..', '..');
const input = readStdin();
const role = input.subagent_type || input.subagent_name || '';
const actual = input.subagent_model || '';
const agent = readAgent(role, [path.join(root, '.cursor', 'agents')]);
let tiers = null;
try {
  tiers = readTiers(root);
} catch {
  tiers = null;
}
const tier = agent && tiers ? tierOf(agent.model, tiers) : null;
const verdict = tier ? tierAccepts(tier, actual, tiers) : { ok: true, equivalent: false };

try {
  const dir = path.join(root, '.cursor', 'logs');
  fs.mkdirSync(dir, { recursive: true });
  fs.appendFileSync(path.join(dir, 'usage.jsonl'), JSON.stringify({
    date: new Date().toISOString(),
    agent: role,
    niveau: tier ? tier.name : null,
    attendu: tier ? tier.cursor : null,
    modele: actual || null,
    equivalent: verdict.equivalent,
    respecte: verdict.ok,
  }) + '\n');
} catch {
  // Le journal est un bonus : on n'échoue jamais pour lui.
}

if (!verdict.ok) {
  process.stderr.write(`Le rôle « ${role} » est du niveau « ${tier.name} » et démarre sur « ${actual} »` +
    `${verdict.reason ? ` (${verdict.reason})` : ''}. Modèles acceptés : ${acceptedList(tier)}. ` +
    `Choisis l'un d'eux dans Cursor, ou attends que le modèle par défaut soit de nouveau disponible.\n`);
  process.exit(2);
}
if (verdict.equivalent) {
  process.stderr.write(`Rôle « ${role} » : équivalent « ${actual} » utilisé à la place de « ${tier.cursor} ». ` +
    `Note la bascule dans le compte rendu.\n`);
}
