export default function DropZone({ value, onChange, onGenerate, isGenerating }) {
  const charCount = value.length;

  return (
    <section className="rounded-2xl border border-white/10 bg-neutral-900/60 p-5 shadow-xl shadow-black/20 backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-semibold tracking-wide text-white">
            Knowledge &amp; Topic Drop Zone
          </h2>
          <p className="mt-0.5 text-xs text-neutral-400">
            Paste links, raw thoughts, quotes, or case notes — anything worth turning into a post.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-white/5 px-2.5 py-1 text-[11px] tabular-nums text-neutral-400">
          {charCount.toLocaleString()} chars
        </span>
      </div>

      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={`e.g. "The map is not the territory — Korzybski" or a link to a paper on transformer scaling laws, or a note from today's board meeting...`}
        rows={8}
        className="mt-4 w-full resize-y rounded-xl border border-white/10 bg-neutral-950/70 p-4 text-sm leading-relaxed text-neutral-100 placeholder:text-neutral-600 outline-none transition focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20"
      />

      <div className="mt-4 flex items-center justify-between gap-3">
        <p className="text-xs text-neutral-500">
          {value.trim() ? 'Ready to process.' : 'Drop something in to get started.'}
        </p>
        <button
          onClick={onGenerate}
          disabled={!value.trim() || isGenerating}
          className="group inline-flex items-center gap-2 rounded-xl bg-indigo-500 px-5 py-2.5 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition enabled:hover:bg-indigo-400 enabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
        >
          {isGenerating ? (
            <>
              <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
              Generating…
            </>
          ) : (
            <>
              Generate 3 Drafts
              <svg className="h-4 w-4 transition group-enabled:group-hover:translate-x-0.5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M10.293 3.293a1 1 0 011.414 0l5 5a1 1 0 010 1.414l-5 5a1 1 0 01-1.414-1.414L13.586 11H4a1 1 0 110-2h9.586l-3.293-3.293a1 1 0 010-1.414z" clipRule="evenodd" />
              </svg>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
