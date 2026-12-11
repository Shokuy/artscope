// The test scenarios from the report (section 6). Each test saves a screenshot
// to docs/screenshots so the report shows what the test actually saw.
import { test, expect } from '@playwright/test';
import { mockApi } from './mock.js';

// Offline runs keep their pictures out of docs/: only real-API screenshots go in the report.
const SHOTS = process.env.MOCK_API === '1' ? 'test-results/mock-screenshots' : 'docs/screenshots';
const API = 'https://openaccess-api.clevelandart.org/**';
const isSearch = (request) => request.url().includes('/api/artworks/?');

test.beforeEach(async ({ page }) => {
  if (process.env.MOCK_API === '1') await mockApi(page);
});

async function searchFor(page, text) {
  await page.fill('#query', text);
  await page.press('#query', 'Enter');
}

test('T1. Штатная работа: поиск, карточка, добавление в коллекцию', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#results .card').first()).toBeVisible();
  await page.screenshot({ path: `${SHOTS}/01_start.png` });

  // "landscape" has hundreds of paintings, so page 2 always exists.
  await searchFor(page, 'landscape');
  await expect(page.locator('#results-info')).toContainText('Найдено');
  await expect(page.locator('#results .card')).toHaveCount(12);
  await page.locator('#results img').first().evaluate((img) => img.decode().catch(() => {}));
  await page.screenshot({ path: `${SHOTS}/02_search.png` });

  await page.selectOption('#type', 'Painting');
  await expect(page.locator('#results .card').first()).toBeVisible();
  // Sorting re-orders the loaded page and sends no request.
  const sortRequests = [];
  page.on('request', (request) => { if (isSearch(request)) sortRequests.push(request.url()); });
  await page.selectOption('#sort', 'oldest');
  await expect(page.locator('#results .card').first()).toBeVisible();
  expect(sortRequests).toHaveLength(0);
  await page.screenshot({ path: `${SHOTS}/03_filters.png` });

  await page.locator('#results .card-open').first().click();
  await expect(page.locator('#details-title')).toBeVisible();
  await page.locator('#details-body img').evaluate((img) => img.decode().catch(() => {}));
  await page.screenshot({ path: `${SHOTS}/04_details.png` });

  await page.locator('#details-body .btn-save').click();
  await expect(page.locator('#collection-count')).toHaveText('1');
  await page.click('#details-close');

  await page.locator('#pagination button', { hasText: 'Вперёд' }).click();
  await expect(page.locator('#pagination')).toContainText('Страница 2');
});

test('T2. Некорректный ввод: понятные сообщения, запрос не уходит', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#results .card').first()).toBeVisible();
  const requests = [];
  page.on('request', (request) => { if (isSearch(request)) requests.push(request.url()); });

  await searchFor(page, 'a');
  await expect(page.locator('#query-error')).toHaveText('Введите минимум 2 символа');

  await page.fill('#query', '');
  await page.fill('#year-from', '1900');
  await page.fill('#year-to', '1800');
  await page.press('#year-to', 'Enter');
  await expect(page.locator('#years-error')).toContainText('не может быть больше');
  await page.screenshot({ path: `${SHOTS}/05_invalid_search.png` });

  await page.fill('#year-from', 'abc');
  await page.press('#year-from', 'Enter');
  await expect(page.locator('#years-error')).toContainText('целым числом');
  expect(requests).toHaveLength(0);

  // The note form: no rating, a note of spaces only.
  await page.fill('#year-from', '');
  await page.fill('#year-to', '');
  await page.press('#year-to', 'Enter');
  await expect(page.locator('#years-error')).toHaveText('');
  await page.locator('#results .btn-save').first().click();
  await page.goto('/#/collection');
  await page.locator('#collection-list .btn', { hasText: 'Оценить' }).click();
  await page.fill('#note', '     ');
  await page.click('#note-form button[type="submit"]');
  await expect(page.locator('#rating-error')).toHaveText('Выберите оценку от 1 до 5');
  await expect(page.locator('#note-error')).toContainText('пробелов');
  await page.screenshot({ path: `${SHOTS}/06_invalid_note.png` });
});

