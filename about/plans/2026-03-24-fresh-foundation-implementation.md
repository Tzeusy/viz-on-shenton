# Fresh Foundation Implementation Plan

> **For Claude:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Replace the prototype walkthrough with a fresh document-driven foundation that loads a canonical apartment fixture, renders from that state, and establishes a tested base for later edit commands.

**Architecture:** Use a small Vite + TypeScript frontend with a browser-only runtime boundary and a pure domain layer. The browser fetches a canonical apartment JSON document from `public/data/`, validates it through pure TypeScript modules, then projects it into Three.js scene objects.

**Tech Stack:** TypeScript, Vite, Three.js, Vitest

---

### Task 1: Establish the toolchain and first failing domain test

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `vite.config.ts`
- Create: `tests/domain/apartment-document.test.ts`

**Step 1: Write the failing test**
- Add a test that imports a not-yet-existing apartment-document module and asserts the fixture validates required shell and space fields.

**Step 2: Run test to verify it fails**
- Run: `npm test -- --runInBand`
- Expected: FAIL because the module or implementation does not exist yet.

**Step 3: Write minimal implementation**
- Add package/tooling files only after seeing the failing test.

**Step 4: Run test to verify it passes**
- Run: `npm test -- --runInBand`
- Expected: PASS for the new domain test.

### Task 2: Seed the canonical apartment fixture

**Files:**
- Create: `public/data/apartment.json`
- Create: `src/domain/apartment-document.ts`
- Modify: `tests/domain/apartment-document.test.ts`

**Step 1: Write the failing test**
- Add assertions for stable IDs, shell openings, room polygons, and serialized metadata from the fixture.

**Step 2: Run test to verify it fails**
- Run the domain test only and confirm failure.

**Step 3: Write minimal implementation**
- Create the canonical fixture and validation helpers.

**Step 4: Run test to verify it passes**
- Run the same domain tests and confirm green.

### Task 3: Build a fresh document-driven viewer

**Files:**
- Create: `index.html`
- Create: `src/main.ts`
- Create: `src/styles.css`
- Create: `src/app/load-apartment.ts`
- Create: `src/app/create-viewer-app.ts`
- Create: `src/scene/build-scene.ts`
- Create: `src/scene/geometry.ts`
- Create: `src/scene/materials.ts`
- Create: `src/ui/hud.ts`

**Step 1: Write the failing test**
- Add a pure test around scene-model derivation or shell statistics used by the viewer.

**Step 2: Run test to verify it fails**
- Run the targeted test.

**Step 3: Write minimal implementation**
- Build a small runtime that fetches the fixture, validates it, and renders shell/room overlays from document state.

**Step 4: Run test to verify it passes**
- Re-run tests.

### Task 4: Delete prototype code and stale contracts

**Files:**
- Delete: `viewer.js`
- Delete: `dev.sh`
- Delete: `scripts/extract_wall_segments.py`
- Delete: `scripts/extract_video_textures.py`
- Modify: `README.md`
- Modify: `about/**/*.md`
- Modify: `AGENTS.md`

**Step 1: Write the failing test**
- Add a test or verification assertion that the fixture path and runtime entry are the new source of truth.

**Step 2: Run test to verify it fails**
- Run the test.

**Step 3: Write minimal implementation**
- Remove the prototype paths and rewrite docs/contracts to the new stack and `about/` location.

**Step 4: Run test to verify it passes**
- Re-run tests and manual build checks.

### Task 5: Verify the new baseline

**Files:**
- Modify: none necessarily

**Step 1: Run full verification**
- `npm test`
- `npm run build`

**Step 2: Confirm output**
- Tests pass.
- Build exits 0.

**Step 3: Report actual state**
- Summarize what was replaced, what remains intentionally unimplemented, and what the next chunk should be.
