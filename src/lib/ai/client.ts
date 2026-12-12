import type { AiProvider, AiSettings } from '../../types/models';
import type {
  AiCallResult,
  AiChatPayload,
  AiConnectionTestResult,
  AiProviderPreset,
} from './types';

export const AI_PROVIDER_PRESETS: Record<AiProvider, AiProviderPreset> = {
  gemini: {
    provider: 'gemini',
    label: 'Google Gemini',
    shortLabel: 'Gemini',
    description: 'Direct Google AI Studio Gemini API with native multimodal Vision support.',
    defaultModel: 'gemini-3.5-flash-lite',
    suggestedModels: ['gemini-3.5-flash-lite', 'gemini-2.5-pro', 'gemini-2.5-flash'],
    defaultBaseUrl: '',
    requiresApiKey: true,
  },
  openai: {
    provider: 'openai',
    label: 'OpenAI',
    shortLabel: 'OpenAI',
    description: 'Direct OpenAI Chat Completions API with Vision and JSON support.',
    defaultModel: 'gpt-4o-mini',
    suggestedModels: ['gpt-4o-mini', 'gpt-4o', 'gpt-4.1-mini'],
    defaultBaseUrl: '',
    requiresApiKey: true,
  },
  openai_compatible: {
    provider: 'openai_compatible',
    label: 'OpenAI-Compatible (OpenRouter / Ollama)',
    shortLabel: 'Compatible',
    description:
      'Use OpenRouter, Groq, LM Studio, or local Ollama via an OpenAI-compatible /chat/completions endpoint.',
    defaultModel: 'google/gemini-2.5-flash',
    suggestedModels: ['google/gemini-2.5-flash', 'openai/gpt-4o-mini', 'llama3.2-vision'],
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    requiresApiKey: true,
  },
};

export function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

export function isLocalhostUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  try {
    const parsed = new URL(trimmed);
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '::1' ||
      parsed.hostname === '[::1]'
    );
  } catch {
    return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(trimmed);
  }
}

export function getAiDisabledReason(ai?: AiSettings): string | null {
  if (!ai) {
    return 'Optional AI is not configured yet.';
  }
  if (!ai.consentAcceptedAt) {
    return 'Explicit RA 10173 AI opt-in consent is required before using AI features.';
  }
  if (!ai.enabled) {
    return 'Optional AI is currently turned off.';
  }
  if (!ai.model.trim()) {
    return 'Please choose or enter an AI model name.';
  }
  if (ai.provider === 'openai_compatible') {
    const base = normalizeBaseUrl(ai.customBaseUrl);
    if (!base) {
      return 'Please provide a Base URL for your OpenAI-compatible endpoint.';
    }
    if (!isLocalhostUrl(base) && !ai.apiKey.trim()) {
      return 'Please enter your API key for the external OpenAI-compatible provider.';
    }
    return null;
  }
  if (!ai.apiKey.trim()) {
    const label = AI_PROVIDER_PRESETS[ai.provider]?.label ?? ai.provider;
    return `Please enter your ${label} API key.`;
  }
  return null;
}

export function isAiReady(ai?: AiSettings): boolean {
  return getAiDisabledReason(ai) === null;
}

export function parseDataUrl(dataUrl: string): { mimeType: string; base64: string } {
  const match = /^data:([^;]+);base64,(.+)$/s.exec(dataUrl.trim());
  if (!match) {
    throw new Error('Invalid image data URL provided for Vision AI.');
  }
  return {
    mimeType: match[1] || 'image/jpeg',
    base64: match[2],
  };
}

function formatHttpProviderError(status: number, rawBody: string, providerLabel: string): string {
  let detail = '';
  try {
    const parsed = JSON.parse(rawBody) as {
      error?: { message?: string } | string;
      message?: string;
    };
    if (typeof parsed.error === 'string') {
      detail = parsed.error;
    } else if (parsed.error && typeof parsed.error.message === 'string') {
      detail = parsed.error.message;
    } else if (typeof parsed.message === 'string') {
      detail = parsed.message;
    }
  } catch {
    detail = rawBody.slice(0, 180).trim();
  }

  if (status === 401 || status === 403) {
    return `${providerLabel} rejected the API key (${status}). Please verify your key and permissions.`;
  }
  if (status === 404) {
    return `${providerLabel} model or endpoint was not found (404). Check your model name${
      detail ? `: ${detail}` : '.'
    }`;
  }
  if (status === 429) {
    return `${providerLabel} rate limit or quota exceeded (429). Please wait a moment and try again.`;
  }
  if (status >= 500) {
    return `${providerLabel} is temporarily unavailable (${status}). Try again or continue using offline features.`;
  }
  return `${providerLabel} returned HTTP ${status}${detail ? `: ${detail}` : '.'}`;
}

function nowPerfMs(): number {
  return typeof performance !== 'undefined' && typeof performance.now === 'function'
    ? performance.now()
    : Date.now();
}

