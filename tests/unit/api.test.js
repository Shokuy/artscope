import { describe, it, expect, vi, beforeEach } from 'vitest';
import { buildSearchParams, buildSearchUrl, normalizeArtwork, searchArtworks, ApiError, clearCache } from '../../src/api.js';
import { sortArtworks, debounce } from '../../src/utils.js';

describe('sortArtworks', () => {
  const items = [
    { title: 'B', yearStart: 1900, yearEnd: 1905 },
    { title: 'A', yearStart: 1500, yearEnd: 1510 },
    { title: 'C', yearStart: null, yearEnd: null },
  ];
  it('keeps the API order for relevance', () => {
    expect(sortArtworks(items, 'relevance')).toBe(items);
  });
  it('sorts by year both ways, unknown years last', () => {
    expect(sortArtworks(items, 'oldest').map((i) => i.title)).toEqual(['A', 'B', 'C']);
    expect(sortArtworks(items, 'newest').map((i) => i.title)).toEqual(['B', 'A', 'C']);
  });
  it('sorts by title without changing the original array', () => {
    expect(sortArtworks(items, 'title').map((i) => i.title)).toEqual(['A', 'B', 'C']);
    expect(items[0].title).toBe('B');
  });
});

describe('debounce', () => {
  it('calls once after a pause', () => {
    vi.useFakeTimers();
    const fn = vi.fn();
    const later = debounce(fn, 500);
    later(1); later(2); later(3);
    vi.advanceTimersByTime(499);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(3);
    vi.useRealTimers();
  });
});

describe('buildSearchParams', () => {
  it('always asks only for works with a picture, page 1 from 0', () => {
    const params = buildSearchParams({ page: 1 });
    expect(params.get('has_image')).toBe('1');
    expect(params.get('skip')).toBe('0');
    expect(params.has('q')).toBe(false);
  });
  it('adds every chosen filter, the sort and the offset', () => {
    const params = buildSearchParams({
      query: 'cats', type: 'Painting', yearFrom: 1800, yearTo: 1900, publicDomain: true, sort: 'newest', page: 3,
    });
    expect(params.get('q')).toBe('cats');
    expect(params.get('type')).toBe('Painting');
    expect(params.get('created_after')).toBe('1800');
    expect(params.get('created_before')).toBe('1900');
    expect(params.get('cc0')).toBe('1');
    expect(params.has('orderby')).toBe(false); // sorting is done on the client
    expect(params.get('skip')).toBe('24');
  });
  it('encodes special characters in the URL', () => {
    expect(buildSearchUrl({ query: 'a&b' })).toContain('q=a%26b');
  });
});

describe('normalizeArtwork', () => {
  it('turns the API record into the app shape', () => {
    const art = normalizeArtwork({
      id: 7, title: 'T', creators: [{ description: 'Claude Monet (French, 1840-1926)' }],
      images: { web: { url: 'https://img/7.jpg' } }, share_license_status: 'CC0', culture: ['France'],
    });
    expect(art).toMatchObject({ id: 7, artist: 'Claude Monet (French, 1840-1926)', image: 'https://img/7.jpg', isPublicDomain: true, culture: 'France' });
  });
  it('fills gaps with readable defaults', () => {
    expect(normalizeArtwork({ id: 1 })).toMatchObject({ title: 'Без названия', artist: 'Автор неизвестен', image: '' });
  });
});

describe('searchArtworks', () => {
  beforeEach(() => {
    clearCache();
    vi.restoreAllMocks();
  });

  it('parses the JSON answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      info: { total: 30 }, data: [{ id: 1, title: 'A' }],
    }))));
    const result = await searchArtworks({ query: 'a1' });
    expect(result.items[0]).toMatchObject({ id: 1, title: 'A' });
    expect(result.total).toBe(30);
    expect(result.totalPages).toBe(3);
  });

  it('does not send the same request twice (cache)', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ info: { total: 0 }, data: [] })));
    vi.stubGlobal('fetch', fetchMock);
    await searchArtworks({ query: 'same' });
    await searchArtworks({ query: 'same' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('turns HTTP 500 into a readable ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('fail', { status: 500 })));
    await expect(searchArtworks({ query: 'boom' })).rejects.toBeInstanceOf(ApiError);
  });

  it('turns a network failure into a readable ApiError', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(searchArtworks({ query: 'offline' })).rejects.toThrow(/соединения/);
  });
});
