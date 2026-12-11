// The app's logic: state, events, navigation. It ties the modules together:
// api.js (requests), storage.js (localStorage), collection.js (saved artworks),
// validation.js (checks of input) and ui.js (drawing the page).

import './styles.css';
import { searchArtworks, getArtwork, ApiError } from './api.js';
import { loadCollection, saveCollection, loadSettings, saveSettings, KEYS, DEFAULT_SETTINGS } from './storage.js';
import { createItem, hasItem, addItem, removeItem, updateItem, filterCollection } from './collection.js';
import { validateQuery, validateYears, validateNote, LIMITS } from './validation.js';
import { debounce, formatNumber, plural, sortArtworks } from './utils.js';
import {
  renderStatus, renderResults, renderPagination, renderDetails, renderCollection,
  setSaveButton, setFieldError, showToast,
} from './ui.js';

const SEARCH_DELAY = 500; // ms after the last key press before a request goes out

// ---------- State: everything the app remembers while it runs ----------
const state = {
  settings: loadSettings(),
  collection: loadCollection(),
  page: 1,
  lastRequestKey: '', // the last request sent, to never send the same one twice
  lastResult: null, // the page of results on screen, to re-sort it without a request
  controller: null, // AbortController of the request in flight
  editingId: null, // the artwork whose note is being edited
};

// ---------- Elements ----------
const $ = (id) => document.getElementById(id);
const dom = {
  form: $('search-form'),
  query: $('query'),
  queryError: $('query-error'),
  type: $('type'),
  yearFrom: $('year-from'),
  yearTo: $('year-to'),
  yearsError: $('years-error'),
  publicDomain: $('public-domain'),
  sort: $('sort'),
  reset: $('reset'),
  resultsInfo: $('results-info'),
  results: $('results'),
  pagination: $('pagination'),
  viewSearch: $('view-search'),
  viewCollection: $('view-collection'),
  navLinks: document.querySelectorAll('[data-route]'),
  collectionCount: $('collection-count'),
  collectionSearch: $('collection-search'),
  collectionSort: $('collection-sort'),
  collectionInfo: $('collection-info'),
  collectionList: $('collection-list'),
  detailsDialog: $('details-dialog'),
  detailsBody: $('details-body'),
  noteDialog: $('note-dialog'),
  noteForm: $('note-form'),
  noteTitle: $('note-title'),
  note: $('note'),
  noteError: $('note-error'),
  noteCounter: $('note-counter'),
  rating: $('rating'),
  ratingError: $('rating-error'),
  themeToggle: $('theme-toggle'),
  toast: $('toast'),
};

// ---------- Settings: theme and the last search survive a reload ----------
function applyTheme() {
  document.documentElement.dataset.theme = state.settings.theme;
  dom.themeToggle.textContent = state.settings.theme === 'dark' ? 'Светлая тема' : 'Тёмная тема';
}

function fillForm(filters) {
  dom.query.value = filters.query;
  dom.type.value = filters.type;
  dom.yearFrom.value = filters.yearFrom;
  dom.yearTo.value = filters.yearTo;
  dom.publicDomain.checked = Boolean(filters.publicDomain);
  dom.sort.value = filters.sort;
}

function readRawForm() {
  return {
    query: dom.query.value,
    type: dom.type.value,
    yearFrom: dom.yearFrom.value,
    yearTo: dom.yearTo.value,
    publicDomain: dom.publicDomain.checked,
    sort: dom.sort.value,
  };
}

function persistSettings() {
  if (!saveSettings(state.settings)) showToast(dom.toast, 'Не удалось сохранить настройки в браузере');
}

// ---------- Search ----------
/** Checks the form. Shows the errors next to the fields; returns the filters or null. */
function validateForm() {
  const raw = readRawForm();
  const query = validateQuery(raw.query);
  const years = validateYears(raw.yearFrom, raw.yearTo);
  setFieldError(dom.query, dom.queryError, query.ok ? '' : query.error);
  setFieldError(dom.yearFrom, dom.yearsError, years.ok ? '' : years.error);
  dom.yearTo.toggleAttribute('aria-invalid', !years.ok);
  if (!query.ok || !years.ok) return null;

  return {
    query: query.value,
    type: raw.type,
    yearFrom: years.value.from,
    yearTo: years.value.to,
    publicDomain: raw.publicDomain,
    sort: raw.sort,
  };
}

