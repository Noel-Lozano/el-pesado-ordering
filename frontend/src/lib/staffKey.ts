// The key that pairs this browser with the store screen (ADR-008).

export const STAFF_KEY_STORAGE_KEY = "elpesado.staffKey.v1";

const HASH_PREFIX = "#key=";
// Hex or base64. Read as-is rather than with URLSearchParams, which would turn
// a base64 "+" into a space. The length matches the backend's minimum.
const STAFF_KEY_REGEX = /^[A-Za-z0-9+/=_-]{32,}$/;

// "#key=abc…" -> "abc…", or null if there is no well-formed key.
export function parseStaffKeyFromHash(hash: string): string | null {
  if (!hash.startsWith(HASH_PREFIX)) return null;
  const key = hash.slice(HASH_PREFIX.length);
  return STAFF_KEY_REGEX.test(key) ? key : null;
}

export function loadStaffKey(): string | null {
  try {
    return window.localStorage.getItem(STAFF_KEY_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function saveStaffKey(key: string): void {
  try {
    window.localStorage.setItem(STAFF_KEY_STORAGE_KEY, key);
  } catch {
    // Storage blocked: the board will say this device isn't paired.
  }
}

export function clearStaffKey(): void {
  try {
    window.localStorage.removeItem(STAFF_KEY_STORAGE_KEY);
  } catch {
    // Nothing to clear if storage is unavailable.
  }
}
