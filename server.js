const request = require('request');
const compression = require('compression');
const cors = require('cors');
const express = require('express');
const bodyParser = require('body-parser');
const multer = require('multer');
const app = express();
const http = require('http').Server(app);
const io = require('socket.io')(http);
const fs = require('fs');
const path = require('path');

require('./gate').install(app, io);
app.use(bodyParser.json());
app.use(express.static('dist', {index: 'demo.html', maxage: '4h'}));

// handle admin Telegram messages
app.post('/hook', function(req, res){
    // Fail closed: senza secret configurato il webhook resta chiuso.
    const hookSecret = process.env.TELEGRAM_HOOK_SECRET;
    if (!hookSecret || req.get('x-telegram-bot-api-secret-token') !== hookSecret) return res.sendStatus(403);
    try {
        const message = req.body.message || req.body.channel_post;
        const chatId = message.chat.id;
        const name = message.chat.first_name || message.chat.title || "admin";
        const text = message.text || "";
        const reply = message.reply_to_message;

        if (text.startsWith("/start")) {
            console.log("/start chatId " + chatId);
            sendTelegramMessage(chatId,
                "*Welcome to Intergram* \n" +
                "Your unique chat id is `" + chatId + "`\n" +
                "Use it to link between the embedded chat and this telegram chat",
                "Markdown");
        } else if (reply) {
            let replyText = reply.text || "";
            let userId = messageOwners.get(reply.message_id) || replyText.split(':')[0];
            io.to(userId).emit(chatId + "-" + userId, {name, text, from: 'admin'});
        } else if (text){
            io.emit(chatId, {name, text, from: 'admin'});
        }

    } catch (e) {
        console.error("hook error", e, req.body);
    }
    res.statusCode = 200;
    res.end();
});

// handle chat visitors websocket messages
io.on('connection', function(socket){

    socket.on('register', function(registerMsg){
        let userId = registerMsg.userId;
        let chatId = registerMsg.chatId;
        let messageReceived = false;
        socket.join(userId);
        console.log("useId " + userId + " connected to chatId " + chatId);

        socket.on('message', function(msg) {
            messageReceived = true;
            io.to(userId).emit(chatId + "-" + userId, msg);
            const visitorName = msg.visitorName ? msg.visitorName + ": " : "";
            sendTelegramMessage(chatId, visitorName + msg.text, undefined, userId);
        });

        socket.on('disconnect', function(){
            if (messageReceived) {
                sendTelegramMessage(chatId, userId + " has left");
            }
        });
    });

});

// message_id Telegram -> userId: instrada le risposte senza mettere l'id nel testo.
// Su file, così sopravvive ai riavvii (massimo 500 voci).
const OWNERS_FILE = path.join(__dirname, 'data', 'message-owners.json');

function loadOwners() {
    try {
        const raw = JSON.parse(fs.readFileSync(OWNERS_FILE, 'utf8'));
        return new Map(Object.keys(raw).map(k => [Number(k), raw[k]]));
    } catch (e) {
        return new Map();
    }
}

function saveOwners() {
    try {
        fs.mkdirSync(path.dirname(OWNERS_FILE), {recursive: true});
        const tmp = OWNERS_FILE + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(Object.fromEntries(messageOwners)));
        fs.renameSync(tmp, OWNERS_FILE);
    } catch (e) {
        console.error('[tg] salvataggio mappa fallito:', e.message);
    }
}

const messageOwners = loadOwners();

function sendTelegramMessage(chatId, text, parseMode, userId) {
    request.post({
        url: 'https://api.telegram.org/bot' + process.env.TELEGRAM_TOKEN + '/sendMessage',
        form: {
            "chat_id": chatId,
            "text": text,
            "parse_mode": parseMode
        },
        timeout: 10000
    }, function(err, res, body) {
            if (!userId || err) return;
            try {
                const sent = JSON.parse(body);
                if (sent.ok) {
                    messageOwners.set(sent.result.message_id, userId);
                    if (messageOwners.size > 500) {
                        messageOwners.delete(messageOwners.keys().next().value);
                    }
                    saveOwners();
                }
            } catch (e) { }
        });
}

