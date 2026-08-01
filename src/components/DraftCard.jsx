import { useState } from 'react';

const X_LIMIT = 280;

const STYLE_META = {
  analytical: {
    label: 'The Analytical Take',
    description: 'Factual, structured, case-study style',
    accent: 'text-sky-300',
    dot: 'bg-sky-400',
    ring: 'ring-sky-500/20',
  },
  philosophical: {
    label: 'The Philosophical Take',
    description: 'Reflective, human-centric, deep-perspective',
    accent: 'text-violet-300',
    dot: 'bg-violet-400',
    ring: 'ring-violet-500/20',
  },
  punchy: {
    label: 'The Punchy Builder Take',
    description: 'Direct, bold, tech/action-focused',
    accent: 'text-amber-300',
    dot: 'bg-amber-400',
    ring: 'ring-amber-500/20',
  },
};

export default function DraftCard({ variant, text, onChange }) {
  const meta = STYLE_META[variant];
  const [copied, setCopied] = useState(false);

  const charCount = text.length;
  const overLimit = charCount > X_LIMIT;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Fallback for environments without Clipboard API permissions.
      const el = document.createElement('textarea');
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className={`flex h-full min-h-0 flex-col rounded-2xl border border-white/10 bg-neutral-900/60 shadow-xl shadow-black/20 ring-1 ${meta.ring}`}>
      <div className="flex shrink-0 items-start justify-between gap-2 border-b border-white/5 px-4 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dot}`} />
            <h3 className={`truncate text-sm font-semibold ${meta.accent}`}>{meta.label}</h3>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-neutral-500">{meta.description}</p>
        </div>
      </div>

      <textarea
        value={text}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-0 flex-1 resize-none overflow-y-auto bg-transparent px-4 py-2.5 text-base leading-relaxed text-neutral-200 outline-none placeholder:text-neutral-600 lg:text-sm"
      />

      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-white/5 px-4 py-2.5">
        <span
          className={`counter text-[11px] tabular-nums ${
            overLimit ? 'font-medium text-red-400' : 'text-neutral-500'
          }`}
        >
          {charCount} / {X_LIMIT}
        </span>

        <button
          onClick={handleCopy}
          className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition active:scale-95 lg:py-1.5 ${
            copied
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300'
              : 'border-white/10 bg-white/[0.03] text-neutral-300 hover:border-white/20 hover:bg-white/[0.06]'
          }`}
        >
          {copied ? (
            <>
              <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M16.704 4.153a.75.75 0 01.143 1.052l-8 10.5a.75.75 0 01-1.127.075l-4.5-4.5a.75.75 0 011.06-1.06l3.894 3.893 7.48-9.817a.75.75 0 011.05-.143z" clipRule="evenodd" />
              </svg>
              Copied
            </>
          ) : (
            <>
              <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                <path d="M7 3.5A1.5 1.5 0 018.5 2h3.879a1.5 1.5 0 011.06.44l3.122 3.12A1.5 1.5 0 0117 6.622V12.5a1.5 1.5 0 01-1.5 1.5h-1v-3.379a3 3 0 00-.879-2.121L10.5 5.379A3 3 0 008.379 4.5H7v-1z" />
                <path d="M4.5 6A1.5 1.5 0 003 7.5v9A1.5 1.5 0 004.5 18h8a1.5 1.5 0 001.5-1.5V9.62a1.5 1.5 0 00-.44-1.06L10.44 5.44A1.5 1.5 0 009.38 5H4.5z" />
              </svg>
              <span className="hidden sm:inline">Copy to Clipboard</span>
              <span className="sm:hidden">Copy</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
}
