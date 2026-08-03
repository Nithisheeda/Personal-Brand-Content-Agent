// Webhook Direct Publish & Scheduling Integration: an optional user-owned
// endpoint (Zapier/Make/n8n catch-hook, a custom publishing pipeline, ...)
// that drafts and history entries can be POSTed to directly from the
// browser. The URL lives only in this browser's localStorage — same
// pattern as the Anthropic API key in aiClient.js — and is never bundled
// or sent anywhere but the endpoint the user configured.

const STORAGE_KEY = 'engine1.webhookUrl';

export function getStoredWebhookUrl() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function setStoredWebhookUrl(url) {
  try {
    const trimmed = (url || '').trim();
    if (trimmed) window.localStorage.setItem(STORAGE_KEY, trimmed);
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Storage unavailable (private browsing, quota) — the URL just won't
    // persist across reloads for this session.
  }
}

export function hasWebhookConfigured() {
  return Boolean(getStoredWebhookUrl());
}

// POSTs { draftText, persona, status, platform } as JSON to the configured
// endpoint. Throws with a message suitable for a toast on any failure —
// missing config, network error, or a non-2xx response — since there's no
// server-side fallback for a user-owned webhook the way there is for the
// Anthropic API.
export async function sendWebhook({ draftText, persona, status, platform }) {
  const url = getStoredWebhookUrl();
  if (!url) throw new Error('No Publish Webhook URL configured — add one in Settings.');

  let response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ draftText, persona, status, platform }),
    });
  } catch {
    throw new Error('Could not reach the webhook URL — check it and your connection.');
  }

  if (!response.ok) {
    throw new Error(`Webhook responded with ${response.status}.`);
  }
}
