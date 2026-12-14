#!/usr/bin/env node
// Hook SessionStart : affiche les issues GitHub ouvertes du dépôt au démarrage d'une session.
// Regroupe les issues par état d'orchestration (label `etat:*` du plugin 8aria-nexus).
// Ne bloque jamais le démarrage : sans `gh` authentifié, sans réseau ou sans dépôt GitHub, il se tait.
const { execFileSync } = require('child_process');

const MAX = 30;
const ORDRE_ETATS = ['etat:dev', 'etat:revue', 'etat:pret-pr', 'etat:spec-validee', 'etat:cadrage'];

function run(cmd, args) {
  return execFileSync(cmd, args, {
    cwd: process.env.CLAUDE_PROJECT_DIR || process.cwd(),
    encoding: 'utf8',
    timeout: 8000,
    stdio: ['ignore', 'pipe', 'ignore'],
  });
}

// « owner/repo » à partir de l'URL du remote origin (https, ssh ou proxy).
function depot() {
  const url = run('git', ['remote', 'get-url', 'origin']).trim();
  const m = url.match(/[/:]([^/:]+)\/([^/]+?)(?:\.git)?\/?$/);
  return m ? `${m[1]}/${m[2]}` : null;
}

function etatDe(labels) {
  const etat = labels.find((l) => l.startsWith('etat:'));
  return etat || 'à prendre';
}

function rang(etat) {
  const i = ORDRE_ETATS.indexOf(etat);
  return i === -1 ? ORDRE_ETATS.length : i;
}

function main() {
  const repo = depot();
  if (!repo) return;
  const brut = run('gh', ['api', `repos/${repo}/issues?state=open&per_page=100&sort=created&direction=asc`]);
  const issues = JSON.parse(brut)
    .filter((i) => !i.pull_request)
    .map((i) => ({ numero: i.number, titre: i.title, labels: i.labels.map((l) => l.name) }))
    .map((i) => ({ ...i, etat: etatDe(i.labels) }))
    .sort((a, b) => rang(a.etat) - rang(b.etat) || a.numero - b.numero);

  if (issues.length === 0) {
    console.log(JSON.stringify({ systemMessage: `Aucune issue ouverte sur ${repo}.` }));
    return;
  }

  const lignes = [];
  let etatCourant = null;
  for (const i of issues.slice(0, MAX)) {
    if (i.etat !== etatCourant) {
      etatCourant = i.etat;
      lignes.push(`[${etatCourant}]`);
    }
    const autres = i.labels.filter((l) => !l.startsWith('etat:'));
    lignes.push(`  #${i.numero} ${i.titre}${autres.length ? ` (${autres.join(', ')})` : ''}`);
  }
  if (issues.length > MAX) lignes.push(`  … et ${issues.length - MAX} autre(s).`);

  const texte = `${issues.length} issue(s) ouverte(s) sur ${repo} :\n${lignes.join('\n')}`;
  console.log(
    JSON.stringify({
      systemMessage: texte,
      hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext: texte },
    }),
  );
}

try {
  main();
} catch {
  // Silence volontaire : l'affichage des issues est un confort, jamais un blocage.
}
