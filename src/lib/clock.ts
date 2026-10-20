import "server-only";

// Reads the current time for a request. Kept in its own function so server components
// don't call Date.now() directly during render.
export function requestTime(): number {
  return Date.now();
}