/** Draws the page of results on screen, sorted as the form says. */
function drawResults() {
  const { items, totalPages } = state.lastResult;
  renderResults(dom.results, sortArtworks(items, dom.sort.value), {
    isSaved: (id) => hasItem(state.collection, id),
    onOpen: openDetails,
    onToggleSave: toggleSave,
  });
  renderPagination(dom.pagination, state.page, totalPages, (next) => {
    runSearch(next);
    dom.viewSearch.scrollIntoView({ behavior: 'smooth' });
  });
}

async function runSearch(page = 1) {
  const filters = validateForm();
  if (!filters) return; // the errors are already on the screen

  state.settings.filters = readRawForm();
  persistSettings();

  // Sorting happens on the client, so it is not part of the request.
  const { sort, ...requestFilters } = filters;
  const request = { ...requestFilters, page };
  const key = JSON.stringify(request);
  if (key === state.lastRequestKey) {
    // The same request is already on screen: at most re-sort it, no new request.
    if (state.lastResult) drawResults();
    return;
  }
  state.lastRequestKey = key;
  state.lastResult = null;
  state.page = page;

  // A newer request makes the previous one useless: cancel it.
  state.controller?.abort();
  state.controller = new AbortController();

  dom.resultsInfo.textContent = 'Загрузка…';
  dom.pagination.replaceChildren();
  renderStatus(dom.results, { type: 'loading' });

  try {
    const result = await searchArtworks(request, state.controller.signal);
    if (result.items.length === 0) {
      dom.resultsInfo.textContent = '';
      renderStatus(dom.results, {
        type: 'empty',
        message: 'Попробуйте другой запрос или ослабьте фильтры.',
      });
      return;
    }
    dom.resultsInfo.textContent = `Найдено ${formatNumber(result.total)} ${plural(result.total, ['работа', 'работы', 'работ'])}`;
    state.lastResult = result;
    drawResults();
  } catch (error) {
    if (error.name === 'AbortError') return; // replaced by a newer search
    state.lastRequestKey = ''; // let "Повторить" send the same request again
    dom.resultsInfo.textContent = '';
    renderStatus(dom.results, {
      type: 'error',
      message: error instanceof ApiError ? error.message : 'Неизвестная ошибка.',
      onRetry: () => runSearch(page),
    });
    console.error(error);
  }
}

const runSearchLater = debounce(() => runSearch(1), SEARCH_DELAY);

// ---------- Collection ----------
function commitCollection(next) {
  state.collection = next;
  if (!saveCollection(next)) showToast(dom.toast, 'Не удалось сохранить коллекцию: хранилище браузера недоступно');
  refreshCollectionViews();
}

/** Updates everything that shows the collection, without redrawing the search results. */
function refreshCollectionViews() {
  const count = state.collection.length;
  dom.collectionCount.textContent = String(count);
  // Only the save buttons change on the search page, not the whole grid.
  document.querySelectorAll('[data-save-id]').forEach((button) => {
    setSaveButton(button, hasItem(state.collection, Number(button.dataset.saveId)));
  });
  if (!dom.viewCollection.hidden) drawCollection();
}

function toggleSave(artwork) {
  if (hasItem(state.collection, artwork.id)) {
    commitCollection(removeItem(state.collection, artwork.id));
    showToast(dom.toast, 'Удалено из коллекции');
  } else {
    commitCollection(addItem(state.collection, createItem(artwork)));
    showToast(dom.toast, 'Добавлено в коллекцию');
  }
}

function drawCollection() {
  const items = filterCollection(state.collection, dom.collectionSearch.value, dom.collectionSort.value);
  const total = state.collection.length;
  if (total === 0) {
    dom.collectionInfo.textContent = '';
    renderStatus(dom.collectionList, {
      type: 'empty',
      message: 'Коллекция пуста. Найдите работу в поиске и нажмите «В коллекцию».',
    });
    return;
  }
  if (items.length === 0) {
    dom.collectionInfo.textContent = '';
    renderStatus(dom.collectionList, { type: 'empty', message: 'В коллекции нет совпадений с этим текстом.' });
    return;
  }
  dom.collectionInfo.textContent = `Показано ${items.length} из ${total}`;
  renderCollection(dom.collectionList, items, {
    onOpen: openDetails,
    onEdit: openNoteForm,
    onRemove: (id) => {
      commitCollection(removeItem(state.collection, id));
      showToast(dom.toast, 'Удалено из коллекции');
    },
  });
}

