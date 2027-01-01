export type CopilotModelRole = 'research' | 'economical';

export type ModelPricing = {
  id: string;
  inputPer1M: number;
  outputPer1M: number;
};

/** Fallback list prices from the public PPQ models catalogue (USD per 1M tokens). */
export const FALLBACK_PRICING: Record<string, ModelPricing> = {
  'openai/gpt-6.2-sol': { id: 'openai/gpt-6.2-sol', inputPer1M: 2.11, outputPer1M: 10.55 },
  'openai/gpt-6-luna': { id: 'openai/gpt-6-luna', inputPer1M: 0.1055, outputPer1M: 0.5275 },
};

export function estimateTokensFromText(text: string): number {
  if (!text) return 0;
  return Math.max(1, Math.ceil(text.length / 4));
}

export function estimateCostUsd(
  pricing: ModelPricing,
  inputTokens: number,
  outputTokens: number,
): number {
  const cost =
    (Math.max(0, inputTokens) / 1_000_000) * pricing.inputPer1M +
    (Math.max(0, outputTokens) / 1_000_000) * pricing.outputPer1M;
  return Number(cost.toFixed(6));
}

export function actualCostUsd(
  pricing: ModelPricing,
  promptTokens: number,
  completionTokens: number,
  reportedCost?: number | null,
): number {
  if (typeof reportedCost === 'number' && Number.isFinite(reportedCost) && reportedCost >= 0) {
    return Number(reportedCost.toFixed(6));
  }
  return estimateCostUsd(pricing, promptTokens, completionTokens);
}

export function resolvePricing(
  modelId: string,
  catalogue?: Record<string, ModelPricing>,
): ModelPricing {
  return catalogue?.[modelId] ?? FALLBACK_PRICING[modelId] ?? FALLBACK_PRICING['openai/gpt-6.2-sol'];
}
