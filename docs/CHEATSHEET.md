# Шпаргалка к защите ArtScope

Защита около 6 минут: 1 минута рассказ, 3 минуты демонстрация, 2 минуты вопросы.

## 1. Рассказ за одну минуту

«ArtScope — веб-приложение для поиска произведений искусства в открытом API
Кливлендского музея искусств. Можно искать по названию, автору или теме,
фильтровать по типу, годам и правам, смотреть карточку работы и собирать свою
коллекцию с оценкой и заметкой. Коллекция, тема и последний поиск сохраняются в
localStorage. Написано на чистом JavaScript с ES-модулями, Vite только как
сервер разработки. Есть модульные тесты и восемь сценариев в браузере».

## 2. Демонстрация за три минуты (порядок)

1. `npm run dev`, открыть http://localhost:5173. Показать, что сразу грузятся работы.
2. Набрать `Monet`: результаты появляются после паузы (debounce). Открыть
   DevTools → Network и показать, что ушёл один запрос `artworks/?q=Monet…`.
3. Выбрать «Живопись» (новый запрос), затем «Сначала старые» (запроса нет,
   страница пересортирована на клиенте), перелистнуть страницу.
4. Открыть карточку, нажать «В коллекцию», счётчик в шапке стал 1.
5. «Моя коллекция» → «Оценить»: нажать «Сохранить» пустым, показать ошибку;
   поставить 5 и заметку, сохранить.
6. Обновить страницу (F5): коллекция, заметка и тема на месте. DevTools →
   Application → Local Storage → ключ `artscope.collection`.
7. Ввести в заметку `<img src=x onerror=alert(1)>`: показывается как текст.
8. DevTools → Network → Offline, сделать поиск: ошибка и кнопка «Повторить».
9. Ввести `a` в поиск или годы 1900–1800: сообщения об ошибке.
10. Сузить окно (или режим телефона в DevTools): вёрстка перестраивается.

## 3. Где что лежит

| Файл | Что делает | Ключевые функции |
| --- | --- | --- |
| `index.html` | разметка: шапка, форма, сетка, два `<dialog>`, CSP | — |
| `src/main.js` | связывает всё: состояние, события, навигация | `runSearch`, `toggleSave`, `drawCollection`, `openDetails`, `submitNoteForm`, `route`, `bindEvents` |
| `src/api.js` | запросы к API, приведение данных | `buildSearchParams`, `normalizeArtwork`, `searchArtworks`, `getArtwork`, `ApiError` |
| `src/storage.js` | localStorage | `loadCollection`, `saveCollection`, `loadSettings`, `saveSettings` |
| `src/collection.js` | операции с коллекцией | `createItem`, `addItem`, `removeItem`, `updateItem`, `filterCollection` |
| `src/validation.js` | проверка ввода | `validateQuery`, `validateYears`, `validateNote` |
| `src/ui.js` | рисует интерфейс | `el`, `renderStatus`, `renderResults`, `renderDetails`, `renderCollection`, `setFieldError` |
| `src/utils.js` | помощники | `debounce`, `htmlToText`, `sortArtworks`, `plural` |
| `src/styles.css` | стили, тёмная тема, адаптивность | `:root` и `[data-theme='dark']`, `@media` |

Поток данных при поиске: событие `input` в форме → `runSearchLater` (debounce) →
`runSearch` → `validateForm` (validation.js) → `searchArtworks` (api.js, fetch,
`normalizeArtwork`) → `drawResults` → `sortArtworks` (utils.js) → `renderResults` (ui.js). Ошибка попадает в `catch` и показывается через `renderStatus`.

## 4. Как объяснить каждое требование

- **Три связанные функции**: поиск → карточка → коллекция с заметками. Работа,
  найденная в поиске, попадает в коллекцию, а из коллекции открывается та же карточка.
- **Поиск, фильтр, сортировка**: поиск и фильтры на сервере через параметры
  запроса (`buildSearchParams`: `q`, `type`, `created_after`, `created_before`,
  `cc0`, `has_image`, `limit`, `skip`); сортировка страницы на клиенте
  (`sortArtworks`), потому что `orderby` у API сейчас отдаёт пустой список; в
  коллекции на клиенте (`filterCollection`: `filter` + `sort`).
