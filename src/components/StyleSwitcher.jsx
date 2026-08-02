import { OUTPUT_STYLES } from '../lib/outputStyles.js';

// Segmented control for the "primary output style" quick-switch. Takes
// effect immediately for the *next* generation — no Settings trip needed —
// by updating persisted state the caller feeds straight into
// generateDrafts().
export default function StyleSwitcher({ value, onChange }) {
  return (
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Primary output style">
      <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-neutral-600">Style</span>
      {OUTPUT_STYLES.map((style) => (
        <button
          key={style.id}
          type="button"
          role="radio"
          aria-checked={value === style.id}
          title={style.description}
          onClick={() => onChange(style.id)}
          className={`rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-95 lg:py-1 lg:text-[11px] ${
            value === style.id
              ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-300'
              : 'border-white/10 bg-white/[0.02] text-neutral-500 hover:border-white/20 hover:text-neutral-300'
          }`}
        >
          {style.label}
        </button>
      ))}
    </div>
  );
}
