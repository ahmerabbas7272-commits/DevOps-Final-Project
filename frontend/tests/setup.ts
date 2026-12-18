import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// Browser features the app uses that jsdom does not provide.
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
  this.setAttribute('open', '');
};
HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
  this.removeAttribute('open');
};
// Current Chrome returns a promise here, which must never reach React as an effect's cleanup.
window.scrollTo = (() => Promise.resolve()) as unknown as typeof window.scrollTo;

// Pages load on demand, and the first one to use charts takes a moment to import.
configure({ asyncUtilTimeout: 8000 });

afterEach(() => {
  cleanup();
  window.history.pushState({}, '', '/');
});
