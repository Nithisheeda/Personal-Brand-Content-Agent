import { useMemo, useState } from 'react';
import { DRAFT_MODIFIERS } from '../lib/draftModifiers.js';
import { replaceHook, replaceCta } from '../lib/hookCta.js';
import { scoreEngagement } from '../lib/engagementScore.js';
import FeedPreviewModal from './FeedPreviewModal.jsx';
import ThreadUnpackModal from './ThreadUnpackModal.jsx';
import ImagePromptModal from './ImagePromptModal.jsx';

const X_LIMIT = 280;

const STYLE_META = {
  // Default/primary mode (App.jsx GEN_MODES.standard) — three platform-
  // native formats, not three angles of analysis. See VARIANT_LIMITS
  // below for each one's target length range and badge behavior.
  strategicInsight: {
    label: 'Strategic Insight',
    description: 'LinkedIn long-form — problem, reasoning, topic-specific CTA',
    accent: 'text-sky-300',
    dot: 'bg-sky-400',
    ring: 'ring-sky-500/20',
  },
  tacticalBreakdown: {
    label: 'Tactical Breakdown',
    description: 'X/thread-scannable — bullets, steps, immediate utility',
    accent: 'text-amber-300',
    dot: 'bg-amber-400',
    ring: 'ring-amber-500/20',
  },
  storyLesson: {
    label: 'Story & Lesson',
    description: 'Personal narrative — the human side, understated',
    accent: 'text-violet-300',
    dot: 'bg-violet-400',
    ring: 'ring-violet-500/20',
  },
  // Angle Matrix mode (App.jsx GEN_MODES.angleMatrix) — same core idea,
  // three psychological approaches to persuasion instead of three
  // analytical lenses. The `badge` field renders a distinct "Angle" pill
  // in the header so it's visually obvious this is a different mode.
  storyDriven: {
    label: 'Story-Driven',
    description: 'Narrative-first — a scene, an arc, the human stakes',
    accent: 'text-rose-300',
    dot: 'bg-rose-400',
    ring: 'ring-rose-500/20',
    badge: 'Story-Driven Angle',
  },
  dataAnalytical: {
    label: 'Data / Analytical',
    description: 'Evidence-first — numbers, base rates, structured reasoning',
    accent: 'text-sky-300',
    dot: 'bg-sky-400',
    ring: 'ring-sky-500/20',
    badge: 'Data/Analytical Angle',
  },
  contrarianBold: {
    label: 'Contrarian / Bold',
    description: 'Challenges the consensus reading, unhedged',
    accent: 'text-orange-300',
    dot: 'bg-orange-400',
    ring: 'ring-orange-500/20',
    badge: 'Contrarian/Bold Angle',
  },
};

const shareSupported = typeof navigator !== 'undefined' && typeof navigator.share === 'function';

// X/Twitter readiness tiers: comfortably under the 280 hard limit, close
// enough to the limit to warrant a second look, or over it outright.
const PLATFORM_READY_MAX = 240;
const TONE_CLASSES = {
  emerald: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  amber: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
  red: 'border-red-500/30 bg-red-500/10 text-red-300',
};

function getPlatformStatus(charCount) {
  if (charCount <= PLATFORM_READY_MAX) return { label: 'X-ready', tone: 'emerald' };
  if (charCount <= X_LIMIT) return { label: 'Near limit', tone: 'amber' };
  return { label: 'Over limit', tone: 'red' };
}

// Only Tactical Breakdown's target (200-400 chars) sits anywhere near the
// real single-tweet cap (280) — Strategic Insight (800-1,500) and
// Story & Lesson (400-700) both exceed it by design, since they're not
// meant to fit in one X post. Showing the X/280 "Over limit" badge on
// those two would just be permanent, meaningless red. Instead they get a
// neutral target-range chip: informational (are we roughly hitting the
// intended length?), never an alarm. `mode: 'x'` variants (Tactical
// Breakdown, and both Angle Matrix takes, via the fallback below) keep
// the existing X-readiness badge — still meaningful there.
const VARIANT_LIMITS = {
  strategicInsight: { mode: 'range', min: 800, max: 1500 },
  storyLesson: { mode: 'range', min: 400, max: 700 },
};

