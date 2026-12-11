// Everything that talks to the Cleveland Museum of Art Open Access API.
// The API is public and needs no key, so there is no secret in the client code.
// Docs: https://openaccess-api.clevelandart.org

export const API_BASE = 'https://openaccess-api.clevelandart.org/api';
export const PAGE_SIZE = 12;
// We let the user page through at most this many results (about 83 pages).
const MAX_RESULTS = 1000;

// Only the fields the app shows: smaller answers, faster pages.
const LIST_FIELDS = 'id,title,creation_date,creation_date_earliest,creation_date_latest,creators,type,images,share_license_status';
const DETAIL_FIELDS = `${LIST_FIELDS},technique,measurements,department,culture,description,did_you_know,url`;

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
 * Turns the form's filters into the API's query parameters.
 * A pure function: easy to test and to show in DevTools (Network tab).
 */
export function buildSearchParams({ query = '', type = '', yearFrom = null, yearTo = null,
  publicDomain = false, page = 1 }) {
  const params = new URLSearchParams({
    has_image: '1', // only works with a picture
    limit: String(PAGE_SIZE),
    skip: String((page - 1) * PAGE_SIZE),
    fields: LIST_FIELDS,
  });
  if (query) params.set('q', query);
  if (type) params.set('type', type);
  if (publicDomain) params.set('cc0', '1');
  if (yearFrom !== null) params.set('created_after', String(yearFrom));
  if (yearTo !== null) params.set('created_before', String(yearTo));
  return params;
}

export function buildSearchUrl(filters) {
  return `${API_BASE}/artworks/?${buildSearchParams(filters)}`;
}

/**
 * The API's record turned into the shape the app uses.
 * If the museum renames a field, only this function changes.
 */
export function normalizeArtwork(raw) {
  const creators = Array.isArray(raw.creators) ? raw.creators : [];
  const culture = Array.isArray(raw.culture) ? raw.culture.join(', ') : raw.culture;
  return {
    id: raw.id,
    title: raw.title || 'Без названия',
    artist: creators.map((creator) => creator.description).filter(Boolean).join('; ') || 'Автор неизвестен',
    date: raw.creation_date || '',
    yearStart: Number.isFinite(raw.creation_date_earliest) ? raw.creation_date_earliest : null,
    yearEnd: Number.isFinite(raw.creation_date_latest) ? raw.creation_date_latest : null,
    type: raw.type || '',
    image: raw.images?.web?.url || '',
    isPublicDomain: raw.share_license_status === 'CC0',
    technique: raw.technique || '',
    dimensions: typeof raw.measurements === 'string' ? raw.measurements : '',
    department: raw.department || '',
    culture: culture || '',
    description: raw.description || '', // may contain HTML: ui.js shows only its text
    funFact: raw.did_you_know || '',
    url: raw.url || '',
  };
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
  const total = Math.min(data.info?.total ?? 0, MAX_RESULTS);
  const items = Array.isArray(data.data) ? data.data.map(normalizeArtwork) : [];
  return {
    items,
    total: data.info?.total ?? 0,
    totalPages: Math.max(1, Math.ceil(total / PAGE_SIZE)),
  };
}

/** One artwork with all its details, for the details window. */
export async function getArtwork(id, signal) {
  const url = `${API_BASE}/artworks/${encodeURIComponent(id)}?fields=${DETAIL_FIELDS}`;
  const data = await getJson(url, signal);
  if (!data.data) throw new ApiError('Произведение не найдено.', 404);
  return normalizeArtwork(data.data);
}

/** For tests only. */
export function clearCache() {
  cache.clear();
}