// Allegati dei visitatori: foto o PDF, inoltrati a Telegram.
const MAX_UPLOAD = 10 * 1024 * 1024;
const uploadMemory = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD } });
// Il tipo reale si legge dai primi byte: MIME ed estensione arrivano dal client e non sono affidabili.
const FILE_SIGNATURES = [
    {mime: 'image/jpeg', ext: '.jpg', match: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff},
    {mime: 'image/png', ext: '.png', match: (b) => b.slice(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))},
    {mime: 'image/gif', ext: '.gif', match: (b) => b.slice(0, 4).toString('latin1') === 'GIF8'},
    {mime: 'image/webp', ext: '.webp', match: (b) => b.slice(0, 4).toString('latin1') === 'RIFF' && b.slice(8, 12).toString('latin1') === 'WEBP'},
    {mime: 'application/pdf', ext: '.pdf', match: (b) => b.slice(0, 5).toString('latin1') === '%PDF-'}
];

function detectType(buffer) {
    if (!buffer || buffer.length < 12) return null;
    for (let i = 0; i < FILE_SIGNATURES.length; i++) {
        if (FILE_SIGNATURES[i].match(buffer)) return FILE_SIGNATURES[i];
    }
    return null;
}

app.post('/upload', uploadMemory.single('file'), function(req, res) {
    const file = req.file;
    const chatId = String(req.body.chatId || '');
    const userId = String(req.body.userId || '');
    const name = String(req.body.name || '').replace(/\s+/g, ' ').trim().slice(0, 40);

    if (!file) return res.status(400).json({error: 'Nessun file'});
    if (!/^\d+$/.test(chatId) || !/^[a-z0-9]+$/i.test(userId)) {
        return res.status(400).json({error: 'Sessione non valida'});
    }

    const type = detectType(file.buffer);
    if (!type) {
        return res.status(415).json({error: 'Contenuto non riconosciuto: servono foto (JPG, PNG, WEBP, GIF) o PDF'});
    }

    // Il nome deve corrispondere al contenuto: niente correzioni silenziose.
    const original = path.basename(String(file.originalname || 'allegato'));
    const declaredExt = path.extname(original).toLowerCase();
    const extOk = declaredExt === type.ext || (type.ext === '.jpg' && declaredExt === '.jpeg');
    const mime = String(file.mimetype || '').toLowerCase();
    const mimeOk = !mime || mime === 'application/octet-stream' ||
        mime === type.mime || (type.mime === 'image/jpeg' && mime === 'image/jpg');
    if (!extOk || !mimeOk) {
        return res.status(415).json({error: 'Il contenuto non corrisponde al nome del file'});
    }

    const isPdf = type.mime === 'application/pdf';
    const safeName = original.slice(0, 80);
    const field = isPdf ? 'document' : 'photo';
    const formData = {
        chat_id: chatId,
        caption: (name ? name + ': ' : '') + safeName
    };
    formData[field] = { value: file.buffer, options: { filename: safeName, contentType: type.mime } };

    request.post({
        url: 'https://api.telegram.org/bot' + process.env.TELEGRAM_TOKEN + '/' + (isPdf ? 'sendDocument' : 'sendPhoto'),
        formData: formData,
        timeout: 60000
    }, function(err, tgRes, body) {
        if (err) {
            console.error('[tg] allegato fallito:', err.message);
            return res.status(502).json({error: 'Telegram non raggiungibile'});
        }
        try {
            const sent = JSON.parse(body);
            if (!sent.ok) {
                console.error('[tg] allegato rifiutato:', String(body).slice(0, 200));
                return res.status(502).json({error: 'Telegram ha rifiutato il file'});
            }
            messageOwners.set(sent.result.message_id, userId);
            if (messageOwners.size > 500) messageOwners.delete(messageOwners.keys().next().value);
            saveOwners();
            res.json({ok: true, name: safeName});
        } catch (e) {
            res.status(502).json({error: 'Risposta Telegram non valida'});
        }
    });
});

app.use(function(err, req, res, next) {
    if (err && err.code === 'LIMIT_FILE_SIZE') {
        return res.status(413).json({error: 'File troppo grande (max 10 MB)'});
    }
    next(err);
});

app.post('/usage-start', cors(), function(req, res) {
    console.log('usage from', req.query.host);
    res.statusCode = 200;
    res.end();
});

// left here until the cache expires
app.post('/usage-end', cors(), function(req, res) {
    res.statusCode = 200;
    res.end();
});

http.listen(process.env.PORT || 3000, function(){
    console.log('listening on port:' + (process.env.PORT || 3000));
});

app.get("/.well-known/acme-challenge/:content", (req, res) => {
    res.send(process.env.CERTBOT_RESPONSE);
});
