// The user's collection: pure functions over an array of saved artworks.
// They never change the array they get, they return a new one,
// so main.js always saves and redraws exactly what it got back.

/** What we keep about an artwork (already normalized by api.js). The picture
 *  address is stored too, so the collection shows without any request to the API. */
export function createItem(artwork) {
  return {
    id: artwork.id,
    title: artwork.title,
    artist: artwork.artist,
    date: artwork.date,
    image: artwork.image,
    note: '',
    rating: 0,
    addedAt: Date.now(),
  };
}

export function hasItem(items, id) {
  return items.some((item) => item.id === id);
}

export function addItem(items, item) {
  return hasItem(items, item.id) ? items : [item, ...items];
}

export function removeItem(items, id) {
  return items.filter((item) => item.id !== id);
}

export function updateItem(items, id, changes) {
  return items.map((item) => (item.id === id ? { ...item, ...changes } : item));
}

/** Search inside the collection (title, artist, note) and sort it. */
export function filterCollection(items, text = '', sort = 'added') {
  const needle = text.trim().toLowerCase();
  const found = needle
    ? items.filter((item) => [item.title, item.artist, item.note]
      .some((field) => String(field).toLowerCase().includes(needle)))
    : [...items];

  const sorters = {
    added: (a, b) => b.addedAt - a.addedAt,
    rating: (a, b) => b.rating - a.rating,
    title: (a, b) => a.title.localeCompare(b.title, 'ru'),
  };
  return found.sort(sorters[sort] || sorters.added);
}
