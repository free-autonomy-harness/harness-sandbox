export const MODELS = [
  'nvidia/nemotron-3.5-super-vl-120b-a12b',
  'mistralai/mistral-large-4-1t-a52b',
  'z-ai/glm-5.3-flash',
  'minimaxai/minimax-m3.1-flash',
  'moonshotai/kimi-k3.1-pro',
] as const;

export type ModelId = typeof MODELS[number];

function isModelId(value: string): value is ModelId {
  return (MODELS as readonly string[]).includes(value);
}

function readDefaultModel(): ModelId {
  let configured: string | undefined;
  try {
    configured = import.meta.env.VITE_DEFAULT_MODEL;
  } catch {
    // import.meta.env is unavailable in some contexts (e.g. Vite config CJS loader).
    configured = undefined;
  }
  if (typeof configured === 'string' && isModelId(configured)) return configured;
  return MODELS[0];
}

export const DEFAULT_MODEL: ModelId = readDefaultModel();
