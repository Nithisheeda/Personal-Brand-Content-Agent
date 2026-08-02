import { useState } from 'react';
import { saveCustomStyle } from '../lib/outputStyles.js';
import { analyzeWritingStyle } from '../lib/generateDrafts.js';

const MIN_SAMPLES = 3;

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
  const [analyzerOpen, setAnalyzerOpen] = useState(false);
  const [samplesText, setSamplesText] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [analysisNote, setAnalysisNote] = useState('');

  if (!open) return null;

  const reset = () => {
    setLabel('');
    setDescription('');
    setInstruction('');
    setMaxChars('');
    setError('');
    setAnalyzerOpen(false);
    setSamplesText('');
    setAnalyzing(false);
    setAnalysisNote('');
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

  const handleAnalyze = async () => {
    const samples = samplesText
      .split(/\n\s*\n/)
      .map((s) => s.trim())
      .filter(Boolean);

    if (samples.length < MIN_SAMPLES) {
      setAnalysisNote(`Paste at least ${MIN_SAMPLES} sample posts, separated by a blank line between each.`);
      return;
    }

    setAnalyzing(true);
    setAnalysisNote('');
    try {
      const { directive, source, error: analyzeErr } = await analyzeWritingStyle(samples);
      setInstruction((prev) => (prev.trim() ? `${prev.trim()}\n\n${directive}` : directive));
      setAnalysisNote(
        source === 'ai'
          ? 'Voice analysis added to the style directive below — review and edit as needed.'
          : `Voice analysis added (local heuristic${analyzeErr ? ' — AI unavailable' : ''}) — review and edit as needed.`
      );
    } catch (err) {
      setAnalysisNote(err instanceof Error ? err.message : 'Analysis failed.');
    } finally {
      setAnalyzing(false);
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

        <button
          type="button"
          onClick={() => setAnalyzerOpen((o) => !o)}
          className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-dashed border-white/15 px-3 py-2 text-xs font-medium text-neutral-400 transition hover:border-white/30 hover:text-neutral-200 active:scale-95"
        >
          <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
            <path fillRule="evenodd" d="M10 2a.75.75 0 01.75.75v.518a5.978 5.978 0 013.16 1.492l.366-.366a.75.75 0 111.06 1.06l-.366.367a5.978 5.978 0 011.492 3.16h.518a.75.75 0 010 1.5h-.518a5.978 5.978 0 01-1.492 3.16l.366.367a.75.75 0 11-1.06 1.06l-.367-.366a5.978 5.978 0 01-3.16 1.492v.518a.75.75 0 01-1.5 0v-.518a5.978 5.978 0 01-3.16-1.492l-.367.366a.75.75 0 01-1.06-1.06l.366-.367a5.978 5.978 0 01-1.492-3.16h-.518a.75.75 0 010-1.5h.518a5.978 5.978 0 011.492-3.16l-.366-.367a.75.75 0 011.06-1.06l.367.366A5.978 5.978 0 019.25 3.268V2.75A.75.75 0 0110 2zm0 4a4 4 0 100 8 4 4 0 000-8z" clipRule="evenodd" />
          </svg>
          Analyze My Writing Style
        </button>

        {analyzerOpen && (
          <div className="mt-2.5 rounded-lg border border-white/10 bg-neutral-950/50 p-3">
            <p className="text-[11px] leading-relaxed text-neutral-500">
              Paste 3–5 of your own past posts, one per paragraph (separate each with a blank line). Cadence,
              sentence-length variance, and vocabulary preferences are extracted and appended to the style
              directive above.
            </p>
            <textarea
              value={samplesText}
              onChange={(e) => setSamplesText(e.target.value)}
              rows={5}
              placeholder={'First sample post...\n\nSecond sample post...\n\nThird sample post...'}
              className="mt-2 w-full resize-none rounded-lg border border-white/10 bg-neutral-950/70 p-2.5 text-base leading-relaxed text-neutral-200 outline-none transition placeholder:text-neutral-600 focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 lg:text-sm"
            />
            <div className="mt-2 flex items-center justify-between gap-2">
              {analysisNote && <p className="text-[11px] text-neutral-500">{analysisNote}</p>}
              <button
                type="button"
                onClick={handleAnalyze}
                disabled={analyzing}
                className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-indigo-500/90 px-3 py-2 text-xs font-semibold text-white transition hover:bg-indigo-400 active:scale-95 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {analyzing && (
                  <svg className="h-3 w-3 animate-spin" viewBox="0 0 24 24" fill="none">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                  </svg>
                )}
                Run Analysis
              </button>
            </div>
          </div>
        )}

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
