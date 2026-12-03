import { useState } from 'react';
import TagInput from './TagInput.jsx';
import PersonaStarterModal from './PersonaStarterModal.jsx';

const INTEREST_SUGGESTIONS = [
  'AI/Technology',
  'Philosophy',
  'Business Case Studies',
  'Startups',
  'Product Strategy',
  'Behavioral Economics',
  'Science Fiction',
  'History',
];

const TONE_SUGGESTIONS = [
  'Concise',
  'Analytical',
  'High Emotional Intelligence',
  'Direct',
  'Warm',
  'Contrarian',
  'Playful',
  'Understated',
];

const MENTAL_MODEL_SUGGESTIONS = [
  'First-principles thinking',
  'Systems thinking',
  'Second-order effects',
  'Inversion',
  'Occam\'s razor',
  'Compounding',
  'Antifragility',
];

// Compact popover — expands over the drop zone instead of pushing it down,
// so the studio layout stays scroll-free even with a full persona open.
export default function PersonaPanel({ persona, onChange, open, onToggle, onToast }) {
  const setTags = (key) => (tags) => onChange({ ...persona, [key]: tags });
  const [starterOpen, setStarterOpen] = useState(false);

  return (
    <div className="relative shrink-0">
      {/* Starter lives on the always-visible bar: tucked inside the
          expanded panel it could be scrolled out of sight. */}
      <div className="flex w-full items-center gap-2 rounded-xl border border-white/10 bg-neutral-900/60 pr-2 shadow-lg shadow-black/20 backdrop-blur transition hover:border-white/20">
        <button onClick={onToggle} className="flex min-w-0 flex-1 items-center gap-2 py-2.5 pl-4 text-left">
          <span className="shrink-0 whitespace-nowrap text-xs font-semibold tracking-wide text-white">Persona Presets</span>
          <span className="truncate text-[11px] text-neutral-500">
            {persona.interests.length + persona.tones.length + persona.mentalModels.length} tags active
          </span>
        </button>
        <button
          type="button"
          onClick={() => setStarterOpen(true)}
          title="Start from a template, or answer 5 quick questions"
          className="shrink-0 rounded-full border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] font-medium text-indigo-300 transition hover:border-indigo-400/50 hover:bg-indigo-500/20 active:scale-95"
        >
          ✦ Persona Starter
        </button>
        <button type="button" onClick={onToggle} aria-label={open ? 'Collapse persona' : 'Expand persona'} className="shrink-0 p-1.5">
          <svg
            className={`h-4 w-4 text-neutral-500 transition-transform ${open ? 'rotate-180' : ''}`}
            viewBox="0 0 20 20"
            fill="currentColor"
          >
            <path fillRule="evenodd" d="M5.23 7.21a.75.75 0 011.06.02L10 10.94l3.71-3.71a.75.75 0 111.08 1.04l-4.25 4.25a.75.75 0 01-1.08 0L5.21 8.27a.75.75 0 01.02-1.06z" clipRule="evenodd" />
          </svg>
        </button>
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-full z-20 mt-2 max-h-[70vh] space-y-4 overflow-y-auto rounded-2xl border border-white/10 bg-neutral-900/95 p-4 shadow-2xl shadow-black/40 backdrop-blur">
          <button
            type="button"
            onClick={() => setStarterOpen(true)}
            className="flex w-full items-center justify-between gap-3 rounded-xl border border-indigo-400/25 bg-indigo-500/[0.07] px-3 py-2.5 text-left transition hover:border-indigo-400/45 hover:bg-indigo-500/[0.12]"
          >
            <span>
              <span className="block text-xs font-semibold text-indigo-200">Not sure what to put here?</span>
              <span className="block text-[11px] text-indigo-300/70">Use the Persona Starter — a template or 5 quick questions.</span>
            </span>
            <span className="shrink-0 text-xs font-medium text-indigo-300">Start →</span>
          </button>

          <TagInput
            label="Core Interests & Topics"
            description="What you naturally gravitate toward writing about."
            tags={persona.interests}
            onChange={setTags('interests')}
            suggestions={INTEREST_SUGGESTIONS}
            placeholder="e.g. Distributed systems"
          />

          <TagInput
            label="Voice & Tone Drivers"
            description="How it should sound — not what it's about."
            tags={persona.tones}
            onChange={setTags('tones')}
            suggestions={TONE_SUGGESTIONS}
            placeholder="e.g. Skeptical"
          />

          <TagInput
            label="Mental Models / Beliefs"
            description="Recurring lenses you view problems through."
            tags={persona.mentalModels}
            onChange={setTags('mentalModels')}
            suggestions={MENTAL_MODEL_SUGGESTIONS}
            placeholder="e.g. Second-order effects"
          />

          <div>
            <label className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">
              Anti-Patterns / Negative Rules
            </label>
            <p className="mt-0.5 text-[11px] text-neutral-600">
              Things drafts should never do — phrases, clichés, or habits to avoid.
            </p>
            <textarea
              value={persona.antiPatterns}
              onChange={(e) => onChange({ ...persona, antiPatterns: e.target.value })}
              rows={3}
              placeholder={`e.g. no jargon, no "In today's world...", no engagement bait`}
              className="mt-1.5 w-full resize-none rounded-lg border border-white/10 bg-neutral-950/70 p-2.5 text-base leading-relaxed text-neutral-200 outline-none transition focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 lg:text-xs"
            />
          </div>
        </div>
      )}

      <PersonaStarterModal
        open={starterOpen}
        onClose={() => setStarterOpen(false)}
        onApply={(next) => onChange({ ...persona, ...next })}
        onToast={onToast}
      />
    </div>
  );
}
