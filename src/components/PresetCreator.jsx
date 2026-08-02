import { useState } from 'react';
import { saveCustomStyle } from '../lib/outputStyles.js';

// Small modal for saving a custom output-style/persona preset — a name
// plus a style directive that gets injected into the live system prompt
// exactly like a built-in style's promptInstruction, and an optional hard
// character cap the mock path can also mechanically enforce.
export default function PresetCreator({ open, onClose, onCreated }) {
  const [label, setLabel] = useState('');
  const [description, setDescription] = useState('');
  const [instruction, setInstruction] = useState('');
  const [maxChars, setMaxChars] = useState('');
  const [error, setError] = useState('');

  if (!open) return null;

  const reset = () => {
    setLabel('');
    setDescription('');
    setInstruction('');
    setMaxChars('');
    setError('');
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const handleSave = () => {
    if (!label.trim()) {
      setError('Give the preset a name.');
      return;
    }
    if (!instruction.trim()) {
      setError('Add a style directive — what should change about every draft.');
      return;
    }
    try {
      const entry = saveCustomStyle({
        label,
        description,
        promptInstruction: instruction,
        maxChars: maxChars ? Number(maxChars) : undefined,
      });
      reset();
      onCreated?.(entry);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center"
      onClick={handleClose}
    >
      <div
        className="w-full max-w-md rounded-t-2xl border border-white/10 bg-neutral-900 p-5 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">New Persona Preset</h2>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close"
            className="-m-1.5 rounded-lg p-1.5 text-neutral-500 transition hover:text-white"
          >
            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
            </svg>
          </button>
        </div>

        <p className="mt-1 text-xs leading-relaxed text-neutral-500">
          Saved to this browser and added to the Style row so you can quick-switch to it any time.
        </p>

        <label className="mt-4 block text-[11px] font-medium uppercase tracking-wider text-neutral-500">Name</label>
        <input
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          placeholder="e.g. Investor Update"
          className="mt-1.5 w-full rounded-lg border border-white/10 bg-neutral-950/70 px-3 py-2.5 text-base text-neutral-100 outline-none transition placeholder:text-neutral-600 focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 lg:text-sm"
        />

        <label className="mt-3 block text-[11px] font-medium uppercase tracking-wider text-neutral-500">
          Style directive
        </label>
        <p className="mt-0.5 text-[11px] text-neutral-600">Injected into the AI's instructions for every draft when this preset is active.</p>
        <textarea
          value={instruction}
          onChange={(e) => setInstruction(e.target.value)}
          rows={3}
          placeholder={'e.g. Write for a skeptical investor audience — lead with the number, cite the risk, end with the ask.'}
          className="mt-1.5 w-full resize-none rounded-lg border border-white/10 bg-neutral-950/70 p-2.5 text-base leading-relaxed text-neutral-200 outline-none transition placeholder:text-neutral-600 focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 lg:text-sm"
        />

        <label className="mt-3 block text-[11px] font-medium uppercase tracking-wider text-neutral-500">
          Max characters <span className="normal-case text-neutral-600">(optional)</span>
        </label>
        <input
          value={maxChars}
          onChange={(e) => setMaxChars(e.target.value.replace(/[^0-9]/g, ''))}
          inputMode="numeric"
          placeholder="e.g. 200"
          className="mt-1.5 w-32 rounded-lg border border-white/10 bg-neutral-950/70 px-3 py-2.5 text-base text-neutral-100 outline-none transition placeholder:text-neutral-600 focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 lg:text-sm"
        />

        {error && <p className="mt-3 text-xs text-red-400">{error}</p>}

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleClose}
            className="rounded-lg border border-white/10 px-3 py-2.5 text-xs font-medium text-neutral-400 transition hover:border-white/20 hover:text-neutral-200 active:scale-95 lg:py-2"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-lg bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-400 active:scale-95 lg:py-2"
          >
            Save Preset
          </button>
        </div>
      </div>
    </div>
  );
}
