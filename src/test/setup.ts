import "@testing-library/jest-dom";
import { afterEach, vi } from "vitest";
import { createMockSupabaseClient } from "./utils/supabase-mocks";

// Mock window.matchMedia
Object.defineProperty(window, "matchMedia", {
  writable: true,
  value: (query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => {},
    removeListener: () => {},
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => {},
  }),
});

// Mock hasPointerCapture for Radix UI components (fixes jsdom compatibility issue)
if (typeof Element !== "undefined") {
  Element.prototype.hasPointerCapture =
    Element.prototype.hasPointerCapture ||
    function () {
      return false;
    };
  Element.prototype.setPointerCapture =
    Element.prototype.setPointerCapture || function () {};
  Element.prototype.releasePointerCapture =
    Element.prototype.releasePointerCapture || function () {};
  Element.prototype.scrollIntoView =
    Element.prototype.scrollIntoView || function () {};
}

// Mock IntersectionObserver
class MockIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null;
  readonly rootMargin: string = "0px";
  readonly scrollMargin: string = "0px";
  readonly thresholds: ReadonlyArray<number> = [0];
  disconnect() {}
  observe() {}
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
  unobserve() {}
}
global.IntersectionObserver = MockIntersectionObserver;

// Mock ResizeObserver
class MockResizeObserver implements ResizeObserver {
  disconnect() {}
  observe() {}
  unobserve() {}
}
global.ResizeObserver = MockResizeObserver;

// Mock Supabase client globally
vi.mock("@/integrations/supabase/client", () => {
  const mockClient = createMockSupabaseClient();
  return {
    supabase: mockClient,
  };
});

// Mock toast notifications
vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
    warning: vi.fn(),
    loading: vi.fn(),
    promise: vi.fn(),
    custom: vi.fn(),
  },
  Toaster: () => null,
}));

// Suppress console errors in tests (optional - remove if you want to see them)
const originalError = console.error;
beforeAll(() => {
  console.error = (...args: unknown[]) => {
    // Suppress specific React warnings that are expected in tests
    const [firstArg] = args;
    if (
      typeof firstArg === "string" &&
      (firstArg.includes("Warning: ReactDOM.render") ||
        firstArg.includes("Warning: useLayoutEffect") ||
        firstArg.includes("Not implemented: HTMLFormElement.prototype.submit"))
    ) {
      return;
    }
    originalError.call(console, ...args);
  };
});

afterAll(() => {
  console.error = originalError;
});

afterEach(() => {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem("tonart:pending-quote-selection:v1");
  }
});
