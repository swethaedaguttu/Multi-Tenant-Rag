import { config } from '../config/env';
import { logger } from '../config/logger';

export const OLLAMA_UNAVAILABLE_MESSAGE =
  'LLM service unavailable. Please ensure Ollama is running.';

export class OllamaUnavailableError extends Error {
  constructor(message: string = OLLAMA_UNAVAILABLE_MESSAGE) {
    super(message);
    this.name = 'OllamaUnavailableError';
  }
}

function buildUrl(path: string): string {
  const base = config.OLLAMA_BASE_URL.replace(/\/$/, '');
  return `${base}${path}`;
}

async function ollamaPost<T>(path: string, body: Record<string, unknown>): Promise<T> {
  try {
    const response = await fetch(buildUrl(path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });

    if (!response.ok) {
      const errorBody = await response.text().catch(() => '');
      logger.warn('Ollama request failed', {
        path,
        status: response.status,
        errorBody: errorBody.slice(0, 200),
      });
      throw new OllamaUnavailableError();
    }

    return (await response.json()) as T;
  } catch (err) {
    if (err instanceof OllamaUnavailableError) throw err;
    logger.warn('Ollama unreachable', {
      path,
      error: err instanceof Error ? err.message : err,
    });
    throw new OllamaUnavailableError();
  }
}

/**
 * Generates a vector embedding via Ollama (nomic-embed-text).
 */
export async function getEmbedding(text: string): Promise<number[]> {
  const data = await ollamaPost<{ embedding?: number[] }>('/api/embeddings', {
    model: config.OLLAMA_EMBED_MODEL,
    prompt: text,
  });

  if (!data.embedding?.length) {
    logger.warn('Ollama returned empty embedding');
    throw new OllamaUnavailableError();
  }

  return data.embedding;
}

/**
 * Generates text via Ollama (phi3:mini) using /api/generate.
 */
export async function generateAnswer(prompt: string): Promise<string> {
  const data = await ollamaPost<{ response?: string }>('/api/generate', {
    model: config.OLLAMA_MODEL,
    prompt,
    stream: false,
  });

  const text = data.response?.trim();
  if (!text) {
    logger.warn('Ollama returned empty generation response');
    throw new OllamaUnavailableError();
  }

  return text;
}
