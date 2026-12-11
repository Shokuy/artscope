import { describe, it, expect, beforeEach } from 'vitest';
import { createItem, addItem, removeItem, updateItem, hasItem, filterCollection } from '../../src/collection.js';
import { loadCollection, saveCollection, loadSettings, KEYS } from '../../src/storage.js';

const art = (id, title, artist) => createItem({ id, title, artist_title: artist, image_id: 'img' }, 'https://i');

describe('collection', () => {
  it('does not add the same artwork twice', () => {
    const one = addItem([], art(1, 'A', 'X'));
    expect(addItem(one, art(1, 'A', 'X'))).toHaveLength(1);
  });
  it('adds, updates and removes without changing the original array', () => {
    const start = [art(1, 'A', 'X')];
    const updated = updateItem(start, 1, { rating: 5, note: 'wow' });
    expect(start[0].rating).toBe(0);
    expect(updated[0]).toMatchObject({ rating: 5, note: 'wow' });
    expect(hasItem(removeItem(updated, 1), 1)).toBe(false);
  });
  it('searches by title, artist and note and sorts', () => {
    let items = [art(1, 'Water Lilies', 'Monet'), art(2, 'Nighthawks', 'Hopper')];
    items = updateItem(items, 2, { rating: 5, note: 'diner at night' });
    expect(filterCollection(items, 'monet')).toHaveLength(1);
    expect(filterCollection(items, 'DINER')[0].id).toBe(2);
    expect(filterCollection(items, '', 'rating')[0].id).toBe(2);
    expect(filterCollection(items, '', 'title')[0].title).toBe('Nighthawks');
  });
});

describe('storage', () => {
  beforeEach(() => {
    const data = new Map();
    globalThis.localStorage = {
      getItem: (key) => (data.has(key) ? data.get(key) : null),
      setItem: (key, value) => data.set(key, String(value)),
      removeItem: (key) => data.delete(key),
    };
  });

  it('saves and restores the collection', () => {
    saveCollection([art(1, 'A', 'X')]);
    expect(loadCollection()[0].title).toBe('A');
  });
  it('survives broken JSON', () => {
    localStorage.setItem(KEYS.collection, '{not json');
    expect(loadCollection()).toEqual([]);
  });
  it('drops items without the required fields', () => {
    localStorage.setItem(KEYS.collection, JSON.stringify([{ id: 'x' }, { id: 2, title: 'ok' }]));
    expect(loadCollection()).toHaveLength(1);
  });
  it('fills missing settings with defaults', () => {
    localStorage.setItem(KEYS.settings, JSON.stringify({ theme: 'dark' }));
    expect(loadSettings()).toMatchObject({ theme: 'dark', filters: { sort: 'relevance' } });
  });
  it('reports a failed write instead of crashing', () => {
    localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
    expect(saveCollection([])).toBe(false);
  });
});
