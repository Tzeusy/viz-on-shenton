# Notes to self

- `about/` is the canonical project-shape root for doctrine, RFCs, topology, plans, and direction.
- The current runtime is a fresh TypeScript/Vite/Three foundation that renders from `public/data/apartment.json`; do not reintroduce hardcoded apartment authority in runtime code.
- `src/scene/build-scene.ts` now returns scene metadata alongside the Three scene: committed entity objects, selectable objects, preview objects, and selection context. Keep runtime selection grounded on that contract.
- `src/scene/scene-lifecycle.ts` is the canonical scene teardown helper (`disconnectScene`) and resource summary surface used by runtime rebuild/dispose plus soak/leak tests (`tests/soak/scene-stability.test.ts`).
- The HUD actions are deterministic scaffolding, not product logic. Future planner/UI work should emit validated `ApartmentCommand`s rather than mutating scene objects directly.
- OpenSpec is now decomposed into feature-specific v1 changes under `openspec/changes/`: program map, canonical document/command spine, editor runtime/selection, curated asset/material library, review/persistence flow, and natural-language assistant. Extend those instead of growing the original umbrella change.
- `bd worktree create` currently checks out a minimal backup-only git baseline (`README.md` + `.beads` redirect lineage); implementation beads targeting the full runtime/spec codebase are non-actionable until the intended project baseline is committed/synced onto `main`.
- Beads issue prefix for this project is `viz` (`bd config get issue_prefix`).
- Deterministic trace tooling lives in `src/scene/trace-harness.ts` (`SceneTraceRecorder`, replay validator, fuzz regression serialization); runtime capture is opt-in via `createViewerApp(..., { traceRecorder, captureTimingEvents })`.
- Command validation taxonomy authority now lives in `src/domain/apartment-commands.ts` via `ApartmentCommandValidationError` + stable `CMD_VALIDATION_*` codes, stage attribution (`schema|existence|constraint|policy|commit_eligibility`), and deterministic issue sorting.
- Snapshot persistence/recovery authority now lives in `src/app/snapshot-runtime.ts`; use its save/reload/quarantine + last-known-good contract instead of ad-hoc localStorage logic in runtime features.
- Canonical apartment schema is now `1.0.0`; `validateApartmentDocument` deterministically migrates legacy `0.1.0` documents by injecting snapshot metadata, typed surface finish state, asset `finishSlots`, and history provenance/outcome defaults.
- `src/domain/apartment-document.ts` now exposes `resolveApartmentDocumentCompatibility` as the canonical load/migration decision surface (`accepted-as-is` | `migrated` | `quarantined`); quarantine outcomes preserve optional last-known-good state, and migrated legacy snapshots carry `snapshot.migration` provenance + revision-boundary metadata.
- In Beads Dolt server mode, `.beads/metadata.json` `dolt_database` is the shared logical DB key; reusing a name across repos couples their issue state and prefix renames.
- This rig's installed `bd` CLI has no `bd sync` subcommand; use `bd vc status` and `bd dolt {commit,pull,push}` (when a Dolt remote is configured) for issue-DB VC operations.
- Local pillar skills under `.codex/skills/*/SKILL.md` must include YAML frontmatter (`---`, `name`, `description`) or the loader skips them.
- Catalog lifecycle/replay/substitution authority is RFC `0011`; OpenSpec operationalization is `openspec/changes/rfc-library-lifecycle-alignment-wave-3/`.
- In this worktree layout, `gh pr merge` may fail with `fatal: 'main' is already checked out` because the main checkout owns `main`; use GitHub API merge (`gh api -X PUT repos/<owner>/<repo>/pulls/<n>/merge`) from the worker when that happens.
- Law-and-lore coverage now extends through RFC 0010 (`0003`-`0010` are draft subsystem contracts); use `about/law-and-lore/README.md` as the authoritative index/read order before editing or adding new RFCs.
- OpenSpec expansion change `rfc-driven-contract-expansion-wave-1` carries the RFC 0003-0010 contract deepening layer; extend that change (or follow-up waves) rather than re-embedding subsystem rules only in umbrella RFC 0001/0002 references.
- Planner context compaction authority now lives in `src/assistant/planner-context.ts` with governance-pinned `PLANNER_CONTEXT_BUDGET_POLICY_VERSION` (`planner-context-budget/v1`) and deterministic compaction metadata; tests are in `tests/assistant/planner-context.test.ts`.
- Planner/UI catalog parity authority lives in `src/domain/planner-ui-catalog-parity.ts`; `create-viewer-app` preview staging now routes candidates through `evaluatePlannerUiCatalogParity` and surfaces `parity_mismatch` as explicit non-commit HUD/runtime state.
- Catalog validation now treats `public/data/apartment.json` as compatibility authority: curated asset entries require `discovery`/`placement`/`provenance`, curated materials require discovery/provenance + compatibility fields, and `compatibilityMatrix.rules` is required when both asset and material catalogs are present.
- Git history includes former `.beads/backup/*.jsonl` snapshots with owner/actor identifiers; making the existing repository public exposes that history unless rewritten.
- Even after branch/tag history rewrites, GitHub hidden PR refs (`refs/pull/*/head`) can retain pre-rewrite commits and cannot be deleted via `git push` (`deny updating a hidden ref`); full purge requires GitHub-side cleanup or migrating to a fresh repository.

