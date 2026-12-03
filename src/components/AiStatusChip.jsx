// Header chip answering "is AI live right now?" before you generate.
// Status comes from aiClient.getAiStatus() on load / after saving
// Settings, and is updated by real generations: a successful live call
// marks it verified, a failed one shows the error. Clicking it opens
// Settings, which is where you'd fix whatever it says.

const SOURCE_LABEL = { 'user-key': 'your key', proxy: 'server key' };

function describe(status) {
  if (status.mode === 'checking') {
    return { label: 'AI: checking…', tone: 'neutral', title: 'Checking which AI connection is available…' };
  }
  if (status.mode === 'offline') {
    return {
      label: 'AI off',
      tone: 'amber',
      title: `AI is off, so drafts will come from local mock templates.\n${status.reason}\n\nClick to open Settings.`,
    };
  }
  const source = SOURCE_LABEL[status.mode];
  if (status.lastError) {
    return {
      label: 'AI error',
      tone: 'red',
      source,
      title: `A key is set (${source}), but the last live call failed, so mock templates were used:\n${status.lastError}\n\nClick to open Settings.`,
    };
  }
  if (status.verified) {
    return { label: 'AI live', tone: 'emerald', source, title: `Live AI confirmed by your last generation (${source}).` };
  }
  return {
    label: 'AI ready',
    tone: 'emerald',
    source,
    title: `A key is configured (${source}). It's confirmed working after your first generation.`,
  };
}

const TONES = {
  neutral: { chip: 'border-white/10 bg-white/[0.03] text-neutral-400', dot: 'bg-neutral-500' },
  emerald: { chip: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300', dot: 'bg-emerald-400' },
  amber: { chip: 'border-amber-500/30 bg-amber-500/10 text-amber-300', dot: 'bg-amber-400' },
  red: { chip: 'border-red-500/30 bg-red-500/10 text-red-300', dot: 'bg-red-400' },
};

export default function AiStatusChip({ status, onClick }) {
  const { label, tone, source, title } = describe(status);
  const t = TONES[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      data-ai-mode={status.mode}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition hover:brightness-125 active:scale-95 ${t.chip}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${t.dot} ${tone === 'emerald' && status.verified ? 'animate-pulse' : ''}`} />
      {label}
      {source && <span className="hidden opacity-70 sm:inline">· {source}</span>}
    </button>
  );
}
