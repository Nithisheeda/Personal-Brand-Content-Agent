// Visual Asset & Graphic Prompt Generator: shows the tailored visual
// prompt generated for a draft's core hook — ready to paste into
// Midjourney/DALL-E, or use as a Canva design brief.
export default function ImagePromptModal({ open, onClose, prompt, loading, source, onToast }) {
  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(prompt);
    } catch {
      const el = document.createElement('textarea');
      el.value = prompt;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    onToast?.('Image prompt copied');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        className="flex max-h-[85vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-white/10 bg-neutral-900 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-white/5 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-white">Visual Asset Prompt</h2>
            <p className="mt-0.5 text-[11px] text-neutral-500">
              {loading ? 'Generating a visual concept…' : `For Midjourney, DALL-E, or a Canva brief${source === 'mock' ? ' (mock)' : ''}`}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close image prompt"
            className="-m-1.5 rounded-lg p-1.5 text-neutral-500 transition hover:text-white"
          >
            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
            </svg>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-neutral-500">
              <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
              Generating…
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-white/[0.02] p-3.5">
              <p className="whitespace-pre-wrap text-[13px] leading-relaxed text-neutral-200">{prompt}</p>
            </div>
          )}
        </div>

        {!loading && prompt && (
          <div className="shrink-0 border-t border-white/5 px-5 py-3">
            <button
              type="button"
              onClick={handleCopy}
              className="w-full rounded-lg bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-400 active:scale-95"
            >
              Copy Prompt
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
