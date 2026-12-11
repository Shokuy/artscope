// Small helpers used by several modules.

/**
 * Delays calling `fn` until the user has stopped triggering it for `delay` ms.
 * Used for the search field: one request after typing instead of one per key.
 */
export function debounce(fn, delay) {
  let timerId = null;
  return function debounced(...args) {
    clearTimeout(timerId);
    timerId = setTimeout(() => fn(...args), delay);
  };
}

/**
 * Turns an HTML string from the API into plain text.
 * DOMParser builds a separate document that is never shown and runs no scripts,
 * so the result can be put on the page with textContent safely.
 */
export function htmlToText(html) {
  if (!html) return '';
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return (doc.body.textContent || '').replace(/\s+/g, ' ').trim();
}

/** 12345 -> "12 345" */
export function formatNumber(value) {
  return new Intl.NumberFormat('ru-RU').format(value);
}

/** Russian plural: plural(5, ['работа', 'работы', 'работ']) -> "работ" */
export function plural(n, forms) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return forms[0];
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return forms[1];
  return forms[2];
}

/**
 * Sorts a page of results on the client. The API's own `orderby` currently
 * answers an empty list for any value (checked 11.12.2026), so sorting the
 * loaded page is the honest option, and it costs no request at all.
 */
export function sortArtworks(items, sort) {
  const byYear = (item, fallback) => (item.yearStart ?? item.yearEnd ?? fallback);
  const sorters = {
    title: (a, b) => a.title.localeCompare(b.title, 'ru'),
    oldest: (a, b) => byYear(a, Infinity) - byYear(b, Infinity),
    newest: (a, b) => (b.yearEnd ?? b.yearStart ?? -Infinity) - (a.yearEnd ?? a.yearStart ?? -Infinity),
  };
  return sorters[sort] ? [...items].sort(sorters[sort]) : items; // 'relevance': the API's order
}
