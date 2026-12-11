import { describe, it, expect, vi, beforeEach } from 'vitest';
import { buildSearchParams, buildSearchUrl, imageUrl, searchArtworks, ApiError, clearCache } from '../../src/api.js';

describe('buildSearchParams', () => {
  it('always asks only for works with a picture', () => {
    const params = buildSearchParams({ page: 1 });
    expect(params.query.bool.filter).toContainEqual({ exists: { field: 'image_id' } });
    expect(params.q).toBeUndefined();
  });
  it('adds every chosen filter and the sort', () => {
    const params = buildSearchParams({
      query: 'cats', type: 'Painting', yearFrom: 1800, yearTo: 1900, publicDomain: true, sort: 'newest', page: 3,
    });
    expect(params.q).toBe('cats');
    expect(params.page).toBe(3);
    expect(params.sort).toEqual([{ date_end: 'desc' }]);
    expect(params.query.bool.filter).toHaveLength(5);
  });
  it('encodes the request into the URL', () => {
    expect(buildSearchUrl({ query: 'a&b' })).toContain(encodeURIComponent('"q":"a&b"'));
  });
});

describe('imageUrl', () => {
  it('builds an IIIF address', () => {
    expect(imageUrl('https://x/iiif/2', 'abc', 400)).toBe('https://x/iiif/2/abc/full/400,/0/default.jpg');
  });
  it('returns an empty string without an image', () => {
    expect(imageUrl('https://x', null)).toBe('');
  });
});

describe('searchArtworks', () => {
  beforeEach(() => {
    clearCache();
    vi.restoreAllMocks();
  });

  it('parses the JSON answer', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      pagination: { total: 30 }, data: [{ id: 1, title: 'A' }], config: { iiif_url: 'https://i' },
    }))));
    const result = await searchArtworks({ query: 'a1' });
    expect(result.items).toHaveLength(1);
    expect(result.totalPages).toBe(3);
    expect(result.iiifUrl).toBe('https://i');
  });

  it('does not send the same request twice (cache)', async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ pagination: { total: 0 }, data: [] })));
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
