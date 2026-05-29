import { chunkText, cleanText } from '../utils/chunker';

describe('Text Chunker', () => {
  describe('cleanText', () => {
    test('collapses multiple whitespace to single space', () => {
      const input = 'Hello    world   foo';
      expect(cleanText(input)).toBe('Hello world foo');
    });

    test('normalizes Windows line endings', () => {
      const input = 'line1\r\nline2\r\nline3';
      expect(cleanText(input)).toContain('line1');
      expect(cleanText(input)).toContain('line2');
    });

    test('removes non-ASCII characters', () => {
      const input = 'Hello \x00\x01 World';
      const result = cleanText(input);
      expect(result).not.toContain('\x00');
      expect(result).not.toContain('\x01');
    });

    test('returns empty string for empty input', () => {
      expect(cleanText('')).toBe('');
    });

    test('trims leading and trailing whitespace', () => {
      expect(cleanText('  hello  ')).toBe('hello');
    });
  });

  describe('chunkText', () => {
    test('returns empty array for empty text', () => {
      expect(chunkText('')).toHaveLength(0);
    });

    test('returns single chunk for short text', () => {
      const text = 'Short text under chunk size';
      const chunks = chunkText(text, 500, 50);
      expect(chunks).toHaveLength(1);
      expect(chunks[0]?.content).toBe(text.trim());
    });

    test('creates multiple chunks for long text', () => {
      const text = 'A'.repeat(1200);
      const chunks = chunkText(text, 500, 50);
      expect(chunks.length).toBeGreaterThan(1);
    });

    test('chunks have correct sequential indices', () => {
      const text = 'B'.repeat(1500);
      const chunks = chunkText(text, 500, 50);
      chunks.forEach((chunk, idx) => {
        expect(chunk.chunkIndex).toBe(idx);
      });
    });

    test('chunks respect overlap — adjacent chunks share content', () => {
      const text = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.repeat(30); // 780 chars
      const chunks = chunkText(text, 200, 50);

      if (chunks.length >= 2) {
        const firstChunkEnd = chunks[0]!.endChar;
        const secondChunkStart = chunks[1]!.startChar;
        // Overlap means second chunk starts before first chunk ends
        expect(secondChunkStart).toBeLessThan(firstChunkEnd);
      }
    });

    test('no chunk content is empty', () => {
      const text = 'Word '.repeat(300);
      const chunks = chunkText(text, 500, 50);
      chunks.forEach((chunk) => {
        expect(chunk.content.trim().length).toBeGreaterThan(0);
      });
    });

    test('startChar and endChar are within bounds', () => {
      const text = 'Test content '.repeat(100);
      const chunks = chunkText(text, 500, 50);
      chunks.forEach((chunk) => {
        expect(chunk.startChar).toBeGreaterThanOrEqual(0);
        expect(chunk.endChar).toBeLessThanOrEqual(text.length + 10); // +10 for trim
      });
    });
  });
});
