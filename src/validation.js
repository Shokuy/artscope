// Checks of everything the user types. Each function returns
// { ok: true, value } or { ok: false, error } and never touches the page.

export const LIMITS = {
  queryMin: 2,
  queryMax: 100,
  noteMax: 300,
  yearMin: -5000,
  yearMax: new Date().getFullYear(),
};

/** Search text: empty is allowed (shows everything), otherwise 2..100 characters. */
export function validateQuery(raw) {
  const value = String(raw ?? '').trim();
  if (value.length === 0) return { ok: true, value: '' };
  if (value.length < LIMITS.queryMin) {
    return { ok: false, error: `Введите минимум ${LIMITS.queryMin} символа` };
  }
  if (value.length > LIMITS.queryMax) {
    return { ok: false, error: `Запрос не длиннее ${LIMITS.queryMax} символов` };
  }
  return { ok: true, value };
}

/** One year field: empty -> null, otherwise a whole number inside the limits. */
export function parseYear(raw) {
  const text = String(raw ?? '').trim();
  if (text === '') return { ok: true, value: null };
  if (!/^-?\d+$/.test(text)) return { ok: false, error: 'Год должен быть целым числом' };
  const year = Number(text);
  if (year < LIMITS.yearMin || year > LIMITS.yearMax) {
    return { ok: false, error: `Год от ${LIMITS.yearMin} до ${LIMITS.yearMax}` };
  }
  return { ok: true, value: year };
}

/** The "from" and "to" years together: each valid and from <= to. */
export function validateYears(fromRaw, toRaw) {
  const from = parseYear(fromRaw);
  if (!from.ok) return { ok: false, error: `«Год с»: ${from.error}` };
  const to = parseYear(toRaw);
  if (!to.ok) return { ok: false, error: `«Год по»: ${to.error}` };
  if (from.value !== null && to.value !== null && from.value > to.value) {
    return { ok: false, error: '«Год с» не может быть больше «Год по»' };
  }
  return { ok: true, value: { from: from.value, to: to.value } };
}

/** The note form of a saved artwork: rating 1..5 is required, note is optional. */
export function validateNote(noteRaw, ratingRaw) {
  const errors = {};
  const rawNote = String(noteRaw ?? '');
  const note = rawNote.trim();
  if (rawNote.length > 0 && note.length === 0) {
    errors.note = 'Заметка не может состоять из одних пробелов';
  } else if (note.length > LIMITS.noteMax) {
    errors.note = `Заметка не длиннее ${LIMITS.noteMax} символов (сейчас ${note.length})`;
  }
  const rating = Number(ratingRaw);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    errors.rating = 'Выберите оценку от 1 до 5';
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { note, rating } };
}
