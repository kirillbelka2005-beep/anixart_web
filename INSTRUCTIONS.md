# Anixart Web — шпаргалка

## Стек
- Next.js App Router, BFF на Vercel Functions.
- Браузер не ходит на `api-s` напрямую. Все запросы: `/api/anixart/...`.
- UA: `AnixartApp/10.5-26101718 (Android 9; SDK 28; x86_64; ROG ASUS AI2201_B; ru)`.
- Токен только `?token=` из httpOnly cookie `anixart_token`. Без Bearer.
- Auth form: `application/x-www-form-urlencoded` без charset; `!` не кодировать.

## Auth
- Рабочий вход: `POST /api/auth/qr` + poll `/api/auth/qr/status`.
- QR URL: `https://anixart-app.com/sign-in/qr?key=`.
- Пароль часто `code: 1` — не основной путь.
- Регистрация: UI `/login` → вкладка «Регистрация»; BFF `POST /api/auth/sign-up` → `POST /api/auth/verify`.
- Повторный код: снова `auth/signUp` (ответ `code: 7` + hash — успех). `auth/resend` даёт `code: 6` «рано» — в BFF не используем.
- verify: истёкший/битый код часто `6`/`8`/`9` — UI авто-дергает signUp.
- `auth/signUp` коды (anixapi RegisterResult): `2` ник, `3` почта, `4` пароль, `5` ник занят, `6` почта занята, `7` код уже отправлен (+ hash), `8`/`10` лимиты, `9` disposable.
- `auth/verify` коды — RegisterVerifyResult (`7` неверный код, `9` устаревший hash).
- JSON `code: 401` → logout.

## Данные
- Главная (как iOS FeedRootView): вкладки «Последнее» (discussing+watching/0, далее watching/N), «Онгоинги» (`POST filter/{page}` body ongoing: страна Япония, category 1, status 2), «Рекомендации» (`discover/recommendations/{page}` + query previous_page).
- Поиск: `POST search/releases/{page}`; debounce 450ms; пустой каталог — `filter/{page}`.
- Релиз (как iOS ReleaseDetailView): `release/{id}?extended_mode=true` + `parseReleaseDetail(release, root)` для `related`; рельсы `fetchRelatedReleases`, `fetchSimilarReleases` (filter по жанрам), `discover/recommendations/0`; hero + `WatchPickerModal`; продолжить из `history/0`.
- Не звать `GET feed/last` (404 в 10.5/11).
- Избранное: только GET add/delete.
- История `time` — секунды < 12ч.

## Безопасность
- Секретов в репо нет. Токен только httpOnly cookie, не в git.
- `/api/anixart`, `/api/hls`, `/api/kodik` требуют сессию. Путь anixart только относительный на `apiBase`.
- HLS/Kodik: только https-хосты kodik/aniqit/kodik-storage, без follow на чужие origin.

## Плеер
- `/api/kodik/resolve` (как iOS EpisodeRouter + KodikStreamResolver): `episode/target` → direct HLS → **AniLiberty/Libria** — `libria-download-links` + iframe fallback (не Kodik) → Kodik HTML без `d/s/ip` → `/ftor` → шлюз kodik-download-links.
- `parseStreamOptions`: относительный `ProxySrc` (`/api/anime/kodik-proxy`) разворачивать в `https://anixart.one…` в `playableMediaUrl` (как iOS).
- Потоки CDN через `/api/hls`; `anixart.one/kodik-proxy` через `/api/gateway/hls` (Bearer + X-Profile-Token из cookie-сессии).
- OP/ED из `parseSkipButton` в HTML, не из JSON ftor.
- Поток через `/api/hls?url=` (rewrite m3u8, allowlist хостов).
- **Anime4K** (`anime4k.js`, WebGL): `Anime4K` = Restore CNN M (1×), `Anime4K+` = Restore M + Upscale M ×2, `4K×4` = `ANIME4K_LOWEREND_MODE_A` (как anixart.one). Canvas поверх `<video>`, `crossOrigin=anonymous`, поток только через BFF `/api/hls` или `/api/gateway/hls`. Режим в `localStorage` `player.anime4k_mode`.
- Автоскип только при известных интервалах.
- Скип ED: хвост >12с иначе следующая серия.

## PWA
- `public/manifest.webmanifest`, `public/sw.js`, иконки 192/512.
- `display: standalone`, регистрация в `PwaRegister`.

## Переводы
- `src/lib/intl/locales/ru.ts` + `useTranslations`.
- Стили: `*.module.scss`, модификаторы `&_`.
- Переменные: snake_case. Функции/методы: camelCase.

## UI / адаптив
- Токены и брейкпоинты в `src/app/globals.scss`: 768 планшет, 1024 десктоп.
- `--header-h`, `--tabbar-h`, `--content-max`, `--page-pad` — отступы страниц от этих переменных.
- Оболочка: `AppHeader` (sticky) + `TabBar` (только <768px). Скрыты на `/login` и `/watch`.
- Контент страниц оборачивать в `PageShell` (`ui.page`), секции — `Section`.
- Общие классы: `src/components/ui.module.scss`
  - сетки: `grid` (постеры), `row` (карусель), `collections` (16:9)
  - контролы: `button`, `button_ghost`, `button_wide`, `chip`, `chip_active`, `chips`, `search*`
  - состояния: `empty`, `muted`, `skeleton*`
- Карточки: `ReleaseCard`, `CollectionCard`, `ContinueBanner`. Не писать инлайн-стили на страницах.
- Списки статусов: `src/lib/anixart/listStatuses.ts`.
- Стили страницы — одноимённый `*.module.scss` рядом с page (login, catalog, bookmarks, profile, release).
- Плеер: fullscreen `Player.module.scss`, safe-area, без шапки/табов.
