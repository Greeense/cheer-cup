// 대기실: 진행 순서를 섞어서 보여 준다. "다시 섞기"로 또 섞을 수 있고, "게임 시작"을 누르면 게임으로 간다.
// 순서는 game.js의 startGame이 이미 정해 두었다. 여기서는 섞이는 모습을 보여 준 뒤 그 순서로 멈춘다.
import { html, useState, useEffect } from '../lib.js';
import { Brand } from '../components/Brand.js';
import { Medal } from '../components/TurnList.js';
import { BackButton } from '../components/icons.js';
import { fitSize } from '../components/fit.js';
import { isNumberName, t, who } from '../lang/lang.js';

const MIX_TIMES = 6; // 자리를 바꾸는 횟수
const MIX_MS = 260; // 한 번 바꾸는 시간 (waiting.css의 transition보다 조금 길게)

// 자리 배치: 4명까지는 한 줄, 5명부터는 두 줄 (위에서 아래로 읽고 다음 줄로)
const AREA_W = 1060;
const AREA_H = 1008;
const GAP = 24;
function layout(n) {
  const cols = n > 4 ? 2 : 1;
  const rows = Math.ceil(n / cols);
  const w = (AREA_W - GAP * (cols - 1)) / cols;
  const h = Math.min(220, (AREA_H - GAP * (rows - 1)) / rows);
  const top = (AREA_H - (h * rows + GAP * (rows - 1))) / 2;
  const seat = (i) => ({ x: Math.floor(i / rows) * (w + GAP), y: top + (i % rows) * (h + GAP) });
  return { w, h, seat };
}

// 보여 주기용: 모두 다른 자리로 옮긴다 (가만히 있는 사람이 없어야 섞이는 것처럼 보인다)
function moveAll(seats) {
  const k = 1 + Math.floor(Math.random() * (seats.length - 1));
  return [...seats.slice(k), ...seats.slice(0, k)];
}

export function WaitingRoom({ room, onShuffle, onStart, onExit }) {
  const people = room.players;
  const [seats, setSeats] = useState(() => people.map((p) => p.id)); // 지금 보이는 자리 순서
  const [mixing, setMixing] = useState(true);

  useEffect(() => {
    let step = 0;
    setMixing(true);
    const timer = setInterval(() => {
      step += 1;
      if (step < MIX_TIMES) setSeats(moveAll);
      else if (step === MIX_TIMES) setSeats(room.order);
      else {
        clearInterval(timer);
        setMixing(false);
      }
    }, MIX_MS);
    return () => clearInterval(timer);
  }, [room.order]);

  const { w, h, seat } = layout(people.length);
  const place = (i) => ({ width: w + 'px', height: h + 'px', transform: 'translate(' + seat(i).x + 'px, ' + seat(i).y + 'px)' });
  const first = people.find((p) => p.id === room.order[0]);

  return html`
    <div className="waiting">
      <section className="waiting-side">
        <div className="waiting-top">
          <${BackButton} onClick=${onExit} />
          <${Brand} sub=${room.title + ' · ' + t('{n}명', { n: people.length })} />
        </div>
        <div className="waiting-text" aria-live="polite">
          <h1>${mixing ? html`${t('순서를')}<br />${t('섞고 있어요')}` : html`${t('순서가')}<br />${t('정해졌어요!')}`}</h1>
          <p>${mixing ? t('누가 먼저 굴릴까요?') : t('첫 차례는 {name}님이에요.', { name: who(first) })}</p>
        </div>
        <div className="waiting-buttons">
          <button type="button" className="btn btn-white shuffle-btn" onClick=${onShuffle} disabled=${mixing}>
            <svg width="52" height="52" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M16 3h5v5"></path><path d="M4 20L21 3"></path><path d="M21 16v5h-5"></path><path d="M15 15l6 6"></path><path d="M4 4l5 5"></path>
            </svg>
            ${t('다시 섞기')}
          </button>
          <button type="button" className="btn btn-red start-btn" onClick=${onStart} disabled=${mixing}>${t('게임 시작')}</button>
        </div>
      </section>

      <ol className=${'seats' + (mixing ? ' is-mixing' : '')} aria-label=${t('진행 순서')}>
        ${people.map((_, i) => html`<li key=${'seat' + i} className="seat" style=${place(i)} aria-hidden="true"><b>${i + 1}</b></li>`)}
        ${people.map((p) => {
          const i = seats.indexOf(p.id);
          return html`
            <li key=${p.id} className="seat-person" style=${place(i)} aria-label=${t('{n}번째 {name}', { n: i + 1, name: who(p) })}>
              <${Medal} person=${p} size=${Math.round(h * (people.length > 4 ? 0.5 : 0.6))} />
              <span className="seat-text">
                <b style=${fitSize(who(p), 68, people.length > 4 ? 244 : 640)}>${who(p)}</b>
                ${!isNumberName(p) && html`<small>${t('{n}번 참가자', { n: p.num })}</small>`}
              </span>
            </li>
          `;
        })}
      </ol>
    </div>
  `;
}
