// Gate della chat: verifica il cookie emesso dal server del sito (stesso AUTH_SECRET).
// Uso: in server.js, dopo `const io = require('socket.io')(http);` e
//      PRIMA di `app.use(express.static(...))`:
//      require('./gate').install(app, io);
// Env: AUTH_SECRET.
const crypto = require('crypto');

const COOKIE = 'bg_session';

function parseCookies(header = '') {
    return header.split(';').reduce((acc, part) => {
        const i = part.indexOf('=');
        if (i > 0) {
            try {
                acc[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
            } catch (e) { /* cookie malformato: ignora */ }
        }
        return acc;
    }, {});
}

module.exports.install = (app, io) => {
    const secret = process.env.AUTH_SECRET || '';
    if (!secret) console.warn('[gate] AUTH_SECRET mancante: chat inaccessibile');

    const isValid = (req) => {
        if (!secret) return false;
        const token = parseCookies(req.headers.cookie)[COOKIE];
        if (!token) return false;
        const [exp, mac] = token.split('.');
        const expires = Number(exp);
        if (!exp || !mac || !isFinite(expires) || expires < Date.now()) return false;
        const expected = crypto.createHmac('sha256', secret).update(exp).digest('hex');
        const a = Buffer.from(mac);
        const b = Buffer.from(expected);
        return a.length === b.length && crypto.timingSafeEqual(a, b);
    };

    // Tutto richiede il cookie. Pubblici: webhook Telegram (secret), usage, ACME.
    // /socket.io lo gestisce Engine.IO prima di Express: rispondere qui è un write-after-end.
    app.use((req, res, next) => {
        const p = req.path;
        if (p === '/hook' || p.startsWith('/usage-') || p.startsWith('/.well-known/') ||
            p === '/socket.io' || p.startsWith('/socket.io/')) return next();
        if (isValid(req)) return next();
        if (res.headersSent || res.finished || res.writableEnded) return;
        // Express 4.10 + Node 16: se il client chiude durante la scrittura, l'errore
        // arriva come evento 'error' sulla response e senza listener uccide il processo.
        res.on('error', () => {});
        res.status(401).type('text/plain').send('Accesso richiesto');
    });

    // Il polling di Engine.IO bypassa Express: autentica anche il socket.
    io.use((socket, next) => {
        const headers = (socket.request && socket.request.headers) || socket.handshake.headers || {};
        if (isValid({ headers })) return next();
        next(new Error('unauthorized'));
    });
};
