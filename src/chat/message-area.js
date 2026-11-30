import dateFormat from 'dateformat'
import { h, Component } from 'preact';

const dayInMillis = 60 * 60 * 24 * 1000;

const URL_RE = /(https?:\/\/[^\s<]+|www\.[^\s<]+)/gi;

// Anteprima a schermo intero: i blob URL non si aprono in una scheda nuova.
function openPreview(src) {
    const overlay = document.createElement('div');
    overlay.className = 'zoom';
    const img = document.createElement('img');
    img.src = src;
    img.alt = 'Anteprima allegato';
    overlay.appendChild(img);

    const close = () => {
        overlay.remove();
        document.removeEventListener('keydown', onKey);
    };
    const onKey = (e) => { if (e.key === 'Escape') close(); };

    overlay.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    document.body.appendChild(overlay);
}

// Rende cliccabili solo http(s) e www: niente schemi arbitrary (javascript:, data:).
function linkify(text) {
    const parts = String(text || '').split(URL_RE);
    return parts.map((part, i) => {
        if (i % 2 === 0) return part;
        let url = part;
        let tail = '';
        const punct = url.match(/[.,;:!?)]+$/);
        if (punct) {
            tail = punct[0];
            url = url.slice(0, -tail.length);
        }
        if (!url) return part;
        const href = /^www\./i.test(url) ? 'http://' + url : url;
        return <span><a href={href} target="_blank" rel="noopener noreferrer">{url}</a>{tail}</span>;
    });
}

export default class MessageArea extends Component {

    componentDidMount() {
        window.scrollTo(0, document.body.scrollHeight);
    }

    componentDidUpdate() {
        window.scrollTo(0, document.body.scrollHeight);
    }

    render(props,{}) {
        const currentTime = new Date();
        return (
            <ol class="chat">
                {props.messages.map(({name, text, from, time, image}) => {
                    if (from === 'visitor') {
                        name = props.conf.visitorPronoun;
                    }
                    return (
                        <li class={from}>
                            <div class="msg">
                                {image ? (
                                    <img src={image} alt="Anteprima allegato" role="button" tabindex="0"
                                         aria-label="Ingrandisci immagine"
                                         onClick={() => openPreview(image)}
                                         onKeyDown={(e) => {
                                             if (e.key === 'Enter' || e.key === ' ') openPreview(image);
                                         }}/>
                                ) : null}
                                <p>{linkify(name ? name + ': ' + text : text)}</p>
                                { (props.conf.displayMessageTime) ?
                                    <div class="time">
                                        {
                                            currentTime - new Date(time) < dayInMillis ?
                                                dateFormat(time, "HH:MM") :
                                                dateFormat(time, "m/d/yy HH:MM")
                                        }
                                    </div> 
                                    :
                                    ''
                                }
                            </div>
                        </li>
                    );
                })}
            </ol>
        );
    }

}
