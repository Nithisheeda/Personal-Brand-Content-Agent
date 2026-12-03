import { useEffect, useState } from 'react';
import DropZone from './components/DropZone.jsx';
import PersonaPanel from './components/PersonaPanel.jsx';
import DraftCard from './components/DraftCard.jsx';
import SettingsModal from './components/SettingsModal.jsx';
import ToastStack from './components/ToastStack.jsx';
import HistoryDrawer from './components/HistoryDrawer.jsx';
import SignalFeedDrawer from './components/SignalFeedDrawer.jsx';
import AiStatusChip from './components/AiStatusChip.jsx';
import { getAiStatus } from './lib/aiClient.js';
import StyleSwitcher from './components/StyleSwitcher.jsx';
import { generateDrafts, refineDraft, generateAlternatives, generateAngleMatrix, generateThread, generateImagePrompt } from './lib/generateDrafts.js';
import { useLocalStorage } from './hooks/useLocalStorage.js';
import { useToast } from './hooks/useToast.js';
import { loadHistory, saveHistoryEntry, deleteHistoryEntry, updateHistoryEntry } from './lib/history.js';
import { sendWebhook } from './lib/webhook.js';
import { GEN_MODES, emptyDraftsFor } from './lib/genModes.js';
import { loadInbox, updateInboxEntry, buildDraftInput } from './lib/inbox.js';

const DEFAULT_PERSONA = {
  interests: ['AI/Technology', 'Philosophy', 'Business Case Studies'],
  tones: ['Concise', 'Analytical', 'High Emotional Intelligence'],
  mentalModels: ['First-principles thinking'],
  antiPatterns: `no jargon, no "In today's world...", no engagement bait`,
};