- **DOM и события**: `addEventListener` на `submit`, `input`, `click`,
  `hashchange`, `storage`; элементы создаются `document.createElement` в `el()`.
- **Формы и валидация**: у форм `novalidate`, проверяем сами в `validation.js`,
  ошибка выводится под полем (`setFieldError`) и поле получает `aria-invalid`.
- **Функции, массивы, объекты**: состояние `state` в main.js, коллекция — массив
  объектов, методы `map`, `filter`, `some`, `sort`, деструктуризация, spread.
- **API и JSON**: `fetch` → `response.ok` → `response.json()` →
  `normalizeArtwork` приводит запись музея к своему объекту (если музей
  переименует поле, правится одна функция). Состояния:
  загрузка (скелетоны), пусто («Ничего не найдено»), ошибка (сообщение и «Повторить»).
  `ApiError` превращает 429, 404, 500 и обрыв сети в понятный текст.
- **localStorage**: `JSON.stringify` при записи, `JSON.parse` в `try/catch` при
  чтении; после перезагрузки `loadCollection()` и `loadSettings()` в начале main.js.
  Событие `storage` синхронизирует вкладки.
- **Модули**: каждый файл экспортирует функции (`export`), main.js их
  импортирует (`import`). api.js не знает про DOM, ui.js не знает про fetch.
- **Безопасность**: нет `innerHTML`, только `textContent`/`setAttribute`;
  HTML-описание из API → `DOMParser` → текст; CSP в index.html; нет ключей.
- **Меньше запросов и перерисовок**: debounce 500 мс; кеш ответов `Map` в api.js;
  `lastRequestKey` не отправляет тот же запрос повторно; `AbortController`
  отменяет устаревший запрос; при добавлении в коллекцию меняются только кнопки,
  а не вся сетка (`refreshCollectionViews`).

## 5. Вероятные вопросы

- *Почему не innerHTML?* Строка с `<img onerror>` выполнила бы код (XSS).
  `textContent` всегда вставляет текст.
- *Зачем debounce?* Без него при наборе «Monet» ушло бы 5 запросов и 5 перерисовок,
  а ответы могли бы прийти не по порядку.
- *Почему сортировка на клиенте?* Параметр `orderby` у API сейчас возвращает пустой
  список при любом значении; к тому же смена сортировки не стоит ни одного запроса.
- *Что делает AbortController?* Если пользователь быстро поменял фильтр, старый
  запрос отменяется и его ответ не перерисует экран поверх нового.
- *Что будет, если localStorage недоступен?* `setItem` бросит исключение, оно
  поймано в `writeJson`, пользователь увидит уведомление, приложение работает дальше.
- *Где ключ API?* Его нет: API музея открытый.
- *Почему нет фреймворка?* Задача решается чистым JS, а модули показывают ту же
  идею разделения, что и компоненты.

## 6. Если попросят внести правку (готовые варианты)

- **Изменить задержку поиска**: `src/main.js`, константа `SEARCH_DELAY = 500`.
- **Сделать 24 работы на странице**: `src/api.js`, `PAGE_SIZE = 12`.
- **Добавить тип работы в фильтр**: `index.html`, в `<select id="type">` строка
  `<option value="Furniture and woodwork">Мебель</option>` — значение должно
  совпадать с полем `type` в API (например `Jewelry`, `Glass`, `Arms and Armor`).
- **Поменять лимит заметки**: `src/validation.js`, `LIMITS.noteMax` (счётчик под
  полем возьмёт новое число сам).
- **Изменить цвет акцента**: `src/styles.css`, `--accent` в `:root`.
- **Новая сортировка коллекции**: в `filterCollection` (collection.js) добавить
  ключ в `sorters`, например `artist: (a, b) => a.artist.localeCompare(b.artist)`,
  и `<option value="artist">` в `#collection-sort`.
- **Показать ещё поле в карточке**: например место в музее. В `normalizeArtwork`
  (api.js) добавить `location: raw.current_location || ''` и имя поля
  `current_location` в `DETAIL_FIELDS`, а в массив `rows` в
  `renderDetails` (ui.js) строку `['Зал', artwork.location]`.

После правки страница обновится сама (Vite), `npm test` проверит, что ничего не сломалось.
