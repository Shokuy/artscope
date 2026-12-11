// Building the page. Every piece of text goes in through textContent
// or setAttribute, never through innerHTML, so nothing the user types
// or the API returns can turn into HTML or a script.

import { imageUrl } from './api.js';
import { htmlToText } from './utils.js';

/**
 * Creates an element: el('p', { className: 'note', text: 'Hi' }, [child1, child2]).
 * `text` goes to textContent, `attrs` to setAttribute: both are safe for any string.
 */
export function el(tag, { className, text, attrs } = {}, children = []) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  if (attrs) {
    for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, String(value));
  }
  for (const child of children) if (child) node.append(child);
  return node;
}

/** Loading, empty result or error, in place of the list. */
export function renderStatus(container, { type, message, onRetry }) {
  container.replaceChildren();
  if (type === 'loading') {
    container.setAttribute('aria-busy', 'true');
    for (let i = 0; i < 6; i += 1) container.append(el('div', { className: 'card skeleton' }));
    return;
  }
  container.removeAttribute('aria-busy');
  const box = el('div', { className: `status status-${type}`, attrs: { role: type === 'error' ? 'alert' : 'status' } }, [
    el('p', { className: 'status-title', text: type === 'error' ? 'Не удалось загрузить' : 'Ничего не найдено' }),
    el('p', { text: message }),
  ]);
  if (onRetry) {
    const retry = el('button', { className: 'btn', text: 'Повторить', attrs: { type: 'button' } });
    retry.addEventListener('click', onRetry);
    box.append(retry);
  }
  container.append(box);
}

function picture(src, alt) {
  const img = el('img', { attrs: { src, alt: alt || '', loading: 'lazy', width: 400, height: 300 } });
  // A picture the museum removed shows a calm placeholder instead of a broken icon.
  img.addEventListener('error', () => img.classList.add('img-missing'), { once: true });
  return img;
}

export function setSaveButton(button, saved) {
  button.textContent = saved ? 'В коллекции' : 'В коллекцию';
  button.classList.toggle('is-saved', saved);
  button.setAttribute('aria-pressed', String(saved));
}

function saveButton(id, saved, onToggleSave) {
  const button = el('button', { className: 'btn btn-save', attrs: { type: 'button', 'data-save-id': id } });
  setSaveButton(button, saved);
  button.addEventListener('click', onToggleSave);
  return button;
}

/** One card in the search results. */
function artworkCard(artwork, { iiifUrl, isSaved, onOpen, onToggleSave }) {
  const open = el('button', { className: 'card-open', attrs: { type: 'button', 'aria-label': `Подробнее: ${artwork.title}` } }, [
    picture(imageUrl(iiifUrl, artwork.image_id, 400), artwork.thumbnail?.alt_text),
  ]);
  open.addEventListener('click', () => onOpen(artwork.id));

  return el('article', { className: 'card' }, [
    open,
    el('div', { className: 'card-body' }, [
      el('h3', { className: 'card-title', text: artwork.title || 'Без названия' }),
      el('p', { className: 'card-meta', text: artwork.artist_title || 'Автор неизвестен' }),
      el('p', { className: 'card-meta muted', text: [artwork.date_display, artwork.artwork_type_title].filter(Boolean).join(' · ') }),
      saveButton(artwork.id, isSaved(artwork.id), () => onToggleSave(artwork, iiifUrl)),
    ]),
  ]);
}

export function renderResults(container, items, options) {
  container.removeAttribute('aria-busy');
  container.replaceChildren(...items.map((artwork) => artworkCard(artwork, options)));
}

/** "Назад  Страница 2 из 80  Вперёд" */
export function renderPagination(container, page, totalPages, onChange) {
  container.replaceChildren();
  if (totalPages <= 1) return;
  const prev = el('button', { className: 'btn', text: 'Назад', attrs: { type: 'button' } });
  const next = el('button', { className: 'btn', text: 'Вперёд', attrs: { type: 'button' } });
  prev.disabled = page <= 1;
  next.disabled = page >= totalPages;
  prev.addEventListener('click', () => onChange(page - 1));
  next.addEventListener('click', () => onChange(page + 1));
  container.append(prev, el('span', { text: `Страница ${page} из ${totalPages}` }), next);
}

