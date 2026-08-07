import { useEffect, useMemo, useRef, useState } from 'react';
import { parseInput, summarizeCounts } from '../lib/contentParser.js';

const MODES = [
  { id: 'auto', label: 'Auto-detect' },
  { id: 'text', label: 'Text' },
  { id: 'link', label: 'URL Link' },
  { id: 'voice', label: 'Voice Note' },
];

const GEN_MODES = [
  { id: 'standard', label: 'Platform Formats', description: 'Strategic Insight, Tactical Breakdown, Story & Lesson' },
  { id: 'angleMatrix', label: 'Angle Matrix', description: 'Story-Driven, Data/Analytical, Contrarian/Bold' },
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
  genMode,
  onGenModeChange,
}) {
  const charCount = value.length;
  const [isRecording, setIsRecording] = useState(false);
  const recognitionRef = useRef(null);
  const speechSupported = useMemo(() => Boolean(getSpeechRecognition()), []);

  const { counts } = useMemo(() => parseInput(value, mode), [value, mode]);
  const breakdown = summarizeCounts(counts);

  // Notices are keyed by URL and dismissible individually; a fresh set of
  // notices (new generation run) clears any previous dismissals.
  const [dismissedUrls, setDismissedUrls] = useState(() => new Set());
  useEffect(() => {
    setDismissedUrls(new Set());
  }, [linkNotices]);
  const visibleNotices = (linkNotices || []).filter((n) => !dismissedUrls.has(n.url));
  const dismissNotice = (url) => setDismissedUrls((prev) => new Set(prev).add(url));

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

      {onGenModeChange && (
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5" role="radiogroup" aria-label="Generation mode">
          <span className="shrink-0 text-[10px] font-medium uppercase tracking-wider text-neutral-600">Mode</span>
          {GEN_MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={genMode === m.id}
              title={m.description}
              onClick={() => onGenModeChange(m.id)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-95 lg:py-1 lg:text-[11px] ${
                genMode === m.id
                  ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-300'
                  : 'border-white/10 bg-white/[0.02] text-neutral-500 hover:border-white/20 hover:text-neutral-300'
              }`}
            >
              {m.label}
            </button>
          ))}
        </div>
      )}

      <textarea
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={`e.g. "The map is not the territory — Korzybski" or a link to a paper on transformer scaling laws, or a note from today's board meeting...`}
        className="mt-3 min-h-0 w-full flex-1 resize-none rounded-xl border border-white/10 bg-neutral-950/70 p-4 text-base leading-relaxed text-neutral-100 placeholder:text-neutral-600 outline-none transition focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 lg:text-sm"
      />

      {visibleNotices.length > 0 && (
        <div className="mt-2 flex flex-col gap-1.5">
          {visibleNotices.map((n) => (
            <div
              key={n.url}
              className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2"
              title={`${n.url} — ${n.message}`}
            >
              <svg className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M8.485 2.495c.673-1.167 2.357-1.167 3.03 0l6.28 10.875c.673 1.167-.17 2.625-1.516 2.625H3.72c-1.347 0-2.189-1.458-1.515-2.625L8.485 2.495zM10 6a.75.75 0 01.75.75v3.5a.75.75 0 01-1.5 0v-3.5A.75.75 0 0110 6zm0 8a1 1 0 100-2 1 1 0 000 2z"
                  clipRule="evenodd"
                />
              </svg>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-medium leading-snug text-amber-300">
                  URL content restricted — draft generated from provided text snippet.
                </p>
                <p className="mt-0.5 truncate text-[10px] text-amber-400/70">{n.url}</p>
              </div>
              <button
                type="button"
                onClick={() => dismissNotice(n.url)}
                aria-label="Dismiss notice"
                className="-m-1 shrink-0 rounded-full p-1 leading-none text-amber-400/70 transition hover:text-amber-200"
              >
                ×
              </button>
            </div>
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
