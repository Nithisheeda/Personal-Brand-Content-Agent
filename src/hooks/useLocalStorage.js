import { useEffect, useState } from 'react';

// Persists state to localStorage under `key`, hydrating from any previously
// saved value on mount. Falls back to `defaultValue` when nothing is stored
// or the stored value fails to parse (corrupt/old-shape data).
export function useLocalStorage(key, defaultValue) {
  const [value, setValue] = useState(() => {
    try {
      const stored = window.localStorage.getItem(key);
      return stored ? JSON.parse(stored) : defaultValue;
    } catch {
      return defaultValue;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage unavailable (private browsing, quota) — fail silently.
    }
  }, [key, value]);

  return [value, setValue];
}
