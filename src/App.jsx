import { useState } from 'react';
import DropZone from './components/DropZone.jsx';
import PersonaPanel from './components/PersonaPanel.jsx';
import DraftCard from './components/DraftCard.jsx';
import { generateDrafts } from './lib/generateDrafts.js';
import { useLocalStorage } from './hooks/useLocalStorage.js';

const DEFAULT_PERSONA = {
  interests: ['AI/Technology', 'Philosophy', 'Business Case Studies'],
  tones: ['Concise', 'Analytical', 'High Emotional Intelligence'],
  mentalModels: ['First-principles thinking'],
  antiPatterns: `no jargon, no "In today's world...", no engagement bait`,
};

const EMPTY_DRAFTS = { analytical: '', philosophical: '', punchy: '' };

export default function App() {
  const [input, setInput] = useState('');
  const [inputMode, setInputMode] = useLocalStorage('engine1.inputMode', 'auto');
  const [persona, setPersona] = useLocalStorage('engine1.persona', DEFAULT_PERSONA);
  const [personaOpen, setPersonaOpen] = useState(false);
  const [drafts, setDrafts] = useState(EMPTY_DRAFTS);
  const [isGenerating, setIsGenerating] = useState(false);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [genStatus, setGenStatus] = useState(null); // { source: 'ai' | 'mock', error?: string }
  const [linkNotices, setLinkNotices] = useState([]);

  const handleGenerate = async () => {
    if (!input.trim()) return;
    setIsGenerating(true);
    try {
      const { drafts: result, source, error, linkNotices: notices } = await generateDrafts(
        input,
        persona,
        inputMode
      );
      setDrafts(result);
      setGenStatus({ source, error });
      setLinkNotices(notices || []);
      setHasGenerated(true);
    } finally {
      setIsGenerating(false);
    }
  };

  const updateDraft = (variant, value) => {
    setDrafts((prev) => ({ ...prev, [variant]: value }));
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-neutral-950">
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(99,102,241,0.18),transparent)]" />

      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/5 px-6 py-3">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <p className="text-[10px] font-medium uppercase tracking-[0.2em] text-indigo-400">
              Engine 1
            </p>
            <span className="text-[10px] text-neutral-600">V0.3 Studio</span>
          </div>
          <h1 className="truncate text-lg font-semibold tracking-tight text-white sm:text-xl">
            Personal Brand Content Agent
          </h1>
        </div>
        {hasGenerated && genStatus && (
          <span
            className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
              genStatus.source === 'ai'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
            }`}
            title={genStatus.error || undefined}
          >
            {genStatus.source === 'ai' ? 'Live AI drafts' : 'Mock templates (no API key)'}
          </span>
        )}
      </header>

      <main className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-2 lg:overflow-hidden">
        <div className="flex min-h-[460px] flex-col gap-3 lg:min-h-0">
          <PersonaPanel
            persona={persona}
            onChange={setPersona}
            open={personaOpen}
            onToggle={() => setPersonaOpen((o) => !o)}
          />
          <DropZone
            value={input}
            onChange={setInput}
            mode={inputMode}
            onModeChange={setInputMode}
            onGenerate={handleGenerate}
            isGenerating={isGenerating}
            linkNotices={linkNotices}
          />
        </div>

        <div className={`flex flex-col lg:min-h-0 ${hasGenerated ? 'min-h-[900px]' : 'min-h-[420px]'}`}>
          {hasGenerated ? (
            <div className="grid min-h-0 flex-1 grid-rows-3 gap-3">
              <DraftCard
                variant="analytical"
                text={drafts.analytical}
                onChange={(v) => updateDraft('analytical', v)}
              />
              <DraftCard
                variant="philosophical"
                text={drafts.philosophical}
                onChange={(v) => updateDraft('philosophical', v)}
              />
              <DraftCard
                variant="punchy"
                text={drafts.punchy}
                onChange={(v) => updateDraft('punchy', v)}
              />
            </div>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 bg-white/[0.015] px-6 py-10 text-center">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-indigo-500/10 text-indigo-400">
                <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                  <path fillRule="evenodd" d="M2 4.75A2.75 2.75 0 014.75 2h10.5A2.75 2.75 0 0118 4.75v10.5A2.75 2.75 0 0115.25 18H4.75A2.75 2.75 0 012 15.25V4.75zm3.5 3.5a.75.75 0 000 1.5h5a.75.75 0 000-1.5h-5zm0 3a.75.75 0 000 1.5h8a.75.75 0 000-1.5h-8z" clipRule="evenodd" />
                </svg>
              </div>
              <p className="text-sm font-medium text-neutral-300">No drafts yet</p>
              <p className="mt-1 max-w-sm text-xs text-neutral-500">
                Drop your knowledge in and hit "Generate 3 Drafts" to see the Analytical, Philosophical, and Punchy Builder takes.
              </p>
            </div>
          )}
        </div>
      </main>

      <footer className="shrink-0 border-t border-white/5 px-6 py-1.5">
        <p className="text-center text-[10px] text-neutral-600">
          Persona &amp; drafts stay in your browser — nothing is stored on a server.
        </p>
      </footer>
    </div>
  );
}
