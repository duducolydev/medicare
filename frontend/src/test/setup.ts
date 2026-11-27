import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

/**
 * Environnement commun aux tests de rendu.
 *
 * Les écrans du projet sont stylés en ligne et s'appuient sur quelques API du
 * navigateur que jsdom n'implémente pas : on les neutralise ici plutôt que
 * dans chaque test.
 */

afterEach(() => cleanup());

// Les composants de graphiques et de mise en page observent leur conteneur
class ResizeObserverStub {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as any).ResizeObserver ??= ResizeObserverStub;

(globalThis as any).matchMedia ??= (query: string) => ({
  matches: false, media: query, onchange: null,
  addEventListener: () => {}, removeEventListener: () => {},
  addListener: () => {}, removeListener: () => {}, dispatchEvent: () => false,
});

// Les téléchargements (PDF, CSV) passent par des URL d'objet
(globalThis.URL as any).createObjectURL ??= vi.fn(() => 'blob:test');
(globalThis.URL as any).revokeObjectURL  ??= vi.fn();

// Flux temps réel (mises à jour des rendez-vous) : non implémenté par jsdom
class EventSourceStub {
  onmessage: ((e: MessageEvent) => void) | null = null;
  onerror:   ((e: Event) => void) | null = null;
  addEventListener() {}
  removeEventListener() {}
  close() {}
}
(globalThis as any).EventSource ??= EventSourceStub;

// jsdom ne sait pas faire défiler
(Element.prototype as any).scrollIntoView ??= vi.fn();
