import { useState } from 'react';

// Multi-Platform Mobile Feed Preview Modal: renders a draft the way it
// would actually look dropped into a mobile feed, not just as raw text in
// a textarea — including where each platform's "See more" truncation cuts
// off the hook, since that's invisible in a plain editor.

// LinkedIn's mobile feed clips a post to roughly this many characters
// before showing "...see more" — approximate (LinkedIn doesn't publish an
// exact figure and it varies slightly by device), but close enough to be a
// useful proxy for "will my hook actually survive the fold."
const LINKEDIN_VISIBLE_CHARS = 140;

// X's classic single-post limit — anything longer needs to become a
// numbered thread to preview realistically.
const TWEET_LIMIT = 280;

const TABS = [
  { id: 'linkedin', label: 'LinkedIn Feed' },
  { id: 'x', label: 'X Thread' },
  { id: 'markdown', label: 'Markdown' },
];

function splitIntoTweets(text) {
  const paragraphs = text.split(/\n\n+/).filter(Boolean);
  const tweets = [];

  for (const para of paragraphs) {
    if (para.length <= TWEET_LIMIT) {
      tweets.push(para);
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length > TWEET_LIMIT) {
        tweets.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) tweets.push(current);
  }

  return tweets.length ? tweets : [text];
}

function LinkedInPreview({ text }) {
  const [expanded, setExpanded] = useState(false);
  const truncated = text.length > LINKEDIN_VISIBLE_CHARS && !expanded;
  const visible = truncated ? text.slice(0, LINKEDIN_VISIBLE_CHARS).trimEnd() : text;

  return (
    <div className="mx-auto w-full max-w-[380px] rounded-xl border border-white/10 bg-white p-3 text-neutral-900 shadow-lg">
      <div className="flex items-center gap-2.5">
        <div className="h-11 w-11 shrink-0 rounded-full bg-gradient-to-br from-indigo-400 to-violet-500" />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-neutral-900">You</p>
          <p className="truncate text-xs text-neutral-500">Your headline here · 2h · 🌐</p>
        </div>
      </div>
      <p className="mt-2.5 whitespace-pre-wrap text-[13px] leading-normal text-neutral-800">
        {visible}
        {truncated && (
          <>
            {'... '}
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="font-semibold text-neutral-500 hover:underline"
            >
              see more
            </button>
          </>
        )}
      </p>
      <div className="mt-3 flex items-center justify-between border-t border-neutral-200 pt-2 text-[11px] text-neutral-500">
        <span>👍 ❤️ 💡 24</span>
        <span>8 comments</span>
      </div>
      <div className="mt-1.5 flex items-center justify-around border-t border-neutral-200 pt-1.5 text-xs font-medium text-neutral-500">
        <span>Like</span>
        <span>Comment</span>
        <span>Repost</span>
        <span>Send</span>
      </div>
      {truncated && (
        <p className="mt-2 rounded-md bg-amber-50 px-2 py-1 text-[10px] font-medium text-amber-700">
          Fold falls here — {LINKEDIN_VISIBLE_CHARS} of {text.length} chars visible before "see more."
        </p>
      )}
    </div>
  );
}

function XThreadPreview({ text }) {
  const tweets = splitIntoTweets(text);

  return (
    <div className="mx-auto w-full max-w-[380px] space-y-0">
      {tweets.map((tweet, i) => (
        <div key={i} className="flex gap-2.5 rounded-xl border border-white/10 bg-black px-3 py-3">
          <div className="flex shrink-0 flex-col items-center">
            <div className="h-9 w-9 rounded-full bg-gradient-to-br from-sky-400 to-blue-600" />
            {i < tweets.length - 1 && <div className="mt-1 w-px flex-1 bg-white/15" />}
          </div>
          <div className="min-w-0 flex-1 pb-1">
            <div className="flex items-center gap-1 text-[13px]">
              <span className="font-semibold text-white">You</span>
              <span className="text-neutral-500">@you · {i + 1}/{tweets.length}</span>
            </div>
            <p className="mt-0.5 whitespace-pre-wrap text-[13px] leading-normal text-neutral-100">{tweet}</p>
            <p
              className={`mt-1 text-[10px] tabular-nums ${
                tweet.length > TWEET_LIMIT ? 'font-medium text-red-400' : 'text-neutral-600'
              }`}
            >
              {tweet.length} / {TWEET_LIMIT}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}

function MarkdownPreview({ text }) {
  return (
    <div className="mx-auto w-full max-w-[420px] rounded-xl border border-white/10 bg-neutral-950 p-4">
      <pre className="whitespace-pre-wrap break-words font-mono text-[12.5px] leading-relaxed text-neutral-300">
        {text}
      </pre>
    </div>
  );
}

// Default tab per variant: Tactical Breakdown is thread-native, so its
// preview should open straight to the X Thread tab; every other variant
// (including Strategic Insight, whose 140-char fold is the whole point of
// wiring this) defaults to the LinkedIn tab.
function defaultTabFor(variant) {
  return variant === 'tacticalBreakdown' ? 'x' : 'linkedin';
}

export default function FeedPreviewModal({ open, onClose, text, label, variant }) {
  const [tab, setTab] = useState(() => defaultTabFor(variant));

  if (!open) return null;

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
            <h2 className="text-sm font-semibold text-white">Feed Preview</h2>
            <p className="mt-0.5 text-[11px] text-neutral-500">{label}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close preview"
            className="-m-1.5 rounded-lg p-1.5 text-neutral-500 transition hover:text-white"
          >
            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
            </svg>
          </button>
        </div>

        <div className="flex shrink-0 gap-1.5 border-b border-white/5 px-5 py-2.5">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                tab === t.id
                  ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-300'
                  : 'border-white/10 bg-white/[0.02] text-neutral-500 hover:border-white/20 hover:text-neutral-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto bg-neutral-950/40 px-5 py-5">
          {tab === 'linkedin' && <LinkedInPreview text={text} />}
          {tab === 'x' && <XThreadPreview text={text} />}
          {tab === 'markdown' && <MarkdownPreview text={text} />}
        </div>
      </div>
    </div>
  );
}
