# Anixart Web TODO

## Сделано
- [x] Scaffold Next.js + BFF api-s
- [x] QR-вход, cookie-сессия
- [x] Главная / каталог / релиз / история / закладки / профиль
- [x] Kodik HLS + skip OP/ED + HLS proxy
- [x] PWA: manifest, service worker, install prompt
- [x] Адаптивный UI: шапка, табы на мобиле, сетки 2–6 колонок, карточки, логин-карточка
- [x] Закрыть SSRF в `/api/hls` и `/api/anixart` перед public-репо

## Дальше
- [x] Деплой релиз/плеер (`f2e38de`, `vercel --prod`)
- [ ] Libria native + web-embed (iOS EpisodeRouter) — Kodik/HLS/шлюз уже есть
- [ ] Проверить регистрацию на проде после деплоя (локально форма `/login` → Регистрация)
- [ ] Google / Telegram OAuth
- [ ] Пагинация списков
- [ ] Комментарии
- [ ] Страница подборки (сейчас карточки без перехода)
- [ ] Шлюз anixart.one как fallback
- [x] vercel link + прод `https://anixartweb-mu.vercel.app`
- [ ] Отключить Deployment Protection или дать публичный доступ; авто-деплой с GitHub (нужен write access в Vercel↔GitHub)
- [ ] Офлайн-кеш постеров надёжнее