export async function callAiProvider(
  aiSettings: AiSettings,
  payload: AiChatPayload,
  fetchFn: typeof fetch = fetch,
): Promise<AiCallResult> {
  const disabledReason = getAiDisabledReason(aiSettings);
  if (disabledReason) {
    throw new Error(disabledReason);
  }

  const provider = aiSettings.provider;
  const model = aiSettings.model.trim();
  const apiKey = aiSettings.apiKey.trim();
  const providerLabel = AI_PROVIDER_PRESETS[provider].label;

  const controller = new AbortController();
  const timeoutMs = payload.timeoutMs ?? 30000;
  let timedOut = false;

  const timeoutId = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (payload.signal) {
    if (payload.signal.aborted) {
      clearTimeout(timeoutId);
      throw new Error('AI request was cancelled.');
    }
    payload.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const startMs = nowPerfMs();

  try {
    let response: Response;

    if (provider === 'gemini') {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model,
      )}:generateContent`;

      const parts: Array<
        { text: string } | { inline_data: { mime_type: string; data: string } }
      > = [{ text: payload.userPrompt }];

      for (const image of payload.images ?? []) {
        const { mimeType, base64 } = parseDataUrl(image.dataUrl);
        parts.push({
          inline_data: {
            mime_type: mimeType,
            data: base64,
          },
        });
      }

      const body: Record<string, unknown> = {
        contents: [{ role: 'user', parts }],
        generationConfig: {
          temperature: payload.temperature ?? 0.3,
          ...(payload.maxTokens ? { maxOutputTokens: payload.maxTokens } : {}),
          ...(payload.expectJson ? { responseMimeType: 'application/json' } : {}),
        },
      };

      if (payload.systemPrompt?.trim()) {
        body.systemInstruction = {
          parts: [{ text: payload.systemPrompt.trim() }],
        };
      }

      response = await fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': apiKey,
        },
        body: JSON.stringify(body),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errBody = await response.text().catch(() => '');
        throw new Error(formatHttpProviderError(response.status, errBody, providerLabel));
      }

      const json = (await response.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const text = (json.candidates?.[0]?.content?.parts ?? [])
        .map((part) => part.text ?? '')
        .join('')
        .trim();

      if (!text) {
        throw new Error(`${providerLabel} returned an empty response.`);
      }

      return {
        text,
        provider,
        model,
        latencyMs: Math.max(1, Math.round(nowPerfMs() - startMs)),
      };
    }

    // OpenAI or OpenAI-Compatible
    const baseUrl =
      provider === 'openai'
        ? 'https://api.openai.com/v1'
        : normalizeBaseUrl(aiSettings.customBaseUrl);
    const endpoint = `${baseUrl}/chat/completions`;

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (apiKey) {
      headers.Authorization = `Bearer ${apiKey}`;
    }

    const messages: Array<{ role: 'system' | 'user'; content: unknown }> = [];
    if (payload.systemPrompt?.trim()) {
      messages.push({ role: 'system', content: payload.systemPrompt.trim() });
    }

    if (payload.images && payload.images.length > 0) {
      const contentParts: Array<
        { type: 'text'; text: string } | { type: 'image_url'; image_url: { url: string } }
      > = [{ type: 'text', text: payload.userPrompt }];

      for (const img of payload.images) {
        contentParts.push({
          type: 'image_url',
          image_url: { url: img.dataUrl },
        });
      }
      messages.push({ role: 'user', content: contentParts });
    } else {
      messages.push({ role: 'user', content: payload.userPrompt });
    }

    const body: Record<string, unknown> = {
      model,
      messages,
      temperature: payload.temperature ?? 0.3,
      ...(payload.maxTokens ? { max_tokens: payload.maxTokens } : {}),
    };

    response = await fetchFn(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => '');
      throw new Error(formatHttpProviderError(response.status, errBody, providerLabel));
    }

    const json = (await response.json()) as {
      choices?: Array<{
        message?: { content?: string | Array<{ text?: string }> };
      }>;
    };
    const rawContent = json.choices?.[0]?.message?.content;
    const text =
      typeof rawContent === 'string'
        ? rawContent.trim()
        : Array.isArray(rawContent)
          ? rawContent
              .map((part) => part.text ?? '')
              .join('')
              .trim()
          : '';

    if (!text) {
      throw new Error(`${providerLabel} returned an empty response.`);
    }

    return {
      text,
      provider,
      model,
      latencyMs: Math.max(1, Math.round(nowPerfMs() - startMs)),
    };
  } catch (err) {
    if (timedOut) {
      throw new Error(
        `${providerLabel} request timed out after ${Math.round(timeoutMs / 1000)}s.`,
      );
    }
    if (err instanceof Error && err.name === 'AbortError') {
      throw new Error('AI request was cancelled.');
    }
    if (err instanceof TypeError) {
      throw new Error(
        `Unable to reach ${providerLabel}. Check your internet connection or CORS/Base URL settings.`,
      );
    }
    throw err;
  } finally {
    clearTimeout(timeoutId);
    if (payload.signal) {
      payload.signal.removeEventListener('abort', onExternalAbort);
    }
  }
}

export async function testAiConnection(
  aiSettings: AiSettings,
  fetchFn: typeof fetch = fetch,
): Promise<AiConnectionTestResult> {
  const start = nowPerfMs();
  try {
    const result = await callAiProvider(
      aiSettings,
      {
        systemPrompt: 'You are a connectivity test endpoint.',
        userPrompt: 'Reply with the single word OK.',
        temperature: 0,
        maxTokens: 16,
        timeoutMs: 20000,
      },
      fetchFn,
    );
    return {
      ok: true,
      message: `Connected to ${AI_PROVIDER_PRESETS[result.provider].label} (${result.model}) in ${result.latencyMs}ms.`,
      latencyMs: result.latencyMs,
      provider: result.provider,
      model: result.model,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'AI connection test failed.',
      latencyMs: Math.max(1, Math.round(nowPerfMs() - start)),
      provider: aiSettings.provider,
      model: aiSettings.model.trim(),
    };
  }
}
