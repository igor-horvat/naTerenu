/**
 * Polyfills for React Native compatibility
 * This file should be imported before any other code that uses fetch or DOMException
 * 
 * Fixes the DOMException conflict between React Native and whatwg-fetch
 */

// Ensure DOMException is available globally before whatwg-fetch loads.
// globalThis, not Node's `global`: RN 0.86's typings no longer declare `global`.
const globalScope = globalThis as any;
if (!globalScope.DOMException) {
  // @ts-ignore
  class DOMException extends Error {
    constructor(message?: string, name?: string) {
      super(message);
      this.name = name || 'DOMException';
      Object.setPrototypeOf(this, DOMException.prototype);
    }
  }
  globalScope.DOMException = DOMException;
}