test('T3. Данные сохраняются после обновления страницы', async ({ page }) => {
  await page.goto('/');
  await searchFor(page, 'cat');
  await expect(page.locator('#results .card')).toHaveCount(12);
  await page.selectOption('#sort', 'newest');
  await expect(page.locator('#results .card').first()).toBeVisible();
  const firstTitle = await page.locator('#results .card-title').first().textContent();
  await page.locator('#results .btn-save').first().click();
  await page.click('#theme-toggle');

  await page.goto('/#/collection');
  await page.locator('#collection-list .btn', { hasText: 'Оценить' }).click();
  await page.selectOption('#rating', '5');
  await page.fill('#note', 'Любимая работа, посмотреть вживую');
  await page.click('#note-form button[type="submit"]');
  await expect(page.locator('.user-note')).toHaveText('Любимая работа, посмотреть вживую');

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#collection-count')).toHaveText('1');
  await expect(page.locator('#collection-list .card-title')).toHaveText(firstTitle);
  await expect(page.locator('.rating')).toContainText('★★★★★');
  await expect(page.locator('.user-note')).toHaveText('Любимая работа, посмотреть вживую');
  await page.locator('#collection-list img').first().evaluate((img) => img.decode().catch(() => {}));
  await page.screenshot({ path: `${SHOTS}/07_collection_after_reload.png` });

  await page.goto('/#/search');
  await expect(page.locator('#query')).toHaveValue('cat');
  await expect(page.locator('#sort')).toHaveValue('newest');
});

test('T4. Ошибка API: сообщение и кнопка «Повторить»', async ({ page }) => {
  await page.route(API, (route) => route.abort('internetdisconnected'));
  await page.goto('/');
  await expect(page.locator('.status-error')).toContainText('Нет соединения');
  await page.screenshot({ path: `${SHOTS}/08_api_network_error.png` });

  await page.unroute(API);
  await page.route(API, (route) => route.fulfill({ status: 500, body: 'Server error' }));
  await page.click('.status-error button');
  await expect(page.locator('.status-error')).toContainText('ошибкой 500');

  await page.unroute(API);
  if (process.env.MOCK_API === '1') await mockApi(page);
  await page.click('.status-error button');
  await expect(page.locator('#results .card').first()).toBeVisible();
});

test('T5. Безопасный вывод пользовательского ввода', async ({ page }) => {
  const dialogs = [];
  page.on('dialog', async (dialog) => { dialogs.push(dialog.message()); await dialog.dismiss(); });
  const attack = '<img src=x onerror="window.__hacked=1;alert(1)">';

  await page.goto('/');
  await expect(page.locator('#results .card').first()).toBeVisible();
  await page.locator('#results .btn-save').first().click();
  await page.goto('/#/collection');
  await page.locator('#collection-list .btn', { hasText: 'Оценить' }).click();
  await page.selectOption('#rating', '3');
  await page.fill('#note', attack);
  await page.click('#note-form button[type="submit"]');

  await expect(page.locator('.user-note')).toHaveText(attack); // shown as plain text
  await page.fill('#collection-search', '<script>alert(2)</script>');
  await expect(page.locator('#collection-list .status')).toContainText('нет совпадений');
  await page.fill('#collection-search', 'onerror');
  await expect(page.locator('.user-note')).toHaveText(attack);
  await page.screenshot({ path: `${SHOTS}/09_xss_as_text.png` });

  await page.reload();
  await expect(page.locator('.user-note')).toHaveText(attack);
  expect(await page.evaluate(() => window.__hacked)).toBeUndefined();
  expect(await page.locator('#collection-list img[src="x"]').count()).toBe(0);
  expect(dialogs).toHaveLength(0);
});

test('T6. Пустой результат поиска', async ({ page }) => {
  await page.goto('/');
  await searchFor(page, 'qwxzqwxzqq');
  await expect(page.locator('#results .status')).toContainText('Ничего не найдено');
  await page.screenshot({ path: `${SHOTS}/10_empty.png` });
});

test('T7. Debounce: при наборе слова уходит один запрос', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#results .card').first()).toBeVisible();
  const requests = [];
  page.on('request', (request) => { if (isSearch(request)) requests.push(request.url()); });
  await page.locator('#query').pressSequentially('Hokusai', { delay: 80 });
  await expect(page.locator('#results-info')).toContainText('Найдено');
  await page.waitForTimeout(800);
  expect(requests).toHaveLength(1);
});

test('T8. Мобильная вёрстка', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('#results .card').first()).toBeVisible();
  await page.locator('#results img').first().evaluate((img) => img.decode().catch(() => {}));
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
  await page.screenshot({ path: `${SHOTS}/11_mobile.png` });
});
