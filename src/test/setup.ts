import '@testing-library/jest-dom';
import { vi } from 'vitest';

Object.defineProperty(window, 'matchMedia', {
  writable: true,
  value: vi.fn().mockImplementation((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: vi.fn(),
    removeListener: vi.fn(),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    dispatchEvent: vi.fn(),
  })),
});

Object.defineProperty(window, 'localStorage', {
  writable: true,
  value: {
    getItem: vi.fn((key: string) => {
      const data = (window as any).__MOCK_LOCAL_STORAGE__?.[key];
      return data ?? null;
    }),
    setItem: vi.fn((key: string, value: string) => {
      if (!(window as any).__MOCK_LOCAL_STORAGE__) {
        (window as any).__MOCK_LOCAL_STORAGE__ = {};
      }
      (window as any).__MOCK_LOCAL_STORAGE__[key] = value;
    }),
    removeItem: vi.fn((key: string) => {
      if ((window as any).__MOCK_LOCAL_STORAGE__) {
        delete (window as any).__MOCK_LOCAL_STORAGE__[key];
      }
    }),
    clear: vi.fn(() => {
      (window as any).__MOCK_LOCAL_STORAGE__ = {};
    }),
  },
});

HTMLCanvasElement.prototype.getContext = vi.fn();

HTMLVideoElement.prototype.play = vi.fn(() => Promise.resolve());
HTMLVideoElement.prototype.pause = vi.fn();

class ResizeObserverMock {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}
Object.defineProperty(window, 'ResizeObserver', { value: ResizeObserverMock, writable: true });

window.scrollTo = vi.fn();