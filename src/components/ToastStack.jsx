// Fixed-position stack of self-dismissing toasts, centered above the
// bottom edge so it clears the thumb zone on mobile and doesn't collide
// with the Drop Zone's Generate button.
export default function ToastStack({ toasts }) {
  if (!toasts.length) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[60] flex flex-col items-center gap-2 px-4 sm:bottom-6">
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="pointer-events-auto rounded-full border border-white/10 bg-neutral-900/95 px-4 py-2 text-xs font-medium text-neutral-100 shadow-2xl shadow-black/40 backdrop-blur"
        >
          {t.message}
        </div>
      ))}
    </div>
  );
}
