import * as store from 'store'
import io from 'socket.io-client'

import { h, Component } from 'preact';
import MessageArea from './message-area';

export default class Chat extends Component {

    autoResponseState = 'pristine'; // pristine, set or canceled
    autoResponseTimer = 0;

    constructor(props) {
        super(props);
        if (store.enabled) {
            this.messagesKey = 'messages' + '.' + props.chatId + '.' + props.host;
            this.state.messages = store.get(this.messagesKey) || store.set(this.messagesKey, []);
        } else {
            this.state.messages = [];
        }
        this.state.name = store.enabled ? (store.get('visitorName') || '') : '';
    }

    componentDidMount() {
        this.socket = io.connect();
        this.socket.on('connect', () => {
            this.socket.emit('register', {chatId: this.props.chatId, userId: this.props.userId });
        });
        this.socket.on(this.props.chatId, this.incomingMessage);
        this.socket.on(this.props.chatId+'-'+this.props.userId, this.incomingMessage);

        if (!this.state.messages.length) {
            this.writeToMessages({
                text: this.state.name ? this.props.conf.introMessage : 'Ciao! Scrivi il tuo nome e premi Invio per iniziare.',
                from: 'admin'
            });
        }
    }

    render({},state) {
        return (
            <div>
                {state.name ? (
                    <div class="me">
                        Sei {state.name} · <button class="me-change" onClick={this.changeName}>cambia</button>
                    </div>
                ) : null}

                <MessageArea messages={state.messages} conf={this.props.conf}/>

                <label class="attach" title="Allega foto o PDF">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                    </svg>
                    <input type="file" aria-label="Allega foto o PDF"
                           accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
                           onChange={this.attachFile}/>
                </label>

                <input class="textarea" type="text" placeholder={this.state.name ? this.props.conf.placeholderText : 'Il tuo nome…'}
                       ref={(input) => { this.input = input }}
                       onKeyPress={this.handleKeyPress}/>

                <a class="banner" href="https://github.com/idoco/intergram" target="_blank">
                    Powered by <b>Intergram</b>&nbsp;
                </a>
            </div>
        );
    }

    handleKeyPress = (e) => {
        if (e.keyCode == 13 && this.input.value) {
            let text = this.input.value;

            if (!this.state.name) {
                const name = text.trim().replace(/\s+/g, ' ').slice(0, 40);
                if (!name) return;
                this.input.value = '';
                if (store.enabled) store.set('visitorName', name);
                const renaming = this.state.renaming;
                this.setState({name, renaming: false});
                this.writeToMessages({
                    text: renaming ? 'Ok, ora sei ' + name + '.' : 'Ciao ' + name + '! Come possiamo aiutarti?',
                    from: 'admin'
                });
                return;
            }

            this.socket.send({text, from: 'visitor', visitorName: this.state.name});
            this.input.value = '';

            if (this.autoResponseState === 'pristine') {

                setTimeout(() => {
                    this.writeToMessages({
                        text: this.props.conf.autoResponse,
                        from: 'admin'});
                }, 500);

                this.autoResponseTimer = setTimeout(() => {
                    this.writeToMessages({
                        text: this.props.conf.autoNoResponse,
                        from: 'admin'});
                    this.autoResponseState = 'canceled';
                }, 60 * 1000);
                this.autoResponseState = 'set';
            }
        }
    };

    incomingMessage = (msg) => {
        this.writeToMessages(msg);
        if (msg.from === 'admin') {
            document.getElementById('messageSound').play();

            if (this.autoResponseState === 'pristine') {
                this.autoResponseState = 'canceled';
            } else if (this.autoResponseState === 'set') {
                this.autoResponseState = 'canceled';
                clearTimeout(this.autoResponseTimer);
            }
        }
    };

    attachFile = (e) => {
        const file = e.target.files && e.target.files[0];
        e.target.value = '';
        if (file) this.uploadFile(file);
    };

    uploadFile = (file) => {
        if (file.size > 10 * 1024 * 1024) {
            this.writeToMessages({text: 'File troppo grande (max 10 MB).', from: 'admin'});
            return;
        }
        const okPdf = file.type === 'application/pdf';
        const okImage = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].indexOf(file.type) !== -1;
        if (!okPdf && !okImage) {
            this.writeToMessages({text: 'Solo foto (JPG, PNG, WEBP, GIF) o PDF.', from: 'admin'});
            return;
        }

        // anteprima locale: il file non torna indietro dal serve
        const preview = /^image\//.test(file.type) ? URL.createObjectURL(file) : null;

        const body = new FormData();
        body.append('chatId', this.props.chatId);
        body.append('userId', this.props.userId);
        body.append('name', this.state.name || '');
        body.append('file', file);

        // niente async/await: il build babel es2015 non include regenerato
        fetch('/upload', {method: 'POST', body})
            .then((res) => res.json().catch(() => null).then((data) => ({res: res, data: data})))
            .then((out) => {
                if (!out.res.ok || !out.data || !out.data.ok) {
                    throw new Error((out.data && out.data.error) || 'invio non riuscito');
                }
                this.writeToMessages({text: 'Allegato inviato: ' + out.data.name, from: 'visitor', image: preview});
            })
            .catch((err) => {
                if (preview) URL.revokeObjectURL(preview);
                this.writeToMessages({text: 'Allegato non inviato: ' + err.message, from: 'admin'});
            });
    };

    changeName = () => {
        this.input.value = '';
        this.setState({name: '', renaming: true});
        this.writeToMessages({text: 'Scrivi il nuovo nome e premi Invio.', from: 'admin'});
        this.input.focus();
    };

    writeToMessages = (msg) => {
        msg.time = new Date();
        this.setState({
            message: this.state.messages.push(msg)
        });

        if (store.enabled) {
            try {
                store.transact(this.messagesKey, function (messages) {
                    // l'anteprima è un blob URL: inutile (e invalido) dopo il reload
                    messages.push({name: msg.name, text: msg.text, from: msg.from, time: msg.time});
                });
            } catch (e) {
                console.log('failed to add new message to local storage', e);
                store.set(this.messagesKey, [])
            }
        }
    }
}
