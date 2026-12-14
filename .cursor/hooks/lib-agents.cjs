// Fonctions partagées par les hooks du plugin 8aria-nexus et par scripts/sync-cursor.cjs.
//
// Résolution des rôles et des niveaux de modèle, du plus prioritaire au moins prioritaire :
//   1. le projet : <projet>/.claude/agents/<rôle>.md et <projet>/.claude/model-tiers.json (surcharges locales) ;
//   2. le plugin : <plugin>/agents/<rôle>.md et <plugin>/config/model-tiers.json.
const fs = require('fs');
const path = require('path');

const PLUGIN_NAME = '8aria-nexus';
const PLUGIN_ROOT = process.env.CLAUDE_PLUGIN_ROOT || path.resolve(__dirname, '..');

function projectDir() {
  return process.env.CLAUDE_PROJECT_DIR || process.cwd();
}

// « 8aria-nexus:developpeur » → « developpeur ». Un autre préfixe de plugin n'est pas un rôle de ce plugin.
function roleName(value) {
  if (!value) return null;
  const parts = String(value).split(':');
  if (parts.length === 1) return parts[0];
  if (parts.length === 2 && parts[0] === PLUGIN_NAME) return parts[1];
  return null;
}

function parseHeader(content) {
  const match = content.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!match) return null;
  const header = {};
  for (const line of match[1].split(/\r?\n/)) {
    const m = line.match(/^(\w+):\s*(.*)$/);
    if (m) header[m[1]] = m[2].trim();
  }
  return header;
}

function agentDirs(root = projectDir()) {
  return [path.join(root, '.claude', 'agents'), path.join(PLUGIN_ROOT, 'agents')];
}

// Lit l'en-tête YAML simple (clé: valeur) d'un rôle, surcharge du projet d'abord.
function readAgent(value, dirs = agentDirs()) {
  const name = roleName(value);
  if (!name || !/^[a-z0-9-]+$/i.test(name)) return null;
  for (const dir of [].concat(dirs)) {
    const file = path.join(dir, `${name}.md`);
    if (fs.existsSync(file)) {
      const header = parseHeader(fs.readFileSync(file, 'utf8'));
      if (header) return { ...header, _file: file, _role: name };
    }
  }
  return null;
}

function readTiers(root = projectDir()) {
  for (const file of [path.join(root, '.claude', 'model-tiers.json'), path.join(PLUGIN_ROOT, 'config', 'model-tiers.json')]) {
    if (fs.existsSync(file)) return JSON.parse(fs.readFileSync(file, 'utf8'));
  }
  throw new Error('model-tiers.json introuvable (projet et plugin)');
}

// Niveau dont le modèle Claude Code (alias ou identifiant Cursor) est `model`, ou null.
function tierOf(model, tiers) {
  if (!model) return null;
  for (const [name, tier] of Object.entries(tiers.niveaux)) {
    if (model === tier.claude || model === tier.cursor) return { name, ...tier };
  }
  return null;
}

// Sépare « gemini-4-argon[effort=high] » en identifiant et options.
function parseModel(value) {
  const m = String(value).trim().match(/^([^[\s]+)(?:\[(.*)\])?$/);
  if (!m) return { id: String(value), options: {} };
  const options = {};
  for (const pair of (m[2] || '').split(',')) {
    const [k, v] = pair.split('=').map((s) => s && s.trim());
    if (k) options[k] = v;
  }
  return { id: m[1], options };
}

// Vrai si `actual` est le modèle par défaut du niveau (ou une autre version Claude de la même famille)
// ou un équivalent accepté. Les variantes « -fast » (prix doublé) sont refusées.
// Un effort indiqué doit être au moins celui demandé ; un effort absent n'est pas vérifiable.
function tierAccepts(tier, actual, tiers) {
  if (!tier || !actual) return { ok: true, equivalent: false };
  const { id, options } = parseModel(actual);
  const sameModel = (expected) => id === expected || (id.startsWith(`${expected}-`) && !/-fast$/.test(id));
  if (id === tier.claude || sameModel(tier.cursor) || sameModel(`claude-${tier.claude}`)) {
    return { ok: true, equivalent: false };
  }
  const order = tiers.effortOrdre || [];
  for (const eq of tier.equivalents || []) {
    if (!sameModel(eq.id)) continue;
    if (eq.effortMin && options.effort && order.indexOf(options.effort) < order.indexOf(eq.effortMin)) {
      return { ok: false, equivalent: true, reason: `effort ${options.effort} inférieur au minimum ${eq.effortMin}` };
    }
    return { ok: true, equivalent: true };
  }
  return { ok: false, equivalent: false };
}

// Liste lisible des modèles acceptés pour un niveau.
function acceptedList(tier) {
  return [tier.cursor, ...(tier.equivalents || []).map((e) => (e.effortMin ? `${e.id} (effort ≥ ${e.effortMin})` : e.id))].join(', ');
}

function readStdin() {
  try {
    return JSON.parse(fs.readFileSync(0, 'utf8') || '{}');
  } catch {
    return {};
  }
}

module.exports = {
  PLUGIN_NAME,
  PLUGIN_ROOT,
  projectDir,
  roleName,
  parseHeader,
  agentDirs,
  readAgent,
  readTiers,
  tierOf,
  parseModel,
  tierAccepts,
  acceptedList,
  readStdin,
};
