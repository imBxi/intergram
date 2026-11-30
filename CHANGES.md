# Self-hosted chat fork

Fork of [idoco/intergram](https://github.com/idoco/intergram) (MPL-2.0) adapted for a self-hosted support chat behind a login.

`LICENSE`, the upstream code and the upstream attribution stay untouched apart from the changes listed below. Nothing here points to a particular server, domain, bot or chat: every instance is standalone.

## Changes vs upstream

### 1. Access control

- **`gate.js` (new).** Every HTTP request and the Socket.IO handshake require a signed cookie (`bg_session`) issued by the companion site: `expiry.HMAC-SHA256(expiry)` with the shared `AUTH_SECRET`. Without a valid cookie the response is `401`.
  - Public paths only: `/hook`, `/usage-*`, `/.well-known/`, and the `/socket.io` transport (the socket itself is checked in `io.use`, so an anonymous client never finishes the connection).
  - Fails closed: if `AUTH_SECRET` is missing, `isValid` returns false and everything is `401` except the public paths.
- **Gate placement.** It must stay **above** `express.static`, otherwise the widget, `chat.html` and the assets are served before the check.
- **Crash fix.** Express 4.10 on Node 16 crashes the process when a client aborts during a response (`ERR_STREAM_WRITE_AFTER_END`, emitted as an unhandled `error` event on the response). The middleware skips `/socket.io` (Engine.IO answers that request first), checks `headersSent`/`finished`/`writableEnded`, and attaches `res.on('error')` before writing the `401`.
- **Webhook secret.** `/hook` requires `X-Telegram-Bot-Api-Secret-Token` to match `TELEGRAM_HOOK_SECRET`, and rejects the request when the variable is unset (fail closed). Without this check anyone could inject messages as the operator.

### 2. Telegram integration

- **Send fix.** Upstream called `request.post(url).form(data, cb)`; `.form()` takes no callback, so the callback was silently ignored. Rewritten to `request.post({url, form, timeout}, cb)` so the result is known and the `message_id` can be read.
- **Reply routing.** A map `message_id → session` (`data/message-owners.json`) is written when Telegram accepts a message, so replying to a visitor's message reaches only that session. The map is capped at 500 entries, written atomically (tmp + rename), and loaded at startup so it survives restarts. If the lookup fails, the old text-prefix fallback still applies.
- **No session prefix in the text.** Because routing uses the map, messages arrive as `Name: text` instead of `id: Name: text`.
- **Visitor name.** It is sent with every message (`visitorName`), used as the Telegram caption/prefix and in attachments.

### 3. Visitor identity

- The name is requested once, on the first message, with a dedicated prompt and placeholder (`Il tuo nome…`).
- Stored in `localStorage` as `visitorName`, so it is asked once per browser.
- Changeable from the bar at the top of the chat (`Sei <name> · cambia`); the renamed value applies from the next message.

### 4. Attachments

- **Endpoint.** `POST /upload` (cookie-protected, same gate as everything else) accepts one file, max 10 MB, held in memory via `multer`.
- **Type detection.** The real type is read from the magic bytes (`%PDF-`, `89 50 4E 47`, `FF D8 FF`, `GIF8`, `RIFF…WEBP`). The declared extension **and** MIME must match, otherwise `415`. A PDF renamed `.png` is rejected, not corrected. `application/octet-stream` and an empty MIME are tolerated when the extension is right.
- **Forwarding.** Images go as `sendPhoto`, PDFs as `sendDocument`, with caption `Name: file`. The Telegram `message_id` is recorded in the same map, so replying to an attachment works.
- **Errors.** `413` above the limit, `415` for unknown or mismatched content, `502` if Telegram rejects the file.
- **Preview.** The sender sees a local preview created with `URL.createObjectURL(file)`: the file is never fetched back from the server. The blob is not persisted (`writeToMessages` strips it), so after a reload only the text line remains. Clicking the preview opens an overlay inside the chat (a `blob:` cannot be opened in a new tab), closed by click or `Esc`.

### 5. Message rendering

- **Links.** `message-area.js` turns `http(s)://…` and `www.…` into links (`target="_blank"`, `rel="noopener noreferrer"`), with trailing punctuation excluded and `www.` prefixed with `http://`. Other schemes (`javascript:`, `data:`) stay plain text, so a message cannot inject a navigable URL scheme.
- **Alignment.** Visitor bubbles sit on the right: `.chat li.visitor` is required, because `.chat li` (specificity 0,1,1) overrides a bare `.visitor` (0,1,0) and forced everything to the left.

### 6. Theme

- `src/widget/style.js` and `css/chat.css` restyled: translucent glass surfaces through `--glass-bg` / `--glass-border` with fallbacks, green accent, 16 px radii, round floating button, light and dark variants.
- `src/chat/chat-index.js` sets `document.documentElement.dataset.theme` from the `siteTheme` conf, so the iframe follows the host page.
- Opening a link, the input focus ring and the message bubbles all share the same palette in both themes.

### 7. Widget lifecycle

- **Duplicate widgets.** `widget-index.js` returns early if `#intergramRoot` already exists. Upstream registers a `load` listener that survives reinjection, so each reinjection (for example on a theme switch) created a second widget and a second socket, duplicating messages.

### 8. Build

- `package.json` adds `multer` (multipart parsing for `/upload`).
- `.gitignore` adds `data/` (runtime state of the reply map).
- Node 16 is required: webpack 1 and babel `es2015`. **No `async`/`await` in chat code** — the bundle then fails at runtime with `regeneratorRuntime is not defined`; use promises.

### Files touched

| File | Change |
|---|---|
| `gate.js` | new: cookie/HMAC gate for HTTP and Socket.IO |
| `server.js` | gate wiring, hook secret, reply map, send fix, `/upload` |
| `src/chat/chat.js` | visitor name, rename, upload, local preview |
| `src/chat/message-area.js` | linkify, image preview, overlay |
| `src/chat/chat-index.js` | `data-theme` from conf |
| `src/widget/widget-index.js` | duplicate-widget guard |
| `src/widget/style.js` | theme: wrappers, title, floating button |
| `css/chat.css` | theme, bubbles, input, top bar, attachment button, links, overlay |
| `package.json` | `multer` |
| `.gitignore` | `data/` |

## Build and run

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
