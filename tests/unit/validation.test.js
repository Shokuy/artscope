import { describe, it, expect } from 'vitest';
import { validateQuery, parseYear, validateYears, validateNote } from '../../src/validation.js';

describe('validateQuery', () => {
  it('allows an empty query (show everything)', () => {
    expect(validateQuery('   ')).toEqual({ ok: true, value: '' });
  });
  it('rejects one character', () => {
    expect(validateQuery('a').ok).toBe(false);
  });
  it('rejects more than 100 characters', () => {
    expect(validateQuery('x'.repeat(101)).ok).toBe(false);
  });
  it('trims spaces', () => {
    expect(validateQuery('  monet ')).toEqual({ ok: true, value: 'monet' });
  });
});

describe('years', () => {
  it('empty year is null', () => {
    expect(parseYear('')).toEqual({ ok: true, value: null });
  });
  it('rejects text and fractions', () => {
    expect(parseYear('19a').ok).toBe(false);
    expect(parseYear('1900.5').ok).toBe(false);
  });
  it('accepts years BC as negative numbers', () => {
    expect(parseYear('-500')).toEqual({ ok: true, value: -500 });
  });
  it('rejects a year in the future', () => {
    expect(parseYear(String(new Date().getFullYear() + 1)).ok).toBe(false);
  });
  it('rejects "from" greater than "to"', () => {
    const result = validateYears('1900', '1800');
    expect(result.ok).toBe(false);
    expect(result.error).toMatch(/больше/);
  });
  it('accepts a correct range', () => {
    expect(validateYears('1800', '1900')).toEqual({ ok: true, value: { from: 1800, to: 1900 } });
  });
});

describe('validateNote', () => {
  it('requires a rating', () => {
    const result = validateNote('nice', '');
    expect(result.ok).toBe(false);
    expect(result.errors.rating).toBeTruthy();
  });
  it('rejects a note of spaces only', () => {
    expect(validateNote('    ', '4').errors.note).toMatch(/пробел/);
  });
  it('rejects a note over 300 characters', () => {
    expect(validateNote('я'.repeat(301), '4').errors.note).toMatch(/300/);
  });
  it('keeps HTML-looking text as plain text', () => {
    expect(validateNote('<b>hi</b>', '5')).toEqual({ ok: true, value: { note: '<b>hi</b>', rating: 5 } });
  });
});
