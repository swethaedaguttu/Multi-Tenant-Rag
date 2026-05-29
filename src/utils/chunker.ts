import { TextChunk } from '../types';
import { config } from '../config/env';

/**
 * Splits text into overlapping chunks for embedding.
 *
 * Design decisions:
 * - Fixed character-based chunking (not sentence/word) for predictability
 * - Overlap ensures context isn't lost at chunk boundaries
 * - Empty chunks are filtered out to avoid wasted embeddings
 */
export function chunkText(
  text: string,
  chunkSize: number = config.RAG_CHUNK_SIZE,
  overlap: number = config.RAG_CHUNK_OVERLAP
): TextChunk[] {
  const chunks: TextChunk[] = [];
  const cleanedText = cleanText(text);

  if (cleanedText.length === 0) return [];

  let startChar = 0;
  let chunkIndex = 0;

  while (startChar < cleanedText.length) {
    const endChar = Math.min(startChar + chunkSize, cleanedText.length);
    const content = cleanedText.slice(startChar, endChar).trim();

    if (content.length > 0) {
      chunks.push({ content, chunkIndex, startChar, endChar });
      chunkIndex++;
    }

    // Move forward by (chunkSize - overlap) to create sliding window
    startChar += chunkSize - overlap;
  }

  return chunks;
}

/**
 * Normalizes extracted PDF text:
 * - Collapses multiple whitespace/newlines into single spaces
 * - Removes non-printable characters
 * - Strips excessive blank lines
 */
export function cleanText(text: string): string {
  return text
    .replace(/\r\n/g, '\n')          // Normalize line endings
    .replace(/\n{3,}/g, '\n\n')       // Collapse multiple blank lines
    .replace(/[ \t]+/g, ' ')          // Collapse horizontal whitespace
    .replace(/[^\x20-\x7E\n]/g, ' ')  // Remove non-ASCII non-printable chars
    .trim();
}
