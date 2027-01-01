import type { AppConfig } from '../config.js';
import { AppError, serviceUnavailable } from '../errors.js';
import {
  FALLBACK_PRICING,
  type ModelPricing,
} from './copilotCost.js';

export type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

export type PpqCompletionRequest = {
  model: string;
  messages: ChatMessage[];
  maxTokens: number;
  temperature?: number;
  json?: boolean;
  jsonSchema?: {
    name: string;
    schema: Record<string, unknown>;
  };
  signal?: AbortSignal;
};

export type PpqCompletionResult = {
  content: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  reportedCostUsd: number | null;
  rawUsage: Record<string, unknown>;
};

export type FetchLike = typeof fetch;

type ModelsCache = {
  fetchedAt: number;
  pricing: Record<string, ModelPricing>;
  structuredOutputs: Record<string, boolean>;
};

const MODELS_TTL_MS = 6 * 60 * 60 * 1000;
let modelsCache: ModelsCache | null = null;

export function resetPpqModelsCache(): void {
  modelsCache = null;
}

export async function loadPpqPricing(
  config: AppConfig,
  fetchImpl: FetchLike = fetch,
): Promise<Record<string, ModelPricing>> {
  if (modelsCache && Date.now() - modelsCache.fetchedAt < MODELS_TTL_MS) {
    return modelsCache.pricing;
  }

  try {
    const response = await fetchImpl(`${config.ppqBaseUrl}/models`, {
      method: 'GET',
      headers: { Accept: 'application/json' },
    });
    if (!response.ok) {
      return { ...FALLBACK_PRICING };
    }
    const body = (await response.json()) as {
      data?: Array<{
        id?: string;
        supported_parameters?: string[];
        pricing?: { input_per_1M_tokens?: number; output_per_1M_tokens?: number };
      }>;
    };
    const pricing: Record<string, ModelPricing> = { ...FALLBACK_PRICING };
    const structuredOutputs: Record<string, boolean> = {};
    for (const model of body.data ?? []) {
      if (!model.id) continue;
      structuredOutputs[model.id] = Boolean(
        model.supported_parameters?.includes('structured_outputs') ||
          model.supported_parameters?.includes('response_format'),
      );
      if (!model.pricing) continue;
      const input = Number(model.pricing.input_per_1M_tokens);
      const output = Number(model.pricing.output_per_1M_tokens);
      if (!Number.isFinite(input) || !Number.isFinite(output)) continue;
      pricing[model.id] = { id: model.id, inputPer1M: input, outputPer1M: output };
    }
    modelsCache = { fetchedAt: Date.now(), pricing, structuredOutputs };
    return pricing;
  } catch {
    return { ...FALLBACK_PRICING };
  }
}

export function modelSupportsStructuredOutputs(modelId: string): boolean {
  if (modelsCache?.structuredOutputs[modelId] != null) {
    return modelsCache.structuredOutputs[modelId];
  }
  return modelId === 'openai/gpt-6.2-sol' || modelId === 'openai/gpt-6-luna';
}

export async function createPpqCompletion(
  config: AppConfig,
  request: PpqCompletionRequest,
  fetchImpl: FetchLike = fetch,
): Promise<PpqCompletionResult> {
  if (!config.ppqApiKey) {
    throw serviceUnavailable(
      'COPILOT_NOT_CONFIGURED',
      'PPQ_API_KEY is not configured on the server.',
    );
  }

  const payload: Record<string, unknown> = {
    model: request.model,
    messages: request.messages,
    max_tokens: request.maxTokens,
    temperature: request.temperature ?? 0.2,
  };
  if (request.jsonSchema && modelSupportsStructuredOutputs(request.model)) {
    payload.response_format = {
      type: 'json_schema',
      json_schema: {
        name: request.jsonSchema.name,
        strict: true,
        schema: request.jsonSchema.schema,
      },
    };
  } else if (request.json) {
    payload.response_format = { type: 'json_object' };
  }

  let response: Response;
  try {
    response = await fetchImpl(`${config.ppqBaseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${config.ppqApiKey}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
      signal: request.signal,
    });
  } catch (err) {
    if (request.signal?.aborted || (err instanceof Error && err.name === 'AbortError')) {
      throw new AppError(499, 'CANCELLED', 'The Copilot request was cancelled.');
    }
    throw serviceUnavailable('PPQ_UNAVAILABLE', 'The PPQ API could not be reached.');
  }

  const text = await response.text();
  if (!response.ok) {
    if (response.status === 402) {
      throw new AppError(402, 'PPQ_BALANCE', 'The PPQ account has insufficient balance for this request.');
    }
    if (response.status === 401 || response.status === 403) {
      throw serviceUnavailable('PPQ_AUTH', 'The PPQ API rejected the server credentials.');
    }
    throw new AppError(
      502,
      'PPQ_ERROR',
      `The PPQ API returned HTTP ${response.status}.`,
    );
  }

  let parsed: {
    model?: string;
    choices?: Array<{ message?: { content?: string } }>;
    usage?: {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
      cost?: number;
      total_cost?: number;
    };
    cost?: number;
  };
  try {
    parsed = JSON.parse(text) as typeof parsed;
  } catch {
    throw new AppError(502, 'PPQ_INVALID_RESPONSE', 'The PPQ API returned a non-JSON response.');
  }

  const content = parsed.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new AppError(502, 'PPQ_EMPTY_RESPONSE', 'The PPQ API returned an empty completion.');
  }

  const usage = parsed.usage ?? {};
  const reported =
    typeof usage.cost === 'number'
      ? usage.cost
      : typeof usage.total_cost === 'number'
        ? usage.total_cost
        : typeof parsed.cost === 'number'
          ? parsed.cost
          : null;

  return {
    content,
    model: parsed.model ?? request.model,
    promptTokens: Number(usage.prompt_tokens ?? 0) || 0,
    completionTokens: Number(usage.completion_tokens ?? 0) || 0,
    reportedCostUsd: reported,
    rawUsage: usage as Record<string, unknown>,
  };
}