export default function App() {
  const [input, setInput] = useState('');
  const [inputMode, setInputMode] = useLocalStorage('engine1.inputMode', 'auto');
  const [persona, setPersona] = useLocalStorage('engine1.persona', DEFAULT_PERSONA);
  const [personaOpen, setPersonaOpen] = useState(false);
  const [genMode, setGenMode] = useLocalStorage('engine1.genMode', 'standard');
  const [drafts, setDrafts] = useState(() => emptyDraftsFor(genMode));
  const [isGenerating, setIsGenerating] = useState(false);
  const [hasGenerated, setHasGenerated] = useState(false);
  const [genStatus, setGenStatus] = useState(null); // { source: 'ai' | 'mock', error?: string }
  const [linkNotices, setLinkNotices] = useState([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [history, setHistory] = useState(() => loadHistory());
  const [signalOpen, setSignalOpen] = useState(false);
  const [aiStatus, setAiStatus] = useState({ mode: 'checking' });

  const refreshAiStatus = () => {
    getAiStatus().then(setAiStatus);
  };

  // Check the AI connection once on load, so the header says whether
  // drafts will be live before you generate anything.
  useEffect(() => {
    refreshAiStatus();
  }, []);
  const [inbox, setInbox] = useState(() => loadInbox());
  const newInboxCount = inbox.filter((e) => e.status === 'new').length;
  const [outputStyle, setOutputStyle] = useLocalStorage('engine1.outputStyle', 'balanced');
  const { toasts, showToast } = useToast();

  const handleGenerate = async () => {
    if (!input.trim()) return;
    setIsGenerating(true);
    try {
      const generator = genMode === 'angleMatrix' ? generateAngleMatrix : generateDrafts;
      const { drafts: result, source, error, linkNotices: notices } = await generator(
        input,
        persona,
        inputMode,
        outputStyle
      );
      setDrafts(result);
      setGenStatus({ source, error });
      // A real generation is the only true test of a key — record it.
      if (source === 'ai') setAiStatus((s) => ({ ...s, verified: true, lastError: null }));
      else if (error && aiStatus.mode !== 'offline') setAiStatus((s) => ({ ...s, verified: false, lastError: error }));
      setLinkNotices(notices || []);
      setHasGenerated(true);
      saveHistoryEntry({ input, persona, outputStyle, drafts: result, source, genMode });
      setHistory(loadHistory());
    } finally {
      setIsGenerating(false);
    }
  };

  const handleGenModeChange = (mode) => {
    if (mode === genMode) return;
    setGenMode(mode);
    setDrafts(emptyDraftsFor(mode));
    setHasGenerated(false);
    setGenStatus(null);
  };

  const updateDraft = (variant, value) => {
    setDrafts((prev) => ({ ...prev, [variant]: value }));
  };

  const handleRefineDraft = async (variant, modifierId) => {
    const currentText = drafts[variant];
    if (!currentText?.trim()) return;
    try {
      const { text, source, error } = await refineDraft(currentText, modifierId, persona, outputStyle, variant);
      updateDraft(variant, text);
      showToast(source === 'ai' ? 'Draft refined' : `Draft refined (mock${error ? ' — AI unavailable' : ''})`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Refine failed');
    }
  };

  const handleSwapRequest = async (variant, kind) => {
    const currentText = drafts[variant];
    if (!currentText?.trim()) return { alternatives: [] };
    try {
      const { alternatives, source, error } = await generateAlternatives(currentText, kind, persona);
      if (error) showToast(`Alternatives generated (mock — AI unavailable)`);
      else if (source === 'ai') showToast('Alternatives generated');
      return { alternatives };
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not generate alternatives');
      return { alternatives: [] };
    }
  };

  const handleUnpackThread = async (variant) => {
    const currentText = drafts[variant];
    if (!currentText?.trim()) return { posts: [] };
    try {
      return await generateThread(currentText, persona);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not unpack thread');
      return { posts: [] };
    }
  };

  const handleGenerateImagePrompt = async (variant) => {
    const currentText = drafts[variant];
    if (!currentText?.trim()) return { prompt: '' };
    try {
      return await generateImagePrompt(currentText, persona);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Could not generate image prompt');
      return { prompt: '' };
    }
  };

  // Webhook Direct Publish & Scheduling Integration: platform is fixed to
  // the app's primary target (X/Twitter, per the char-count/badge features
  // throughout) since there's no per-send platform picker in the UI —
  // still included on every payload per the integration contract. Status
  // is 'draft' for a card that hasn't gone through the History pipeline
  // status yet (see handleSendWebhookEntry for status-aware sends).
  const handleSendWebhook = async (variant) => {
    const currentText = drafts[variant];
    if (!currentText?.trim()) return;
    await sendWebhook({ draftText: currentText, persona, status: 'draft', platform: 'x-twitter' });
  };

  const handleSendWebhookEntry = async (entry) => {
    const mode = entry.genMode || 'standard';
    const labels = GEN_MODES[mode].labels;
    const combined = GEN_MODES[mode].keys.map((key) => `${labels[key]}:\n${entry.drafts[key]}`).join('\n\n---\n\n');
    try {
      await sendWebhook({ draftText: combined, persona: entry.persona, status: entry.status || 'draft', platform: 'x-twitter' });
      showToast('Sent via webhook');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Webhook send failed');
    }
  };

  // Weekly Inbox → Drop Zone. Marks the idea as drafted and loads the
  // user's take (plus the news item as context) for a normal Generate.
  const handleDraftFromInbox = (entry) => {
    updateInboxEntry(entry.id, { status: 'used' });
    setInbox(loadInbox());
    setInput(buildDraftInput(entry));
    setInputMode('auto');
    setSignalOpen(false);
    showToast('Loaded into the Drop Zone — hit Generate when ready');
  };

  const handleViewHistoryEntry = (entry) => {
    const mode = entry.genMode || 'standard';
    setInput(entry.input);
    setGenMode(mode);
    setDrafts(entry.drafts);
    setGenStatus({ source: entry.source });
    setLinkNotices([]);
    setHasGenerated(true);
    if (entry.outputStyle) setOutputStyle(entry.outputStyle);
    setHistoryOpen(false);
    showToast('Loaded from history');
  };

  const handleDeleteHistoryEntry = (id) => {
    deleteHistoryEntry(id);
    setHistory(loadHistory());
    showToast('Removed from history');
  };

  const handleUpdateHistoryEntry = (id, patch) => {
    updateHistoryEntry(id, patch);
    setHistory(loadHistory());
  };

  const handleCopyHistoryEntry = async (entry) => {
    const mode = entry.genMode || 'standard';
    const labels = GEN_MODES[mode].labels;
    const combined = GEN_MODES[mode].keys
      .map((key) => `${labels[key]}:\n${entry.drafts[key]}`)
      .join('\n\n---\n\n');
    try {
      await navigator.clipboard.writeText(combined);
    } catch {
      const el = document.createElement('textarea');
      el.value = combined;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
    }
    showToast('All three drafts copied');
  };

  return (
    <div className="flex h-screen flex-col overflow-hidden bg-neutral-950">
      <div className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(ellipse_80%_50%_at_50%_-20%,rgba(99,102,241,0.18),transparent)]" />

      <header className="flex shrink-0 flex-col gap-2.5 border-b border-white/5 px-6 py-3">
        <div className="flex items-center justify-between gap-3">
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
          <div className="flex shrink-0 items-center gap-2">
            <AiStatusChip status={aiStatus} onClick={() => setSettingsOpen(true)} />
            {hasGenerated && genStatus && (
              <span
                className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                  genStatus.source === 'ai'
                    ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                    : 'border-amber-500/30 bg-amber-500/10 text-amber-300'
                }`}
                title={genStatus.error || undefined}
              >
                {genStatus.source === 'ai' ? 'Live AI drafts' : 'Mock templates'}
              </span>
            )}
            <button
              type="button"
              onClick={() => setSignalOpen(true)}
              aria-label="Open signal feed"
              title="Signal Feed & weekly Inbox"
              className="relative -m-1.5 rounded-lg p-1.5 text-neutral-500 transition hover:text-white active:scale-95"
            >
              <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path d="M3.75 3a.75.75 0 00-.75.75v.5c0 .414.336.75.75.75H4c6.075 0 11 4.925 11 11v.25c0 .414.336.75.75.75h.5a.75.75 0 00.75-.75V16C17 8.82 11.18 3 4 3h-.25z" />
                <path d="M3 8.75A.75.75 0 013.75 8H4a8 8 0 018 8v.25a.75.75 0 01-.75.75h-.5a.75.75 0 01-.75-.75V16a6 6 0 00-6-6h-.25A.75.75 0 013 9.25v-.5zM7 15a2 2 0 11-4 0 2 2 0 014 0z" />
              </svg>
              {newInboxCount > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-indigo-500 px-1 text-[9px] font-semibold text-white">
                  {newInboxCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setHistoryOpen(true)}
              aria-label="Open history"
              title="Generation history"
              className="-m-1.5 rounded-lg p-1.5 text-neutral-500 transition hover:text-white active:scale-95"
            >
              <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M10 2a8 8 0 108 8 .75.75 0 00-1.5 0 6.5 6.5 0 11-1.989-4.67.75.75 0 001.037-1.084A7.976 7.976 0 0010 2z"
                  clipRule="evenodd"
                />
                <path fillRule="evenodd" d="M10 2.75a.75.75 0 01.75.75v.5a.75.75 0 01-1.5 0V3.5a.75.75 0 01.75-.75zM10.75 6a.75.75 0 00-1.5 0v4c0 .199.079.39.22.53l2.5 2.5a.75.75 0 101.06-1.06L10.75 9.69V6z" clipRule="evenodd" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Open settings"
              title="Settings — API key"
              className="-m-1.5 rounded-lg p-1.5 text-neutral-500 transition hover:text-white active:scale-95"
            >
              <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor">
                <path
                  fillRule="evenodd"
                  d="M8.34 1.804A1 1 0 019.32 1h1.36a1 1 0 01.98.804l.295 1.473c.497.144.971.342 1.416.587l1.25-.834a1 1 0 011.229.15l.962.962a1 1 0 01.15 1.229l-.834 1.25c.245.445.443.919.587 1.416l1.473.294a1 1 0 01.804.98v1.361a1 1 0 01-.804.98l-1.473.295a6.95 6.95 0 01-.587 1.416l.834 1.25a1 1 0 01-.15 1.229l-.962.962a1 1 0 01-1.229.15l-1.25-.834a6.953 6.953 0 01-1.416.587l-.294 1.473a1 1 0 01-.98.804H9.32a1 1 0 01-.98-.804l-.295-1.473a6.957 6.957 0 01-1.416-.587l-1.25.834a1 1 0 01-1.229-.15l-.962-.962a1 1 0 01-.15-1.229l.834-1.25a6.957 6.957 0 01-.587-1.416l-1.473-.294A1 1 0 011 10.68V9.32a1 1 0 01.804-.98l1.473-.295c.144-.497.342-.971.587-1.416l-.834-1.25a1 1 0 01.15-1.229l.962-.962A1 1 0 015.35 3.04l1.25.834a6.957 6.957 0 011.416-.587l.294-1.473zM13 10a3 3 0 11-6 0 3 3 0 016 0z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
          </div>
        </div>

        <StyleSwitcher value={outputStyle} onChange={setOutputStyle} onToast={showToast} />
      </header>

      <main className="grid min-h-0 flex-1 grid-cols-1 gap-4 overflow-y-auto p-4 lg:grid-cols-2 lg:overflow-hidden">
        <div className="flex min-h-[460px] flex-col gap-3 lg:min-h-0">
          <PersonaPanel
            persona={persona}
            onChange={setPersona}
            open={personaOpen}
            onToggle={() => setPersonaOpen((o) => !o)}
            onToast={showToast}
          />
          <DropZone
            value={input}
            onChange={setInput}
            mode={inputMode}
            onModeChange={setInputMode}
            onGenerate={handleGenerate}
            isGenerating={isGenerating}
            linkNotices={linkNotices}
            genMode={genMode}
            onGenModeChange={handleGenModeChange}
          />
        </div>

        <div className={`flex flex-col lg:min-h-0 ${hasGenerated ? 'min-h-[900px]' : 'min-h-[420px]'}`}>
          {hasGenerated ? (
            <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-3 gap-3">
              {GEN_MODES[genMode].keys.map((variant) => (
                <DraftCard
                  key={variant}
                  variant={variant}
                  text={drafts[variant]}
                  onChange={(v) => updateDraft(variant, v)}
                  onToast={showToast}
                  onRefine={(modifierId) => handleRefineDraft(variant, modifierId)}
                  onSwap={(kind) => handleSwapRequest(variant, kind)}
                  onUnpack={() => handleUnpackThread(variant)}
                  onSendWebhook={() => handleSendWebhook(variant)}
                  onGenerateImagePrompt={() => handleGenerateImagePrompt(variant)}
                />
              ))}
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
                {genMode === 'angleMatrix'
                  ? 'Drop your knowledge in and hit "Generate 3 Drafts" to see the Story-Driven, Data/Analytical, and Contrarian/Bold angles.'
                  : 'Drop your knowledge in and hit "Generate 3 Drafts" to see the Strategic Insight, Tactical Breakdown, and Story & Lesson formats.'}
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

      <SettingsModal
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        onSaved={(message) => {
          showToast(message);
          refreshAiStatus();
        }}
      />
      <HistoryDrawer
        open={historyOpen}
        onClose={() => setHistoryOpen(false)}
        entries={history}
        onView={handleViewHistoryEntry}
        onCopyEntry={handleCopyHistoryEntry}
        onDelete={handleDeleteHistoryEntry}
        onUpdateEntry={handleUpdateHistoryEntry}
        onSendWebhook={handleSendWebhookEntry}
        onToast={showToast}
      />
      <SignalFeedDrawer
        open={signalOpen}
        onClose={() => setSignalOpen(false)}
        persona={persona}
        inbox={inbox}
        onInboxChange={() => setInbox(loadInbox())}
        onDraft={handleDraftFromInbox}
        onToast={showToast}
      />
      <ToastStack toasts={toasts} />
    </div>
  );
}