<!-- BEGIN BEADS INTEGRATION -->
## Issue Tracking with bd (beads)

**IMPORTANT**: This project uses **bd (beads)** for ALL issue tracking. Do NOT use markdown TODOs, task lists, or other tracking methods.

### Why bd?

- Dependency-aware: Track blockers and relationships between issues
- Git-friendly: Dolt-powered version control with native sync
- Agent-optimized: JSON output, ready work detection, discovered-from links
- Prevents duplicate tracking systems and confusion

### Quick Start

**Check for ready work:**

```bash
bd ready --json
```

**Create new issues:**

```bash
bd create "Issue title" --description="Detailed context" -t bug|feature|task -p 0-4 --json
bd create "Issue title" --description="What this issue is about" -p 1 --deps discovered-from:bd-123 --json
```

**Claim and update:**

```bash
bd update <id> --claim --json
bd update bd-42 --priority 1 --json
```

**Complete work:**

```bash
bd close bd-42 --reason "Completed" --json
```

### Issue Types

- `bug` - Something broken
- `feature` - New functionality
- `task` - Work item (tests, docs, refactoring)
- `epic` - Large feature with subtasks
- `chore` - Maintenance (dependencies, tooling)

### Priorities

- `0` - Critical (security, data loss, broken builds)
- `1` - High (major features, important bugs)
- `2` - Medium (default, nice-to-have)
- `3` - Low (polish, optimization)
- `4` - Backlog (future ideas)

### Workflow for AI Agents

1. **Check ready work**: `bd ready` shows unblocked issues
2. **Claim your task atomically**: `bd update <id> --claim`
3. **Work on it**: Implement, test, document
4. **Discover new work?** Create linked issue:
   - `bd create "Found bug" --description="Details about what was found" -p 1 --deps discovered-from:<parent-id>`
5. **Complete**: `bd close <id> --reason "Done"`

### Auto-Sync

bd automatically syncs via Dolt:

- Each write auto-commits to Dolt history
- Use `bd dolt push`/`bd dolt pull` for remote sync
- No manual export/import needed!

### Important Rules

- ✅ Use bd for ALL task tracking
- ✅ Always use `--json` flag for programmatic use
- ✅ Link discovered work with `discovered-from` dependencies
- ✅ Check `bd ready` before asking "what should I work on?"
- ❌ Do NOT create markdown TODO lists
- ❌ Do NOT use external issue trackers
- ❌ Do NOT duplicate tracking systems

For more details, see README.md and docs/QUICKSTART.md.

## Landing the Plane (Session Completion)

**When ending a work session**, you MUST complete ALL steps below. Work is NOT complete until `git push` succeeds.

**MANDATORY WORKFLOW:**

1. **File issues for remaining work** - Create issues for anything that needs follow-up
2. **Run quality gates** (if code changed) - Tests, linters, builds
3. **Update issue status** - Close finished work, update in-progress items
4. **PUSH TO REMOTE** - This is MANDATORY:
   ```bash
   git pull --rebase
   bd sync
   git push
   git status  # MUST show "up to date with origin"
   ```
5. **Clean up** - Clear stashes, prune remote branches
6. **Verify** - All changes committed AND pushed
7. **Hand off** - Provide context for next session

**CRITICAL RULES:**
- Work is NOT complete until `git push` succeeds
- NEVER stop before pushing - that leaves work stranded locally
- NEVER say "ready to push when you are" - YOU must push
- If push fails, resolve and retry until it succeeds

<!-- END BEADS INTEGRATION -->

<!-- bv-agent-instructions-v1 -->

---

## Beads Workflow Integration

This project uses [beads_viewer](https://github.com/Dicklesworthstone/beads_viewer) for issue tracking. Issues are stored in `.beads/` and tracked in git.

### Essential Commands

```bash
# View issues (launches TUI - avoid in automated sessions)
bv

# CLI commands for agents (use these instead)
bd ready              # Show issues ready to work (no blockers)
bd list --status=open # All open issues
bd show <id>          # Full issue details with dependencies
bd create --title="..." --type=task --priority=2
bd update <id> --status=in_progress
bd close <id> --reason="Completed"
bd close <id1> <id2>  # Close multiple issues at once
bd sync               # Commit and push changes
```

### Workflow Pattern

1. **Start**: Run `bd ready` to find actionable work
2. **Claim**: Use `bd update <id> --status=in_progress`
3. **Work**: Implement the task
4. **Complete**: Use `bd close <id>`
5. **Sync**: Always run `bd sync` at session end

### Key Concepts

- **Dependencies**: Issues can block other issues. `bd ready` shows only unblocked work.
- **Priority**: P0=critical, P1=high, P2=medium, P3=low, P4=backlog (use numbers, not words)
- **Types**: task, bug, feature, epic, question, docs
- **Blocking**: `bd dep add <issue> <depends-on>` to add dependencies

### Session Protocol

**Before ending any session, run this checklist:**

```bash
git status              # Check what changed
git add <files>         # Stage code changes
bd sync                 # Commit beads changes
git commit -m "..."     # Commit code
bd sync                 # Commit any new beads changes
git push                # Push to remote
```

### Best Practices

- Check `bd ready` at session start to find available work
- Update status as you work (in_progress → closed)
- Create new issues with `bd create` when you discover tasks
- Use descriptive titles and set appropriate priority/type
- Always `bd sync` before ending session

<!-- end-bv-agent-instructions -->
