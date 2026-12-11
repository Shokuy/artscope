// Everything that talks to the Art Institute of Chicago API.
// The API is public and needs no key, so there is no secret in the client code.
// Docs: https://api.artic.edu/docs

export const API_BASE = 'https://api.artic.edu/api/v1';
export const PAGE_SIZE = 12;
// The API cannot page past 10 000 results, so neither can we.
const MAX_RESULTS = 10000;
const DEFAULT_IIIF = 'https://www.artic.edu/iiif/2';

const LIST_FIELDS = [
  'id', 'title', 'artist_title', 'date_display', 'image_id',
  'artwork_type_title', 'is_public_domain', 'thumbnail',
];
const DETAIL_FIELDS = [
  ...LIST_FIELDS, 'artist_display', 'place_of_origin', 'medium_display',
  'dimensions', 'department_title', 'credit_line', 'description',
];

/** An error with a message that can be shown to the user as it is. */
export class ApiError extends Error {
  constructor(message, status = 0) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

// Answers already received, by URL. Asking again for the same page
// (back to page 1, the same filters again) costs no request.
const cache = new Map();
const CACHE_LIMIT = 50;

/**
 * Turns the form's filters into the API's search request (Elasticsearch syntax).
 * A pure function: easy to test and to show in DevTools.
 */
export function buildSearchParams({ query = '', type = '', yearFrom = null, yearTo = null,
  publicDomain = false, sort = 'relevance', page = 1 }) {
  const filters = [{ exists: { field: 'image_id' } }]; // only works with a picture
  if (type) filters.push({ match_phrase: { artwork_type_title: type } });
  if (publicDomain) filters.push({ term: { is_public_domain: true } });
  if (yearFrom !== null) filters.push({ range: { date_start: { gte: yearFrom } } });
  if (yearTo !== null) filters.push({ range: { date_end: { lte: yearTo } } });

  const params = {
    query: { bool: { filter: filters } },
    fields: LIST_FIELDS,
    limit: PAGE_SIZE,
    page,
  };
  if (query) params.q = query;
  if (sort === 'newest') params.sort = [{ date_end: 'desc' }];
  if (sort === 'oldest') params.sort = [{ date_start: 'asc' }];
  return params;
}

/** The search URL: the whole request goes as JSON in one `params` parameter. */
export function buildSearchUrl(filters) {
  const json = JSON.stringify(buildSearchParams(filters));
  return `${API_BASE}/artworks/search?params=${encodeURIComponent(json)}`;
}

/** Address of a picture in the size we need (IIIF image server). */
export function imageUrl(iiifUrl, imageId, width = 400) {
  if (!imageId) return '';
  return `${iiifUrl || DEFAULT_IIIF}/${imageId}/full/${width},/0/default.jpg`;
}

/** fetch + JSON + readable errors + cache. `signal` cancels an outdated request. */
async function getJson(url, signal) {
  if (cache.has(url)) return cache.get(url);

  let response;
  try {
    response = await fetch(url, { signal });
  } catch (error) {
    if (error.name === 'AbortError') throw error; // cancelled on purpose, not a failure
    throw new ApiError('Нет соединения с сервером музея. Проверьте интернет и повторите.');
  }

  if (!response.ok) {
    if (response.status === 429) {
      throw new ApiError('Слишком много запросов. Подождите минуту и повторите.', 429);
    }
    if (response.status === 404) throw new ApiError('Произведение не найдено.', 404);
    throw new ApiError(`Сервер музея ответил ошибкой ${response.status}. Повторите позже.`, response.status);
  }

  let data;
  try {
    data = await response.json();
  } catch {
    throw new ApiError('Сервер вернул данные в неожиданном формате.');
  }

  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value); // drop the oldest
  cache.set(url, data);
  return data;
}

/** Search: returns the page of artworks and how many there are in total. */
export async function searchArtworks(filters, signal) {
  const data = await getJson(buildSearchUrl(filters), signal);
  const total = Math.min(data.pagination?.total ?? 0, MAX_RESULTS);
  return {
    items: Array.isArray(data.data) ? data.data : [],
    total,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
    iiifUrl: data.config?.iiif_url || DEFAULT_IIIF,
  };
}

/** One artwork with all its details, for the details window. */
export async function getArtwork(id, signal) {
  const url = `${API_BASE}/artworks/${encodeURIComponent(id)}?fields=${DETAIL_FIELDS.join(',')}`;
  const data = await getJson(url, signal);
  return { artwork: data.data, iiifUrl: data.config?.iiif_url || DEFAULT_IIIF };
}

/** For tests only. */
export function clearCache() {
  cache.clear();
}
