import './styles.css';
import { createViewerApp } from './app/create-viewer-app';
import { loadApartmentDocument } from './app/load-apartment';

const appRoot = document.querySelector<HTMLElement>('[data-app-root]');
const hudRoot = document.querySelector<HTMLElement>('[data-hud-root]');

async function bootstrap() {
  if (!appRoot || !hudRoot) {
    throw new Error('Missing app containers');
  }

  hudRoot.innerHTML = '<div class="hud-card"><div class="hud-kicker">Loading</div><h1>Preparing apartment document</h1></div>';

  const apartment = await loadApartmentDocument('/data/apartment.json');
  createViewerApp(appRoot, hudRoot, apartment);
}

bootstrap().catch((error: unknown) => {
  if (hudRoot) {
    hudRoot.innerHTML = `
      <div class="hud-card hud-error">
        <div class="hud-kicker">Bootstrap failed</div>
        <h1>Unable to load apartment document</h1>
        <p>${error instanceof Error ? error.message : 'Unknown error'}</p>
      </div>
    `;
  }
  throw error;
});
