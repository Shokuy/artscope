// Reading and writing localStorage. Every call is wrapped in try/catch:
// storage can be full, switched off (private mode) or hold broken JSON,
// and the app must keep working in all of those cases.

export const KEYS = {
  collection: 'artscope.collection',
  settings: 'artscope.settings',
};

export const DEFAULT_SETTINGS = {
  theme: 'light',
  filters: { query: '', type: '', yearFrom: '', yearTo: '', publicDomain: false, sort: 'relevance' },
};

function readJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw === null ? fallback : JSON.parse(raw);
  } catch {
    return fallback; // broken JSON or storage unavailable
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // storage full or blocked
  }
}

/** A saved item is kept only if it has the fields the app relies on. */
function isValidItem(item) {
  return item !== null && typeof item === 'object'
    && Number.isInteger(item.id) && typeof item.title === 'string';
}

export function loadCollection() {
  const data = readJson(KEYS.collection, []);
  return Array.isArray(data) ? data.filter(isValidItem) : [];
}

export function saveCollection(items) {
  return writeJson(KEYS.collection, items);
}

export function loadSettings() {
  const saved = readJson(KEYS.settings, {});
  const safe = saved && typeof saved === 'object' ? saved : {};
  return {
    theme: safe.theme === 'dark' ? 'dark' : 'light',
    filters: { ...DEFAULT_SETTINGS.filters, ...(safe.filters || {}) },
  };
}

export function saveSettings(settings) {
  return writeJson(KEYS.settings, settings);
}