/** The details window's content. */
export function renderDetails(container, artwork, iiifUrl, { isSaved, onToggleSave }) {
  const rows = [
    ['Автор', artwork.artist_display],
    ['Дата', artwork.date_display],
    ['Тип', artwork.artwork_type_title],
    ['Место создания', artwork.place_of_origin],
    ['Техника', artwork.medium_display],
    ['Размеры', artwork.dimensions],
    ['Отдел музея', artwork.department_title],
    ['Права', artwork.is_public_domain ? 'Общественное достояние' : 'Защищено авторским правом'],
  ].filter(([, value]) => value);

  const list = el('dl', { className: 'details-list' });
  for (const [term, value] of rows) list.append(el('dt', { text: term }), el('dd', { text: value }));

  // The API sends the description as HTML: we keep only its text.
  const description = htmlToText(artwork.description);
  const link = el('a', {
    text: 'Страница на сайте музея',
    attrs: { href: `https://www.artic.edu/artworks/${artwork.id}`, target: '_blank', rel: 'noopener noreferrer' },
  });

  container.replaceChildren(
    picture(imageUrl(iiifUrl, artwork.image_id, 843), artwork.thumbnail?.alt_text),
    el('div', { className: 'details-text' }, [
      el('h2', { attrs: { id: 'details-title' }, text: artwork.title || 'Без названия' }),
      list,
      description ? el('p', { className: 'details-description', text: description }) : null,
      el('div', { className: 'details-actions' }, [
        saveButton(artwork.id, isSaved(artwork.id), () => onToggleSave(artwork, iiifUrl)),
        link,
      ]),
    ]),
  );
}

/** A card in "My collection", with the user's rating and note. */
function collectionCard(item, { onOpen, onEdit, onRemove }) {
  const open = el('button', { className: 'card-open', attrs: { type: 'button', 'aria-label': `Подробнее: ${item.title}` } }, [
    picture(item.image, item.title),
  ]);
  open.addEventListener('click', () => onOpen(item.id));

  const edit = el('button', { className: 'btn', text: item.rating ? 'Изменить заметку' : 'Оценить', attrs: { type: 'button' } });
  edit.addEventListener('click', () => onEdit(item.id));
  const remove = el('button', { className: 'btn btn-danger', text: 'Удалить', attrs: { type: 'button' } });
  remove.addEventListener('click', () => onRemove(item.id));

  return el('article', { className: 'card' }, [
    open,
    el('div', { className: 'card-body' }, [
      el('h3', { className: 'card-title', text: item.title }),
      el('p', { className: 'card-meta', text: item.artist }),
      el('p', { className: 'card-meta muted', text: item.date }),
      el('p', { className: 'rating', text: item.rating ? `Оценка: ${'★'.repeat(item.rating)}${'☆'.repeat(5 - item.rating)}` : 'Без оценки' }),
      item.note ? el('p', { className: 'user-note', text: item.note }) : null,
      el('div', { className: 'card-actions' }, [edit, remove]),
    ]),
  ]);
}

export function renderCollection(container, items, handlers) {
  container.replaceChildren(...items.map((item) => collectionCard(item, handlers)));
}

/** Shows or clears a message under a form field and marks the field invalid. */
export function setFieldError(input, messageEl, message) {
  messageEl.textContent = message || '';
  if (message) input.setAttribute('aria-invalid', 'true');
  else input.removeAttribute('aria-invalid');
}

let toastTimer = null;
/** A short notice at the bottom of the screen. */
export function showToast(toast, message) {
  toast.textContent = message;
  toast.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.remove('visible'), 3000);
}
