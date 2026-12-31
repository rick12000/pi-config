---
name: local-path-lookup
description: Resolve machine-local file, path, or folder requests on this Windows host.
---

# Local path lookup

Static lookup for this Windows machine. Do not re-search; use these paths directly.

| Entity | Path |
|---|---|
| Obsidian vault | `C:\Users\ricca\Obsidian Vault` — Git-tracked on `main`. Not inside OneDrive. |
| Obsidian manual backup root | `C:\Users\ricca\OneDrive\Documenti\Obsidian Manual Backup` — dated `<DDMMYYYY>` subfolders. Procedure: the `obsidian-vault-backup` skill inside the vault. |
| Obsidian AI Chats folder | `C:\Users\ricca\Obsidian Vault\AI Chats` — Obsidian notes that don't quite belong in the main vault text: standalone summaries and tidbits from AI conversations (with the user, ChatGPT, etc.), kept as checkpoints not ready to be formalized. Put new chat-summary notes here. |
| 2026 Hyperkalemia Study (latex workspace) | `C:\Users\ricca\OneDrive\Documenti\Paper Write Ups\Hyperkalemia Study 2026\latex` — the paper workspace. A local-only Git repository on the `main` branch. For workflow rules, consult the AGENTS.md inside that folder: `C:\Users\ricca\OneDrive\Documenti\Paper Write Ups\Hyperkalemia Study 2026\latex\AGENTS.md`. |
| Pi installation | `C:\Users\ricca\.pi` |
| Pi session scratch outputs | `C:\Users\ricca\.pi\session-artifacts-temp` — temporary or standalone-conversation artifacts not meant for the active workspace |
| Pi default Python environment | `C:\Users\ricca\.pi\default-python\.venv` — ad hoc Python when no workspace owns an environment |
| Pi custom skills (source of truth) | `C:\Users\ricca\.pi\agent\skills` |
| Global agent skills | `C:\Users\ricca\.agents\skills` |
| User directory | `C:\Users\ricca` |

## Global agent skills sync

- Source of truth: `C:\Users\ricca\.pi\agent\skills` (pi directory).
- `C:\Users\ricca\.agents\skills` is a copy for Agent Skills–compatible agents (VS Code, Cursor, Codex).
- Only skills are synced — not plugins or other pi-specific setups. Exclude local tool caches such as code-graphing-skill's `.diagram-tools` (gitignored, ~500MB, self-installing on first use).
- To sync, copy skills from the pi skills directory into the global agent skills directory (e.g. `robocopy "C:\Users\ricca\.pi\agent\skills" "C:\Users\ricca\.agents\skills" /E /XD ".diagram-tools"`), at regular intervals. Robocopy exit codes 0–7 are success; 8 and above are failures.
