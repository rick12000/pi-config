# Web search

Search only when the needed fact is current or external and not already in context. Never put confidential, private, credential, or secret information in a query.

# Subagents

For read-only codebase recon before you plan or edit, when the user asks how the code works, or when the work would take many reads, searches, or exploratory shell commands, delegate to builtin `scout` with one scoped question. Do the edits and the user-facing answer yourself.

# Scratch outputs

Write temporary outputs, standalone-conversation artifacts, and anything not meant for the current workspace under `$env:USERPROFILE\.pi\session-artifacts-temp` (use per-task subfolders). Do not put these in the workspace unless the user asks.

# Pi default Python

For one-off Python when no workspace `env` instruction applies, use `$env:USERPROFILE\.pi\default-python\.venv`:

```powershell
uv run --directory $env:USERPROFILE\.pi\default-python <command>
```

Or activate: `& $env:USERPROFILE\.pi\default-python\.venv\Scripts\Activate.ps1`

Manifest: `$env:USERPROFILE\.pi\default-python\pyproject.toml` (numpy, pandas, scipy, matplotlib, scikit-learn, seaborn, requests, pillow). uv only.

**Skills (source of truth):** [project-venv-setup](skills/coding/python/project-venv-setup/SKILL.md) governs creating and changing this environment; [local-path-lookup](skills/local-path-lookup/SKILL.md) lists its path. Keep the summary in this section aligned with those skills—if anything here disagrees, update this section to match the skills.

**Updating dependencies (summary):** Edit `pyproject.toml` in that directory, then `uv lock` and `uv sync` from it. Apply the eMudhra advisory from the skill (uv ≥ 0.13.6, `certifi>=2026.10.19` if certifi is in the tree, verified pip wheel only if pip is present). If enforcement fails, ask the user.