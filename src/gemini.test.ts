import { describe, expect, it } from 'vitest';
import { looksLikeKey } from './gemini';

describe('looksLikeKey', () => {
  it('accepts classic and AQ. keys', () => {
    expect(looksLikeKey(`AIza${'x'.repeat(35)}`)).toBe(true);
    expect(looksLikeKey('AQ.Ab8RN6Liqk6eQ9SNT8oejOPar_abc-def.ghi123')).toBe(true);
    expect(looksLikeKey('  AQ.Ab8RN6Liqk6eQ9SNT8oejOPar12  ')).toBe(true);
    expect(looksLikeKey('AQ.Ab8RN6Liqk6eQ9SNT8oejOPar+a/b=c~d')).toBe(true);
    expect(looksLikeKey('\u200BAQ.Ab8RN6Liqk6eQ9SNT8o\u200BejOPar12\uFEFF')).toBe(true);
  });
  it('rejects other text', () => {
    expect(looksLikeKey('')).toBe(false);
    expect(looksLikeKey('AIza123')).toBe(false);
    expect(looksLikeKey('AQ.short')).toBe(false);
    expect(looksLikeKey('hello world')).toBe(false);
  });
});
