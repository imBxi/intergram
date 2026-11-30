# Self-hosted chat fork

Fork of [idoco/intergram](https://github.com/idoco/intergram) (MPL-2.0) used for a self-hosted support chat.

`LICENSE`, the upstream code and the upstream attribution stay untouched apart from the changes listed below.

## Changes vs upstream

**Access control**
- `gate.js` (new): every request and the Socket.IO handshake require the `bg_session` cookie issued by the main site (HMAC-SHA256, shared `AUTH_SECRET`). Public paths: `/hook`, `/usage-*`, `/.well-known/`, `/socket.io` (the socket itself is checked by `io.use`).
- `/hook` requires the `X-Telegram-Bot-Api-Secret-Token` header (`TELEGRAM_HOOK_SECRET`).
- The Express gate must stay **above** `express.static`. It ignores `/socket.io` (Engine.IO answers first) and attaches a `res.on('error')` listener: on Express 4.10 + Node 16 an aborted request otherwise crashes the process.

**Chat UX**
- Visitor name asked once, stored in `localStorage` (`visitorName`), changeable from the link in the top bar.
- Replies are routed through a `message_id → session` map (`data/message-owners.json`, last 500 entries, survives restarts), so Telegram messages carry no session prefix.
- Photos (JPG/PNG/WEBP/GIF) and PDFs up to 10 MB through `POST /upload` (cookie-protected), forwarded with `sendPhoto` / `sendDocument`.
- The file type is read from the magic bytes; the declared extension and MIME must match, otherwise 415. A PDF renamed `.png` is rejected, not corrected.
- Image preview is local (`URL.createObjectURL`), never fetched back from the server; clicking it opens an overlay inside the chat.
- `http(s)` and `www` links are clickable; `javascript:`, `data:` and other schemes stay plain text.
- Visitor bubbles are right-aligned (`.chat li.visitor`: a plain `.visitor` selector loses to `.chat li`).

**Theme**
- Glass/green styling through `--glass-bg` and `--glass-border` with fallbacks, light and dark variants. `chat-index.js` sets `data-theme` from the `siteTheme` conf.
- `widget-index.js` guards against duplicate widgets: the `load` listener survives reinjection, so without the guard a second widget (and socket) was created on every theme change.

## Build and run

Node 16 is required: webpack 1 and babel `es2015`. **No `async`/`await` in chat code**, or the bundle fails at runtime with `regeneratorRuntime is not defined`.

```bash
npm install --legacy-peer-deps
npm run build
PORT=3000 TELEGRAM_TOKEN=... TELEGRAM_HOOK_SECRET=... AUTH_SECRET=... node server.js
```

Webhook: `https://<chat-host>/hook` with `secret_token` set to `TELEGRAM_HOOK_SECRET`.

`node_modules/`, `dist/` and `data/message-owners.json` are runtime/build state and are not committed.
