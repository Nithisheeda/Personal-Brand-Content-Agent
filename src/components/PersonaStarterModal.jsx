import { useState } from 'react';
import { PERSONA_TEMPLATES, STARTER_QUESTIONS, STARTER_TONE_OPTIONS } from '../lib/personaTemplates.js';
import { generatePersonaFromAnswers } from '../lib/generateDrafts.js';

const EMPTY_ANSWERS = { build: '', audience: '', annoyances: '', rule: '', tones: [] };

function Chips({ items }) {
  if (!items.length) return <p className="text-[11px] text-neutral-600">—</p>;
  return (
    <div className="flex flex-wrap gap-1.5">
      {items.map((t) => (
        <span key={t} className="rounded-full border border-indigo-400/30 bg-indigo-500/10 px-2.5 py-1 text-[11px] text-indigo-200">
          {t}
        </span>
      ))}
    </div>
  );
}

// Persona Starter: for when you don't yet know your own interests, mental
// models or anti-patterns. Either start from a template, or answer five
// plain questions and let the persona be built from your answers. Always
// previews before applying, and applying replaces the current persona.
export default function PersonaStarterModal({ open, onClose, onApply, onToast }) {
  const [step, setStep] = useState('choose'); // 'choose' | 'questions' | 'preview'
  const [answers, setAnswers] = useState(EMPTY_ANSWERS);
  const [generating, setGenerating] = useState(false);
  const [preview, setPreview] = useState(null); // { persona, label }

  if (!open) return null;

  const close = () => {
    setStep('choose');
    setAnswers(EMPTY_ANSWERS);
    setPreview(null);
    onClose();
  };

  const toggleTone = (tone) =>
    setAnswers((a) => ({
      ...a,
      tones: a.tones.includes(tone) ? a.tones.filter((t) => t !== tone) : [...a.tones, tone],
    }));

  const hasAnswers = answers.build.trim() || answers.audience.trim();

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const { persona, source, error } = await generatePersonaFromAnswers(answers);
      setPreview({ persona, label: source === 'ai' ? 'Built from your answers' : 'Built from your answers (local — AI unavailable)' });
      setStep('preview');
      if (error) onToast?.('AI unavailable — built from your own words instead');
    } finally {
      setGenerating(false);
    }
  };

  const handleApply = () => {
    onApply(preview.persona);
    onToast?.('Persona applied — refine it as you go');
    close();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center" onClick={close}>
      <div
        className="flex max-h-[88vh] w-full max-w-lg flex-col overflow-hidden rounded-t-2xl border border-white/10 bg-neutral-900 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-white/5 px-5 py-3.5">
          <div>
            <h2 className="text-sm font-semibold text-white">Persona Starter</h2>
            <p className="mt-0.5 text-[11px] text-neutral-500">Not sure what to put in your persona? Start here.</p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close persona starter"
            className="-m-1.5 rounded-lg p-1.5 text-neutral-500 transition hover:text-white"
          >
            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
            </svg>
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
          {step === 'choose' && (
            <div className="space-y-4">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">Start from a template</p>
                <div className="mt-2 space-y-2">
                  {PERSONA_TEMPLATES.map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setPreview({ persona: t.persona, label: `Template: ${t.label}` });
                        setStep('preview');
                      }}
                      className="w-full rounded-xl border border-white/10 bg-white/[0.02] p-3 text-left transition hover:border-indigo-400/40 hover:bg-indigo-500/[0.06]"
                    >
                      <p className="text-sm font-medium text-neutral-100">{t.label}</p>
                      <p className="mt-0.5 text-xs text-neutral-500">{t.description}</p>
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="text-[11px] font-medium uppercase tracking-wider text-neutral-500">Or build your own</p>
                <button
                  type="button"
                  onClick={() => setStep('questions')}
                  className="mt-2 w-full rounded-xl border border-dashed border-white/15 p-3 text-left transition hover:border-white/30"
                >
                  <p className="text-sm font-medium text-neutral-100">Answer 5 quick questions</p>
                  <p className="mt-0.5 text-xs text-neutral-500">Plain answers — no jargon needed. Takes about two minutes.</p>
                </button>
              </div>

              <p className="text-[11px] leading-relaxed text-neutral-600">
                Either way, treat it as a first draft. Every phrase you delete from a generated post is an anti-pattern
                worth adding; every rewrite that feels right is a tone worth keeping.
              </p>
            </div>
          )}

          {step === 'questions' && (
            <div className="space-y-4">
              {STARTER_QUESTIONS.map((q) => (
                <div key={q.id}>
                  <label className="block text-xs font-medium text-neutral-300">{q.label}</label>
                  <textarea
                    value={answers[q.id]}
                    onChange={(e) => setAnswers((a) => ({ ...a, [q.id]: e.target.value }))}
                    rows={2}
                    placeholder={q.placeholder}
                    className="mt-1.5 w-full resize-none rounded-lg border border-white/10 bg-neutral-950/70 p-2.5 text-base leading-relaxed text-neutral-200 outline-none transition placeholder:text-neutral-600 focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 lg:text-sm"
                  />
                </div>
              ))}
              <div>
                <p className="text-xs font-medium text-neutral-300">How would a friend describe the way you talk? (pick any)</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {STARTER_TONE_OPTIONS.map((tone) => (
                    <button
                      key={tone}
                      type="button"
                      onClick={() => toggleTone(tone)}
                      aria-pressed={answers.tones.includes(tone)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition active:scale-95 ${
                        answers.tones.includes(tone)
                          ? 'border-indigo-400/50 bg-indigo-500/15 text-indigo-300'
                          : 'border-white/10 bg-white/[0.02] text-neutral-500 hover:border-white/20 hover:text-neutral-300'
                      }`}
                    >
                      {tone}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {step === 'preview' && preview && (
            <div className="space-y-4">
              <p className="text-[11px] text-neutral-500">{preview.label}</p>
              <div>
                <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-neutral-500">Core Interests</p>
                <Chips items={preview.persona.interests} />
              </div>
              <div>
                <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-neutral-500">Voice & Tone</p>
                <Chips items={preview.persona.tones} />
              </div>
              <div>
                <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-neutral-500">Mental Models</p>
                <Chips items={preview.persona.mentalModels} />
              </div>
              <div>
                <p className="mb-1.5 text-[11px] font-medium uppercase tracking-wider text-neutral-500">Anti-Patterns</p>
                <p className="text-xs leading-relaxed text-neutral-300">{preview.persona.antiPatterns || '—'}</p>
              </div>
              <p className="rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2 text-[11px] text-amber-300/90">
                Applying replaces your current persona. You can edit any of it afterwards.
              </p>
            </div>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-end gap-2 border-t border-white/5 px-5 py-3">
          {step !== 'choose' && (
            <button
              type="button"
              onClick={() => setStep(step === 'preview' && hasAnswers ? 'questions' : 'choose')}
              className="mr-auto rounded-lg border border-white/10 px-3 py-2 text-xs font-medium text-neutral-400 transition hover:border-white/20 hover:text-neutral-200"
            >
              Back
            </button>
          )}
          {step === 'questions' && (
            <button
              type="button"
              onClick={handleGenerate}
              disabled={!hasAnswers || generating}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-400 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {generating && (
                <svg className="h-3 w-3 animate-spin" viewBox="0 0 24 24" fill="none">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z" />
                </svg>
              )}
              Build my persona
            </button>
          )}
          {step === 'preview' && (
            <button
              type="button"
              onClick={handleApply}
              className="rounded-lg bg-indigo-500 px-4 py-2 text-xs font-semibold text-white transition hover:bg-indigo-400 active:scale-95"
            >
              Apply to persona
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