// ---------- Note form ----------
function updateNoteCounter() {
  dom.noteCounter.textContent = `${dom.note.value.trim().length} / ${LIMITS.noteMax}`;
}

function openNoteForm(id) {
  const item = state.collection.find((entry) => entry.id === id);
  if (!item) return;
  state.editingId = id;
  dom.noteTitle.textContent = item.title;
  dom.note.value = item.note;
  dom.rating.value = item.rating ? String(item.rating) : '';
  setFieldError(dom.note, dom.noteError, '');
  setFieldError(dom.rating, dom.ratingError, '');
  updateNoteCounter();
  dom.noteDialog.showModal();
}

function submitNoteForm(event) {
  event.preventDefault();
  const result = validateNote(dom.note.value, dom.rating.value);
  setFieldError(dom.note, dom.noteError, result.errors?.note);
  setFieldError(dom.rating, dom.ratingError, result.errors?.rating);
  if (!result.ok) return;
  commitCollection(updateItem(state.collection, state.editingId, result.value));
  dom.noteDialog.close();
  showToast(dom.toast, 'Заметка сохранена');
}

// ---------- Details window ----------
let detailsController = null;

async function openDetails(id) {
  detailsController?.abort();
  detailsController = new AbortController();
  dom.detailsBody.replaceChildren();
  renderStatus(dom.detailsBody, { type: 'loading' });
  if (!dom.detailsDialog.open) dom.detailsDialog.showModal();
  try {
    const artwork = await getArtwork(id, detailsController.signal);
    renderDetails(dom.detailsBody, artwork, {
      isSaved: (artworkId) => hasItem(state.collection, artworkId),
      onToggleSave: toggleSave,
    });
  } catch (error) {
    if (error.name === 'AbortError') return;
    renderStatus(dom.detailsBody, {
      type: 'error',
      message: error instanceof ApiError ? error.message : 'Неизвестная ошибка.',
      onRetry: () => openDetails(id),
    });
  }
}

// ---------- Navigation: #/search and #/collection ----------
function route() {
  const isCollection = window.location.hash === '#/collection';
  dom.viewSearch.hidden = isCollection;
  dom.viewCollection.hidden = !isCollection;
  dom.navLinks.forEach((link) => {
    const active = link.dataset.route === (isCollection ? 'collection' : 'search');
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  if (isCollection) drawCollection();
  else runSearch(state.page); // does nothing if these results are already shown
}

// ---------- Events ----------
function bindEvents() {
  dom.form.addEventListener('submit', (event) => {
    event.preventDefault();
    runSearch(1); // Enter: search at once
  });
  dom.form.addEventListener('input', (event) => {
    // Typing waits for a pause; a list or a checkbox searches at once.
    if (event.target.matches('input[type="search"], input[type="text"]')) runSearchLater();
    else runSearch(1);
  });
  dom.reset.addEventListener('click', () => {
    fillForm(DEFAULT_SETTINGS.filters);
    runSearch(1);
  });

  dom.collectionSearch.addEventListener('input', debounce(drawCollection, 250));
  dom.collectionSort.addEventListener('change', drawCollection);

  dom.noteForm.addEventListener('submit', submitNoteForm);
  dom.note.addEventListener('input', updateNoteCounter);
  $('note-cancel').addEventListener('click', () => dom.noteDialog.close());
  $('details-close').addEventListener('click', () => dom.detailsDialog.close());
  dom.detailsDialog.addEventListener('close', () => detailsController?.abort());
  // A click on the dark backdrop closes a window.
  for (const dialog of [dom.detailsDialog, dom.noteDialog]) {
    dialog.addEventListener('click', (event) => { if (event.target === dialog) dialog.close(); });
  }

  dom.themeToggle.addEventListener('click', () => {
    state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark';
    applyTheme();
    persistSettings();
  });

  window.addEventListener('hashchange', route);
  // Another tab changed the collection: take its version.
  window.addEventListener('storage', (event) => {
    if (event.key === KEYS.collection) {
      state.collection = loadCollection();
      refreshCollectionViews();
    }
  });
}

applyTheme();
fillForm(state.settings.filters);
bindEvents();
refreshCollectionViews();
route();
