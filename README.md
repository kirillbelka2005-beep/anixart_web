# Anixart Web

Неофициальный PWA-клиент Anixart на Next.js для деплоя на Vercel.

## Запуск

```bash
cp .env.example .env.local
npm install
npm run dev
```

Открой http://localhost:3000. Войди по QR из официального приложения.

## Деплой

```bash
npx vercel
```

Env: `ANIXART_API_BASE=https://api-s.anixsekai.com/`

После деплоя PWA ставится из браузера (Add to Home Screen / «Установить приложение»).
