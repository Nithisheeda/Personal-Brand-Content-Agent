import { useEffect, useMemo, useRef, useState } from 'react';
import { parseInput, summarizeCounts } from '../lib/contentParser.js';

const MODES = [
  { id: 'auto', label: 'Auto-detect' },
  { id: 'text', label: 'Text' },
  { id: 'link', label: 'URL Link' },
  { id: 'voice', label: 'Voice Note' },
];

function getSpeechRecognition() {
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export default function DropZone({
  value,
  onChange,
  mode,
  onModeChange,
  onGenerate,
  isGenerating,
  linkNotices,
}) {
  const charCount = value.length;
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef(null);
  const speechSupported = useMemo(() => Boolean(getSpeechRecognition()), []);

  const { counts } = useMemo(() => parseInput(value, mode), [value, mode]);
  const breakdown = summarizeCounts(counts);

  useEffect(() => {
    return () => recognitionRef.current?.stop();
  }, []);

  const toggleRecording = () => {
    if (isRecording) {
      recognitionRef.current?.stop();
      return;
    }

    const SpeechRecognition = getSpeechRecognition();
    if (!SpeechRecognition) return;

    const recognition = new SpeechRecognition();
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.lang = 'en-US';

    recognition.onresult = (event) => {
      let transcript = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        transcript += event.results[i][0].transcript;
      }
      if (transcript.trim()) {
        onChange(value ? `${value}\n\n${transcript.trim()}` : transcript.trim());
        onModeChange('voice');
      }
    };
    recognition.onerror = () => setIsRecording(false);
    recognition.onend = () => setIsRecording(false);

    recognitionRef.current = recognition;
    recognition.start();
    setIsRecording(true);
  };

  return (
    <section className="flex min-h-0 flex-1 flex-col rounded-2xl border border-white/10 bg-neutral-900/60 p-4 shadow-xl shadow-black/20 backdrop-blur">
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-sm font-semibold tracking-wide text-white">
            Knowledge &amp; Topic Drop Zone
          </h2>
          <p className="mt-0.5 truncate text-xs text-neutral-400">
            Paste links, raw thoughts, quotes, or case notes.
          </p>
        </div>
        <span className="shrink-0 rounded-full bg-white/5 px-2.5 py-1 text-[11px] tabular-nums text-neutral-400">
          {charCount.toLocaleString()} chars
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {MODES.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => onModeChange(m.id)}
            className={`rounded-full border px-3 py-2 text-xs font-medium transition active:scale-95 lg:py-1 lg:text-[11px] ${
              mode === m.id
                ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-300'
                : 'border-white/10 bg-white/[0.02] text-neutral-500 hover:border-white/20 hover:text-neutral-300'
            }`}
          >
            {m.label}
          </button>
        ))}

        <button
          type="button"
          onClick={toggleRecording}
          disabled={!speechSupported}
          title={speechSupported ? 'Dictate a voice note' : 'Voice input not supported in this browser'}
          className={`ml-auto inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-medium transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-30 lg:py-1 lg:text-[11px] ${
            isRecording
              ? 'border-red-400/50 bg-red-500/15 text-red-300'
              : 'border-white/10 bg-white/[0.02] text-neutral-400 hover:border-white/20 hover:text-neutral-200'
          }`}
        >
          <span className={`h-1.5 w-1.5 rounded-full ${isRecording ? 'animate-pulse bg-red-400' : 'bg-neutral-500'}`} />
          {isRecording ? 'Recording…' : 'Mic'}
        </button>
      </div>

      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={`e.g. "The map is not the territory — Korzybski" or a link to a paper on transformer scaling laws, or a note from today's board meeting...`}
        className="mt-3 min-h-0 w-full flex-1 resize-none rounded-xl border border-white/10 bg-neutral-950/70 p-4 text-base leading-relaxed text-neutral-100 placeholder:text-neutral-600 outline-none transition focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 lg:text-sm"
      />

      {linkNotices && linkNotices.length > 0 && (
        <div className="mt-2 space-y-1">
          {linkNotices.map((n) => (
            <p key={n.url} className="truncate text-[11px] text-amber-400/80" title={`${n.url} — ${n.message}`}>
              ⚠ Couldn't fetch {n.url} — {n.message}
            </p>
          ))}
        </div>
      )}

      <div className="mt-3 flex shrink-0 items-center justify-between gap-3">
        <p className="truncate text-xs text-neutral-500">
          {breakdown ? breakdown : value.trim() ? 'Ready to process.' : 'Drop something in to get started.'}
        </p>
        <button
          onClick={onGenerate}
          disabled={!value.trim() || isGenerating}
          className="group inline-flex shrink-0 items-center gap-2 rounded-xl bg-indigo-500 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-indigo-500/20 transition enabled:hover:bg-indigo-400 enabled:active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 lg:py-2.5"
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
