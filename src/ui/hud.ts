import type { ApartmentDocument } from '../domain/apartment-document';

export interface HudState {
  activeModeLabel?: string;
  selectedEntityName?: string;
  selectedEntityDetail?: string;
  previewTitle?: string;
  previewDetail?: string;
  assistantDraft?: string;
  assistantTitle?: string;
  assistantDetail?: string;
  persistenceTitle?: string;
  persistenceDetail?: string;
  footnote?: string;
}

export function renderHud(container: HTMLElement, document: ApartmentDocument, state: HudState = {}) {
  const modeLabel = state.activeModeLabel ?? 'Editor ready';
  const selectedEntityName = state.selectedEntityName ?? 'Nothing selected';
  const selectedEntityDetail =
    state.selectedEntityDetail ?? 'Click a furniture proxy or use the future selection bridge.';
  const previewTitle = state.previewTitle ?? 'No pending preview';
  const previewDetail = state.previewDetail ?? 'Planner output will appear here before commit.';
  const assistantDraft = state.assistantDraft ?? '';
  const assistantTitle = state.assistantTitle ?? 'Assistant idle';
  const assistantDetail = state.assistantDetail ?? 'Describe an edit request to stage, review, or apply safely.';
  const persistenceTitle = state.persistenceTitle ?? 'No snapshot activity yet';
  const persistenceDetail = state.persistenceDetail ?? 'Save to persist the current committed state.';
  const footnote =
    state.footnote ?? 'Canonical apartment document is the source of truth for edits, previews, and undo.';

  container.innerHTML = `
    <section class="hud-card" aria-label="Apartment editor panel">
      <header class="hud-header">
        <div>
          <div class="hud-kicker">Apartment Editor</div>
          <h1>${escapeHtml(document.metadata.name)}</h1>
        </div>
        <div class="hud-badge" data-hud-mode>${escapeHtml(modeLabel)}</div>
      </header>

      <p class="hud-summary">
        Document-driven shell loaded from <code>public/data/apartment.json</code>.
      </p>

      <section class="hud-section" aria-labelledby="hud-apartment-stats">
        <div class="hud-section-label" id="hud-apartment-stats">Apartment</div>
        <dl class="hud-stats">
          <div><dt>Spaces</dt><dd data-hud-stats-spaces>${document.spaces.length}</dd></div>
          <div><dt>Openings</dt><dd data-hud-stats-openings>${document.shell.openings.length}</dd></div>
          <div><dt>Waypoints</dt><dd data-hud-stats-waypoints>${document.waypoints?.length ?? 0}</dd></div>
          <div><dt>Entities</dt><dd data-hud-stats-entities>${document.entities.length}</dd></div>
        </dl>
      </section>

      <section class="hud-section" aria-labelledby="hud-selection-status">
        <div class="hud-section-label" id="hud-selection-status">Selection</div>
        <div class="hud-state" data-hud-selection>
          <strong data-hud-selection-title>${escapeHtml(selectedEntityName)}</strong>
          <span data-hud-selection-detail>${escapeHtml(selectedEntityDetail)}</span>
        </div>
      </section>

      <section class="hud-section" aria-labelledby="hud-preview-status">
        <div class="hud-section-label" id="hud-preview-status">Preview</div>
        <div class="hud-state hud-state--preview" data-hud-preview>
          <strong data-hud-preview-title>${escapeHtml(previewTitle)}</strong>
          <span data-hud-preview-detail>${escapeHtml(previewDetail)}</span>
        </div>
      </section>

      <section class="hud-section" aria-labelledby="hud-persistence-status">
        <div class="hud-section-label" id="hud-persistence-status">Persistence</div>
        <div class="hud-state" data-hud-persistence>
          <strong data-hud-persistence-title>${escapeHtml(persistenceTitle)}</strong>
          <span data-hud-persistence-detail>${escapeHtml(persistenceDetail)}</span>
        </div>
      </section>

      <section class="hud-section" aria-labelledby="hud-assistant-status">
        <div class="hud-section-label" id="hud-assistant-status">Assistant</div>
        <div class="hud-state" data-hud-assistant>
          <strong data-hud-assistant-title>${escapeHtml(assistantTitle)}</strong>
          <span data-hud-assistant-detail>${escapeHtml(assistantDetail)}</span>
        </div>
        <div class="hud-assistant-inputs">
          <input
            type="text"
            class="hud-input"
            data-assistant-input
            value="${escapeHtml(assistantDraft)}"
            placeholder="Try: make that sofa blue"
            aria-label="Assistant edit request"
          />
          <button type="button" class="hud-button hud-button--primary" data-action="assistant-send">
            Send request
          </button>
        </div>
      </section>

      <section class="hud-actions" aria-label="Editor actions">
        <button type="button" class="hud-button hud-button--primary" data-action="preview-edit">
          Preview edit
        </button>
        <button type="button" class="hud-button" data-action="apply-edit">
          Apply edit
        </button>
        <button type="button" class="hud-button" data-action="undo-last">
          Undo
        </button>
        <button type="button" class="hud-button" data-action="redo-last">
          Redo
        </button>
        <button type="button" class="hud-button" data-action="save-snapshot">
          Save snapshot
        </button>
        <button type="button" class="hud-button" data-action="reload-snapshot">
          Reload snapshot
        </button>
        <button type="button" class="hud-button" data-action="clear-selection">
          Clear selection
        </button>
        <button type="button" class="hud-button" data-action="recenter-camera">
          Recenter camera
        </button>
      </section>

      <p class="hud-footnote">${escapeHtml(footnote)}</p>
    </section>
  `;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}