function getVariantLimit(variant) {
  return VARIANT_LIMITS[variant] || { mode: 'x' };
}

function getRangeStatus(charCount, min, max) {
  if (charCount === 0) return { label: `Target ${min.toLocaleString()}–${max.toLocaleString()}`, tone: 'neutral' };
  if (charCount >= min && charCount <= max) return { label: 'In target range', tone: 'emerald' };
  return { label: charCount < min ? 'Under target' : 'Over target', tone: 'amber' };
}

const RANGE_TONE_CLASSES = {
  neutral: 'border-white/10 bg-white/[0.03] text-neutral-400',
  emerald: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
  amber: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
};

function getScoreTone(score) {
  if (score >= 70) return 'emerald';
  if (score >= 40) return 'amber';
  return 'red';
}

export default function DraftCard({ variant, text, onChange, onToast, onRefine, onSwap, onUnpack, onSendWebhook, onGenerateImagePrompt }) {
  const meta = STYLE_META[variant];
  const [copied, setCopied] = useState(false);
  const [refining, setRefining] = useState(null); // modifier id currently in flight, or null
  const [swapping, setSwapping] = useState(null); // 'hook' | 'cta' currently in flight, or null
  const [swapOptions, setSwapOptions] = useState(null); // { kind, alternatives } | null
  const [previewOpen, setPreviewOpen] = useState(false);
  const [threadOpen, setThreadOpen] = useState(false);
  const [threadLoading, setThreadLoading] = useState(false);
  const [threadPosts, setThreadPosts] = useState([]);
  const [threadSource, setThreadSource] = useState(null);
  const [scoreOpen, setScoreOpen] = useState(false);
  const [sendingWebhook, setSendingWebhook] = useState(false);
  const [imagePromptOpen, setImagePromptOpen] = useState(false);
  const [imagePromptLoading, setImagePromptLoading] = useState(false);
  const [imagePromptText, setImagePromptText] = useState('');
  const [imagePromptSource, setImagePromptSource] = useState(null);

  const charCount = text.length;
  const wordCount = text.trim() ? text.trim().split(/\s+/).length : 0;
  const variantLimit = getVariantLimit(variant);
  const overLimit = variantLimit.mode === 'x' && charCount > X_LIMIT;
  const platformStatus = variantLimit.mode === 'x' ? getPlatformStatus(charCount) : null;
  const rangeStatus =
    variantLimit.mode === 'range' ? getRangeStatus(charCount, variantLimit.min, variantLimit.max) : null;
  const engagement = useMemo(() => scoreEngagement(text), [text]);
  const scoreTone = getScoreTone(engagement.score);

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
    onToast?.('Draft copied to clipboard');
    setTimeout(() => setCopied(false), 1600);
  };

  const handleShare = async () => {
    try {
      await navigator.share({ text });
    } catch (err) {
      // AbortError just means the user closed the native share sheet —
      // not a failure worth reporting.
      if (err?.name !== 'AbortError') {
        onToast?.('Share unavailable — copied instead');
        await handleCopy();
      }
    }
  };

  const handleRefine = async (modifierId) => {
    if (refining || !text.trim()) return;
    setRefining(modifierId);
    try {
      await onRefine?.(modifierId);
    } finally {
      setRefining(null);
    }
  };

  const handleSwapRequest = async (kind) => {
    if (swapping || !text.trim()) return;
    setSwapping(kind);
    setSwapOptions(null);
    try {
      const result = await onSwap?.(kind);
      if (result?.alternatives?.length) {
        setSwapOptions({ kind, alternatives: result.alternatives });
      } else {
        onToast?.('No alternatives available');
      }
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not generate alternatives');
    } finally {
      setSwapping(null);
    }
  };

  const applySwap = (alternative) => {
    if (!swapOptions) return;
    const newText = swapOptions.kind === 'hook' ? replaceHook(text, alternative) : replaceCta(text, alternative);
    onChange(newText);
    onToast?.(swapOptions.kind === 'hook' ? 'Hook swapped' : 'CTA swapped');
    setSwapOptions(null);
  };

  const handleUnpack = async () => {
    if (threadLoading || !text.trim()) return;
    setThreadOpen(true);
    setThreadLoading(true);
    setThreadPosts([]);
    setThreadSource(null);
    try {
      const result = await onUnpack?.();
      setThreadPosts(result?.posts || []);
      setThreadSource(result?.source);
      if (result?.error) onToast?.('Thread generated (mock — AI unavailable)');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not unpack thread');
      setThreadOpen(false);
    } finally {
      setThreadLoading(false);
    }
  };

  const handleSendWebhook = async () => {
    if (sendingWebhook || !text.trim()) return;
    setSendingWebhook(true);
    try {
      await onSendWebhook?.();
      onToast?.('Sent via webhook');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Webhook send failed');
    } finally {
      setSendingWebhook(false);
    }
  };

  const handleGenerateImagePrompt = async () => {
    if (imagePromptLoading || !text.trim()) return;
    setImagePromptOpen(true);
    setImagePromptLoading(true);
    setImagePromptText('');
    setImagePromptSource(null);
    try {
      const result = await onGenerateImagePrompt?.();
      setImagePromptText(result?.prompt || '');
      setImagePromptSource(result?.source);
      if (result?.error) onToast?.('Image prompt generated (mock — AI unavailable)');
    } catch (err) {
      onToast?.(err instanceof Error ? err.message : 'Could not generate image prompt');
      setImagePromptOpen(false);
    } finally {
      setImagePromptLoading(false);
    }
  };

  return (
    <div className={`flex h-full min-h-0 min-w-0 flex-col rounded-2xl border border-white/10 bg-neutral-900/60 shadow-xl shadow-black/20 ring-1 ${meta.ring}`}>
      <div className="flex shrink-0 items-start justify-between gap-2 border-b border-white/5 px-4 py-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${meta.dot}`} />
            <h3 className={`truncate text-sm font-semibold ${meta.accent}`}>{meta.label}</h3>
          </div>
          <p className="mt-0.5 truncate text-[11px] text-neutral-500">{meta.description}</p>
        </div>
        {meta.badge && (
          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-medium ${meta.accent} border-current/25 bg-current/10`}
          >
            {meta.badge}
          </span>
        )}
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-white/5 px-4 py-2">
        {DRAFT_MODIFIERS.map((modifier) => (
          <button
            key={modifier.id}
            type="button"
            onClick={() => handleRefine(modifier.id)}
            disabled={Boolean(refining) || !text.trim()}
            title={modifier.instruction}
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.02] px-2.5 py-1.5 text-[11px] font-medium text-neutral-400 transition hover:border-white/20 hover:text-neutral-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 lg:py-1"
          >
            {refining === modifier.id && (
              <svg className="h-3 w-3 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
            )}
            {modifier.label}
          </button>
        ))}

        <span className="mx-0.5 h-3.5 w-px shrink-0 bg-white/10" />

        {['hook', 'cta'].map((kind) => (
          <button
            key={kind}
            type="button"
            onClick={() => handleSwapRequest(kind)}
            disabled={Boolean(swapping) || !text.trim()}
            title={kind === 'hook' ? 'Generate 3 alternative opening hooks' : 'Generate 3 alternative closing CTAs'}
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.02] px-2.5 py-1.5 text-[11px] font-medium text-neutral-400 transition hover:border-white/20 hover:text-neutral-200 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 lg:py-1"
          >
            {swapping === kind && (
              <svg className="h-3 w-3 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
            )}
            {kind === 'hook' ? 'Swap Hook' : 'Swap CTA'}
          </button>
        ))}
      </div>

      {swapOptions && (
        <div className="flex shrink-0 flex-col gap-1.5 border-b border-white/5 bg-white/[0.02] px-4 py-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-medium uppercase tracking-wider text-neutral-500">
              Pick a new {swapOptions.kind === 'hook' ? 'hook' : 'CTA'}
            </p>
            <button
              type="button"
              onClick={() => setSwapOptions(null)}
              className="text-[11px] text-neutral-500 transition hover:text-neutral-300"
            >
              Cancel
            </button>
          </div>
          {swapOptions.alternatives.map((alt, i) => (
            <button
              key={i}
              type="button"
              onClick={() => applySwap(alt)}
              className="rounded-lg border border-white/10 bg-neutral-950/60 px-3 py-2 text-left text-xs leading-relaxed text-neutral-300 transition hover:border-indigo-400/40 hover:bg-indigo-500/[0.06] hover:text-neutral-100 active:scale-[0.99]"
            >
              {alt}
            </button>
          ))}
        </div>
      )}

      <textarea
        value={text}
        onChange={(e) => onChange(e.target.value)}
        className="min-h-0 flex-1 resize-none overflow-y-auto bg-transparent px-4 py-2.5 text-base leading-relaxed text-neutral-200 outline-none placeholder:text-neutral-600 lg:text-sm"
      />

      {scoreOpen && (
        <div className="flex shrink-0 flex-col gap-1.5 border-t border-white/5 bg-white/[0.02] px-4 py-2.5">
          <div className="flex items-center justify-between">
            <p className="text-[10px] font-medium uppercase tracking-wider text-neutral-500">
              Engagement Scorecard — {engagement.score}/100
            </p>
            <button
              type="button"
              onClick={() => setScoreOpen(false)}
              className="text-[11px] text-neutral-500 transition hover:text-neutral-300"
            >
              Close
            </button>
          </div>
          {engagement.breakdown.length === 0 ? (
            <p className="text-[11px] text-neutral-500">No text yet.</p>
          ) : (
            <ul className="space-y-1">
              {engagement.breakdown.map((b) => (
                <li key={b.label}>
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-neutral-300">{b.label}</span>
                    <span className="text-[11px] tabular-nums text-neutral-500">
                      {b.points}/{b.max}
                    </span>
                  </div>
                  <p className="text-[10px] leading-snug text-neutral-500">{b.note}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/5 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {variantLimit.mode === 'x' ? (
            <>
              <span
                className={`counter text-[11px] tabular-nums ${
                  overLimit ? 'font-medium text-red-400' : 'text-neutral-500'
                }`}
              >
                {charCount} / {X_LIMIT} · {wordCount}w
              </span>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${TONE_CLASSES[platformStatus.tone]}`}>
                {platformStatus.label}
              </span>
            </>
          ) : (
            <>
              <span className="counter text-[11px] tabular-nums text-neutral-500">
                {charCount.toLocaleString()} chars · {wordCount}w
              </span>
              <span className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${RANGE_TONE_CLASSES[rangeStatus.tone]}`}>
                {rangeStatus.label}
              </span>
            </>
          )}

          <button
            type="button"
            onClick={() => setScoreOpen((o) => !o)}
            title="Tap for the engagement scorecard breakdown"
            className={`rounded-full border px-2 py-0.5 text-[10px] font-medium transition active:scale-95 ${TONE_CLASSES[scoreTone]}`}
          >
            Score {engagement.score}
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleGenerateImagePrompt}
            disabled={imagePromptLoading || !text.trim()}
            title="Generate a tailored Midjourney/DALL-E/Canva visual prompt for this draft's hook"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-medium text-neutral-300 transition hover:border-white/20 hover:bg-white/[0.06] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 lg:py-1.5"
          >
            {imagePromptLoading ? (
              <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
            ) : (
              <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M4 3.5A1.5 1.5 0 015.5 2h9A1.5 1.5 0 0116 3.5v13a1.5 1.5 0 01-1.5 1.5h-9A1.5 1.5 0 014 16.5v-13zm2.5 2a1 1 0 100 2 1 1 0 000-2zm7.5 9-3.5-4.5-2 2.5-1.5-1.5L5 16h9z" clipRule="evenodd" />
              </svg>
            )}
            <span className="hidden sm:inline">Image Prompt</span>
          </button>

          <button
            onClick={handleSendWebhook}
            disabled={sendingWebhook || !text.trim()}
            title="POST this draft to your configured Publish Webhook URL"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-medium text-neutral-300 transition hover:border-white/20 hover:bg-white/[0.06] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 lg:py-1.5"
          >
            {sendingWebhook ? (
              <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
            ) : (
              <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M12.577 4.878a.75.75 0 01.919-.53l4.78 1.281a.75.75 0 01.53.919l-1.281 4.78a.75.75 0 01-1.449-.387l.81-3.022-4.34 4.34a.75.75 0 11-1.061-1.06l4.34-4.34-3.021.81a.75.75 0 01-.925-.79zM6.75 9.25a.75.75 0 01.75.75v6.5a.75.75 0 01-.75.75h-4A1.75 1.75 0 011 15.5v-9A1.75 1.75 0 012.75 4.75h6.5a.75.75 0 010 1.5h-6.5a.25.25 0 00-.25.25v9c0 .138.112.25.25.25h3.25v-5.75a.75.75 0 01.75-.75z" clipRule="evenodd" />
              </svg>
            )}
            <span className="hidden sm:inline">Webhook</span>
          </button>

          <button
            onClick={handleUnpack}
            disabled={threadLoading || !text.trim()}
            title="Atomize this draft into a 3-5 post numbered thread"
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-medium text-neutral-300 transition hover:border-white/20 hover:bg-white/[0.06] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 lg:py-1.5"
          >
            {threadLoading ? (
              <svg className="h-3.5 w-3.5 animate-spin" viewBox="0 0 24 24" fill="none">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
              </svg>
            ) : (
              <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                <path fillRule="evenodd" d="M4 4a2 2 0 00-2 2v1.5a.5.5 0 001 0V6a1 1 0 011-1h1.5a.5.5 0 000-1H4zM14.5 4a.5.5 0 000 1H16a1 1 0 011 1v1.5a.5.5 0 001 0V6a2 2 0 00-2-2h-1.5zM4 16.5a.5.5 0 00.5.5H6a.5.5 0 000-1H4.5a1 1 0 01-1-1v-1a.5.5 0 00-1 0V15a2 2 0 002 2v-.5zM17.5 14a.5.5 0 00-.5.5V15a1 1 0 01-1 1h-1.5a.5.5 0 000 1H16a2 2 0 002-2v-.5a.5.5 0 00-.5-.5zM7 8a1 1 0 011-1h4a1 1 0 011 1v4a1 1 0 01-1 1H8a1 1 0 01-1-1V8z" clipRule="evenodd" />
              </svg>
            )}
            <span className="hidden sm:inline">Unpack Thread</span>
          </button>

          <button
            onClick={() => setPreviewOpen(true)}
            disabled={!text.trim()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-medium text-neutral-300 transition hover:border-white/20 hover:bg-white/[0.06] active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 lg:py-1.5"
          >
            <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
              <path d="M10 12.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z" />
              <path fillRule="evenodd" d="M.664 10.59a1.651 1.651 0 010-1.186A10.004 10.004 0 0110 3c4.257 0 7.893 2.66 9.336 6.41.147.381.146.804 0 1.186A10.004 10.004 0 0110 17c-4.257 0-7.893-2.66-9.336-6.41zM14 10a4 4 0 11-8 0 4 4 0 018 0z" clipRule="evenodd" />
            </svg>
            <span className="hidden sm:inline">Preview</span>
          </button>

          {shareSupported && (
            <button
              onClick={handleShare}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2 text-xs font-medium text-neutral-300 transition hover:border-white/20 hover:bg-white/[0.06] active:scale-95 lg:py-1.5"
            >
              <svg className="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor">
                <path d="M13 4.5a2.5 2.5 0 11.702 1.737L6.97 9.604a2.518 2.518 0 010 .792l6.733 3.367a2.5 2.5 0 11-.671 1.341l-6.733-3.367a2.5 2.5 0 110-3.474l6.733-3.367A2.5 2.5 0 0113 4.5z" />
              </svg>
              <span className="hidden sm:inline">Share</span>
            </button>
          )}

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
                <span className="hidden sm:inline">Copy Draft</span>
                <span className="sm:hidden">Copy</span>
              </>
            )}
          </button>
        </div>
      </div>

      <FeedPreviewModal
        open={previewOpen}
        onClose={() => setPreviewOpen(false)}
        text={text}
        label={meta.label}
        variant={variant}
      />
      <ThreadUnpackModal
        open={threadOpen}
        onClose={() => setThreadOpen(false)}
        posts={threadPosts}
        loading={threadLoading}
        source={threadSource}
        onToast={onToast}
      />
      <ImagePromptModal
        open={imagePromptOpen}
        onClose={() => setImagePromptOpen(false)}
        prompt={imagePromptText}
        loading={imagePromptLoading}
        source={imagePromptSource}
        onToast={onToast}
      />
    </div>
  );
}
