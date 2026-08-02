import { useState } from 'react';
import { BUILTIN_OUTPUT_STYLES, loadCustomStyles, deleteCustomStyle } from '../lib/outputStyles.js';
import PresetCreator from './PresetCreator.jsx';

// Segmented control for the "primary output style" quick-switch. Takes
// effect immediately for the *next* generation — no Settings trip needed —
// by updating persisted state the caller feeds straight into
// generateDrafts(). Custom presets (src/lib/outputStyles.js) render
// alongside the built-ins and can be created or deleted right here.
export default function StyleSwitcher({ value, onChange, onToast }) {
  const [customStyles, setCustomStyles] = useState(() => loadCustomStyles());
  const [creatorOpen, setCreatorOpen] = useState(false);

  const allStyles = [...BUILTIN_OUTPUT_STYLES, ...customStyles];

  const handleCreated = (entry) => {
    setCustomStyles(loadCustomStyles());
    onChange(entry.id);
    setCreatorOpen(false);
    onToast?.(`Preset "${entry.label}" saved`);
  };

  const handleDeleteCustom = (id, label, e) => {
    e.stopPropagation();
    deleteCustomStyle(id);
    setCustomStyles(loadCustomStyles());
    if (value === id) onChange('balanced');
    onToast?.(`Preset "${label}" deleted`);
  };

  return (
    <div className="flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Primary output style">
      <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-neutral-600">Style</span>
      {allStyles.map((style) => (
        <button
          key={style.id}
          type="button"
          role="radio"
          aria-checked={value === style.id}
          title={style.description}
          onClick={() => onChange(style.id)}
          className={`inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-95 lg:py-1 lg:text-[11px] ${
            value === style.id
              ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-300'
              : 'border-white/10 bg-white/[0.02] text-neutral-500 hover:border-white/20 hover:text-neutral-300'
          }`}
        >
          {style.label}
          {style.custom && (
            <span
              role="button"
              tabIndex={0}
              aria-label={`Delete preset ${style.label}`}
              onClick={(e) => handleDeleteCustom(style.id, style.label, e)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') handleDeleteCustom(style.id, style.label, e);
              }}
              className="-mr-1 -my-1 rounded-full p-1 leading-none text-current/60 transition hover:text-white"
            >
              ×
            </span>
          )}
        </button>
      ))}

      <button
        type="button"
        onClick={() => setCreatorOpen(true)}
        className="rounded-full border border-dashed border-white/15 px-3 py-1.5 text-xs font-medium text-neutral-500 transition hover:border-white/30 hover:text-neutral-300 active:scale-95 lg:py-1 lg:text-[11px]"
      >
        + New Preset
      </button>

      <PresetCreator open={creatorOpen} onClose={() => setCreatorOpen(false)} onCreated={handleCreated} />
    </div>
  );
}
