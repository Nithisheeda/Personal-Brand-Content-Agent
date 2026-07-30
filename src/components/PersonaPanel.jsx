const ALL_INTERESTS = ['AI/Technology', 'Philosophy', 'Business Case Studies'];
const ALL_TONES = ['Concise', 'Analytical', 'High Emotional Intelligence'];

function Pill({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition ${
        active
          ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-300'
          : 'border-white/10 bg-white/[0.02] text-neutral-500 hover:border-white/20 hover:text-neutral-300'
      }`}
    >
      {children}
    </button>
  );
}

export default function PersonaPanel({ persona, onChange, open, onToggle }) {
  const toggleInterest = (interest) => {
    const has = persona.interests.includes(interest);
    onChange({
      ...persona,
      interests: has
        ? persona.interests.filter((i) => i !== interest)
        : [...persona.interests, interest],
    });
  };

  const toggleTone = (tone) => {
    const has = persona.tones.includes(tone);
    onChange({
      ...persona,
      tones: has ? persona.tones.filter((t) => t !== tone) : [...persona.tones, tone],
    });
  };

  return (
    <section className="rounded-2xl border border-white/10 bg-neutral-900/60 shadow-xl shadow-black/20 backdrop-blur">
      <button
        onClick={onToggle}
        className="flex w-full items-center justify-between gap-3 px-5 py-4"
      >
        <div className="text-left">
          <h2 className="text-sm font-semibold tracking-wide text-white">
            Persona &amp; Interest Context
          </h2>
          <p className="mt-0.5 text-xs text-neutral-400">
            The lens your drafts get generated through.
          </p>
        </div>
        <svg
          className={`h-4 w-4 shrink-0 text-neutral-500 transition-transform ${open ? 'rotate-180' : ''}`}
          viewBox="0 0 20 20"
          fill="currentColor"
        >
          <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 111.08 1.04l-4.25 4.25a.75.75 0 01-1.08 0L5.21 8.27a.75.75 0 01.02-1.06z" clipRule="evenodd" />
        </svg>
      </button>

      {open && (
        <div className="space-y-4 border-t border-white/5 px-5 pb-5 pt-4">
          <div>
            <label className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">
              Voice
            </label>
            <textarea
              value={persona.voiceNote}
              onChange={(e) => onChange({ ...persona, voiceNote: e.target.value })}
              rows={2}
              className="mt-1.5 w-full resize-none rounded-lg border border-white/10 bg-neutral-950/70 p-2.5 text-xs leading-relaxed text-neutral-200 outline-none transition focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div>
            <label className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">
              Tone
            </label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {ALL_TONES.map((tone) => (
                <Pill key={tone} active={persona.tones.includes(tone)} onClick={() => toggleTone(tone)}>
                  {tone}
                </Pill>
              ))}
            </div>
          </div>

          <div>
            <label className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">
              Interests
            </label>
            <div className="mt-1.5 flex flex-wrap gap-2">
              {ALL_INTERESTS.map((interest) => (
                <Pill key={interest} active={persona.interests.includes(interest)} onClick={() => toggleInterest(interest)}>
                  {interest}
                </Pill>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

export { ALL_INTERESTS, ALL_TONES };
