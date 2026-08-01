import { useEffect, useState } from 'react';

// Persists state to localStorage under `key`, hydrating from any previously
// saved value on mount. Falls back to `defaultValue` when nothing is stored
// or the stored value fails to parse (corrupt/old-shape data).
export function useLocalStorage(key, defaultValue) {
  const [value, setValue] = useState(() => {
    try {
      const stored = window.localStorage.getItem(key);
      if (!stored) return defaultValue;
      const parsed = JSON.parse(stored);
      // Shallow-merge plain-object defaults over stored data so new fields
      // introduced in later versions (e.g. a persona shape upgrade) get a
      // sane default instead of coming back `undefined`.
      const isPlainObject = (v) => v && typeof v === 'object' && !Array.isArray(v);
      if (isPlainObject(defaultValue) && isPlainObject(parsed)) {
        return { ...defaultValue, ...parsed };
      }
      return parsed;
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
