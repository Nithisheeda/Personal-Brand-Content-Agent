import { useState } from 'react';
import { getStoredApiKey, setStoredApiKey } from '../lib/aiClient.js';
import { getStoredWebhookUrl, setStoredWebhookUrl } from '../lib/webhook.js';

// Bottom sheet on mobile, centered dialog on desktop. The key and webhook
// URL are both written straight to localStorage and read fresh where
// they're used — neither ever touches the drop zone content, persona, or
// any network request other than the one they each explicitly authorize.
export default function SettingsModal({ open, onClose, onSaved }) {
  const [value, setValue] = useState(() => getStoredApiKey());
  const [visible, setVisible] = useState(false);
  const [webhookUrl, setWebhookUrl] = useState(() => getStoredWebhookUrl());

  if (!open) return null;

  const handleSave = () => {
    setStoredApiKey(value);
    setStoredWebhookUrl(webhookUrl);
    onSaved?.(value.trim() ? 'API key saved' : 'API key cleared');
    onClose();
  };

  const handleClear = () => {
    setStoredApiKey('');
    setValue('');
    onSaved?.('API key cleared');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-t-2xl border border-white/10 bg-neutral-900 p-5 shadow-2xl sm:rounded-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-white">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="-m-1.5 rounded-lg p-1.5 text-neutral-500 transition hover:text-white"
          >
            <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor">
              <path d="M6.28 5.22a.75.75 0 00-1.06 1.06L8.94 10l-3.72 3.72a.75.75 0 101.06 1.06L10 11.06l3.72 3.72a.75.75 0 101.06-1.06L11.06 10l3.72-3.72a.75.75 0 00-1.06-1.06L10 8.94 6.28 5.22z" />
            </svg>
          </button>
        </div>

        <p className="mt-1 text-xs leading-relaxed text-neutral-500">
          Your key is stored only in this browser's localStorage and used directly for calls to the
          Anthropic API — it never passes through any other server. Leave it blank to use this
          deployment's shared server proxy instead (see below) — no key of your own required.
        </p>

        <label className="mt-4 block text-[11px] font-medium uppercase tracking-wider text-neutral-500">
          Anthropic API Key <span className="normal-case text-neutral-600">(optional)</span>
        </label>
        <div className="mt-1.5 flex items-center gap-2 rounded-lg border border-white/10 bg-neutral-950/70 px-3 py-2.5 transition focus-within:border-indigo-500/60 focus-within:ring-2 focus-within:ring-indigo-500/20">
          <input
            type={visible ? 'text' : 'password'}
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="sk-ant-..."
            autoComplete="off"
            spellCheck={false}
            className="min-w-0 flex-1 bg-transparent text-base text-neutral-100 outline-none placeholder:text-neutral-600 lg:text-sm"
          />
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            className="shrink-0 px-1 text-xs font-medium text-neutral-500 transition hover:text-neutral-300"
          >
            {visible ? 'Hide' : 'Show'}
          </button>
        </div>

        <p className="mt-2 text-[11px] leading-relaxed text-neutral-600">
          With no key set here, generation requests route through this deployment's{' '}
          <code>/api/claude</code> serverless proxy, which uses a shared server-side key that's never
          exposed to the browser. If the deployment doesn't have one configured either (or the proxy is
          unreachable — e.g. running <code>vite dev</code> locally without <code>vercel dev</code>),
          drafts fall back to local mock templates automatically.
        </p>

        <label className="mt-4 block text-[11px] font-medium uppercase tracking-wider text-neutral-500">
          Publish Webhook URL <span className="normal-case text-neutral-600">(optional)</span>
        </label>
        <input
          type="url"
          value={webhookUrl}
          onChange={(e) => setWebhookUrl(e.target.value)}
          placeholder="https://hooks.zapier.com/..."
          autoComplete="off"
          spellCheck={false}
          className="mt-1.5 w-full rounded-lg border border-white/10 bg-neutral-950/70 px-3 py-2.5 text-base text-neutral-100 outline-none transition placeholder:text-neutral-600 focus:border-indigo-500/60 focus:ring-2 focus:ring-indigo-500/20 lg:text-sm"
        />
        <p className="mt-1.5 text-[11px] text-neutral-600">
          "Send via Webhook" on a draft card or history entry POSTs a JSON payload
          (<code>draftText</code>, <code>persona</code>, <code>status</code>, <code>platform</code>) here —
          point it at a Zapier/Make/n8n catch-hook or your own publishing endpoint.
        </p>

        <div className="mt-5 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={handleClear}
            className="rounded-lg border border-white/10 px-3 py-2.5 text-xs font-medium text-neutral-400 transition hover:border-white/20 hover:text-neutral-200 active:scale-95 lg:py-2"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="rounded-lg bg-indigo-500 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-indigo-400 active:scale-95 lg:py-2"
          >
            Save
          </button>
        </div>
      </div>
    </div>
  );
}
