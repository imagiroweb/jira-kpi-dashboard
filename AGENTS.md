# Instructions pour les agents de code

Ce dépôt partage ses instructions entre Claude Code et Cursor :

- Contexte, commandes, conventions et Profil SDLC : [CLAUDE.md](CLAUDE.md)
- Rôles et orchestrateur : plugin Claude Code **8aria-nexus** (source unique, activé dans [.claude/settings.json](.claude/settings.json)), exposés dans Cursor en sous-agents par [.cursor/agents/](.cursor/agents/) et en règles par [.cursor/rules/](.cursor/rules/), générés par `node <plugin>/scripts/sync-cursor.cjs`.

Modifier le plugin ou `CLAUDE.md` plutôt que les fichiers générés de `.cursor/`.
