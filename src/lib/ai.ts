import Anthropic from '@anthropic-ai/sdk';
import { getSettings } from './settings';

const KEY = 'lifeos.anthropicKey';
// The API key stays on this device only. It is never synced to the cloud.
export const getApiKey = () => localStorage.getItem(KEY) ?? '';
export const setApiKey = (k: string) => (k ? localStorage.setItem(KEY, k.trim()) : localStorage.removeItem(KEY));
export const hasApiKey = () => !!getApiKey();

export const AI_MODELS = [
  { id: 'claude-opus-5-5', label: 'Claude Opus 5.5 (best)' },
  { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5 (fast)' },
  { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5 (cheapest)' },
];

function client() {
  const apiKey = getApiKey();
  if (!apiKey) throw new Error('Add your Anthropic API key in Settings → AI Coach.');
  return new Anthropic({ apiKey, dangerouslyAllowBrowser: true });
}

export type ChatMsg = { role: 'user' | 'assistant'; content: string };

/** Streams a coach reply. Calls onText with each new chunk. Returns the full text. */
export async function streamCoach(
  system: string,
  messages: ChatMsg[],
  onText: (delta: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const model = getSettings().aiModel || 'claude-opus-5-5';
  const supportsFallback = model === 'claude-opus-5-5' || model === 'claude-sonnet-5-5';
  const stream = client().beta.messages.stream(
    {
      model,
      max_tokens: 64000,
      system,
      messages,
      output_config: { effort: 'medium' },
      ...(supportsFallback ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
    },
    { signal },
  );
  stream.on('text', (t) => onText(t));
  const final = await stream.finalMessage();
  if (final.stop_reason === 'refusal') throw new Error('The coach declined to answer that request.');
  return final.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
    .map((b) => b.text)
    .join('');
}

export function aiErrorMessage(e: unknown) {
  if (e instanceof Anthropic.AuthenticationError) return 'Your API key was rejected. Check it in Settings.';
  if (e instanceof Anthropic.RateLimitError) return 'Rate limited. Try again in a moment.';
  if (e instanceof Anthropic.APIError) return `API error ${e.status ?? ''}: ${e.message}`;
  if (e instanceof Error) return e.message;
  return 'Something went wrong.';
}
