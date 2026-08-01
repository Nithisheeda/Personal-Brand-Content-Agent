import { useState } from 'react';

// Free-form tag bank: type + Enter (or comma) to add, click a chip's × to
// remove, click a suggestion to add it instantly. Fully user-controlled —
// suggestions are just a convenience, never a constraint.
export default function TagInput({ label, description, tags, onChange, suggestions = [], placeholder }) {
  const [draft, setDraft] = useState('');

  const addTag = (raw) => {
    const value = raw.trim();
    if (!value) return;
    if (tags.some((t) => t.toLowerCase() === value.toLowerCase())) {
      setDraft('');
      return;
    }
    onChange([...tags, value]);
    setDraft('');
  };

  const removeTag = (value) => {
    onChange(tags.filter((t) => t !== value));
  };

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addTag(draft);
    } else if (e.key === 'Backspace' && !draft && tags.length) {
      removeTag(tags[tags.length - 1]);
    }
  };

  const availableSuggestions = suggestions.filter(
    (s) => !tags.some((t) => t.toLowerCase() === s.toLowerCase())
  );

  return (
    <div>
      <label className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">{label}</label>
      {description && <p className="mt-0.5 text-[11px] text-neutral-600">{description}</p>}

      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-white/10 bg-neutral-950/70 p-2 transition focus-within:border-indigo-500/60 focus-within:ring-2 focus-within:ring-indigo-500/20">
        {tags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 rounded-full border border-indigo-400/40 bg-indigo-500/15 py-1.5 pl-2.5 pr-1.5 text-xs text-indigo-200 lg:py-1"
          >
            {tag}
            <button
              type="button"
              onClick={() => removeTag(tag)}
              // Negative margin + padding expands the tap target well past
              // the visual "×" without changing the chip's layout — needed
              // for a comfortable thumb hit area on mobile.
              className="-m-1 flex items-center justify-center rounded-full p-1 leading-none text-indigo-300/70 transition hover:text-white active:bg-white/10"
              aria-label={`Remove ${tag}`}
            >
              ×
            </button>
          </span>
        ))}
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          onBlur={() => draft && addTag(draft)}
          placeholder={tags.length ? 'Add another…' : placeholder}
          className="min-w-[90px] flex-1 bg-transparent px-1 py-1.5 text-base text-neutral-100 outline-none placeholder:text-neutral-600 lg:py-0.5 lg:text-xs"
        />
      </div>

      {availableSuggestions.length > 0 && (
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {availableSuggestions.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => addTag(s)}
              className="rounded-full border border-white/10 bg-white/[0.02] px-2.5 py-1.5 text-xs text-neutral-500 transition hover:border-white/20 hover:text-neutral-300 active:bg-white/5 lg:py-1 lg:text-[11px]"
            >
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
