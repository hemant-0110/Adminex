import type { AiProvider } from "../models/AiUsageRecord.js";

interface ModelPricingRate {
  inputUsdPer1M: number;
  outputUsdPer1M: number;
}

/**
 * Reference public list pricing (USD per 1M tokens) used ONLY for cost estimation
 * when verified provider billing data is not supplied.
 */
const MODEL_PRICING: Record<string, ModelPricingRate> = {
  "openai:gpt-4o": { inputUsdPer1M: 2.5, outputUsdPer1M: 10.0 },
  "openai:gpt-4o-mini": { inputUsdPer1M: 0.15, outputUsdPer1M: 0.6 },
  "openai:gpt-4.1-mini": { inputUsdPer1M: 0.4, outputUsdPer1M: 1.6 },
  "google:gemini-2.5-flash": { inputUsdPer1M: 0.15, outputUsdPer1M: 0.6 },
  "google:gemini-2.5-pro": { inputUsdPer1M: 1.25, outputUsdPer1M: 10.0 },
  "google:gemini-2.0-flash": { inputUsdPer1M: 0.1, outputUsdPer1M: 0.4 },
  "anthropic:claude-3-7-sonnet": { inputUsdPer1M: 3.0, outputUsdPer1M: 15.0 },
  "anthropic:claude-3-5-haiku": { inputUsdPer1M: 0.8, outputUsdPer1M: 4.0 },
  "groq:llama-3.3-70b-versatile": { inputUsdPer1M: 0.59, outputUsdPer1M: 0.79 },
  "groq:llama-3.1-8b-instant": { inputUsdPer1M: 0.05, outputUsdPer1M: 0.08 },
};

export function estimateAiRequestCostUsd(
  provider: AiProvider,
  modelName: string,
  inputTokens: number,
  outputTokens: number
): { estimatedCostUsd: number; pricingKnown: boolean } {
  const normalizedKey = `${provider}:${modelName.trim().toLowerCase()}`;
  const exact = MODEL_PRICING[normalizedKey];
  const prefixMatch =
    exact ??
    Object.entries(MODEL_PRICING).find(([key]) => normalizedKey.startsWith(key))?.[1];

  if (!prefixMatch) {
    return { estimatedCostUsd: 0, pricingKnown: false };
  }

  const inputCost = (inputTokens / 1_000_000) * prefixMatch.inputUsdPer1M;
  const outputCost = (outputTokens / 1_000_000) * prefixMatch.outputUsdPer1M;
  const total = Number((inputCost + outputCost).toFixed(6));

  return { estimatedCostUsd: total, pricingKnown: true };
}
