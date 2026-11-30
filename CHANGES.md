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

`node_modules/`, `dist/` and `data/message-owners.json` are runtime/build state and are not committed.

## Run your own instance

Nothing in this repository points to a specific server, domain, bot, chat id or secret: every deployment is standalone and can only talk to the instance you configure. There is no default host to fall back on.

1. **Your own host with HTTPS.** The session cookie is `Secure`, so plain HTTP only works for testing and the browser will drop the cookie.
2. **Your own bot** from [@BotFather](https://t.me/botfather). Send it `/start` and note your chat id; that id goes in your site's widget config (`window.intergramId`), not in this repository.
3. **Your own secrets**, fresh per deployment:
   - `AUTH_SECRET`: shared with the site that issues the `bg_session` cookie. With a different secret every request gets 401.
   - `TELEGRAM_HOOK_SECRET`: any long random string.
   - Never commit them. `.env` is gitignored; if a bot token leaks, revoke it with `/revoke`.
4. **Register the webhook on your own host**, not on anyone else's:

   ```bash
   curl "https://api.telegram.org/bot<YOUR_TOKEN>/setWebhook?url=https://<YOUR_HOST>/hook&secret_token=<YOUR_HOOK_SECRET>"
   ```

   Telegram then sends updates to your host only, with that header. `/hook` rejects the request when the secret is missing from the environment (fail closed) or the header does not match.
5. **Serve the chat from your own domain** and point the widget at it (`window.intergramServer = 'https://<YOUR_CHAT_HOST>'`).

Rotation: changing `AUTH_SECRET` logs everyone out (the companion site must use the same value); changing `TELEGRAM_HOOK_SECRET` requires calling `setWebhook` again with the new value.

The gate expects the cookie format produced by the companion site: `bg_session`, HMAC-SHA256 of the expiry, `Domain` covering both hosts. If your site uses a different session scheme, adapt `gate.js` — the rest of the chat does not care.
