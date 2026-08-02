import { useCallback, useRef, useState } from 'react';

let idCounter = 0;

// Minimal toast queue: showToast(message) enqueues a self-dismissing toast,
// dismiss(id) removes one early (e.g. on manual close). No provider/context
// needed — the caller owns the state and renders <ToastStack toasts={...} />.
export function useToast() {
  const [toasts, setToasts] = useState([]);
  const timers = useRef({});

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
    clearTimeout(timers.current[id]);
    delete timers.current[id];
  }, []);

  const showToast = useCallback(
    (message, { duration = 2200 } = {}) => {
      const id = ++idCounter;
      setToasts((prev) => [...prev, { id, message }]);
      timers.current[id] = setTimeout(() => dismiss(id), duration);
    },
    [dismiss]
  );

  return { toasts, showToast, dismiss };
}
