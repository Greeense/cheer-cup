// 카드 앞면: 위쪽에 글(시간을 넣은 카드면 시간도), 얇은 줄, 아래쪽에 그림. 카드 고르기(CardPicker)와 미션 화면(MissionPopup), 카드 설정 창(CardSettings)이 같이 쓴다.
// show가 false면 글을 비워 둔다 (뒤집기 전에 내용이 새어 나가지 않게).
import { html } from '../lib.js';
import { cardWords, t, textSize, timeWords } from '../lang/lang.js';
import { CARD_IMAGE, chipStyle, whoText } from './kinds.js';

const LONG = 28; // 이보다 긴 글(한글 글자 수로 센 너비)은 글씨를 줄여야 글 자리에 다 들어간다 (game.js의 CARD_TEXT_MAX까지)

// 글 자리에 다른 것(글 쓰는 칸)을 넣으려면 children으로 준다.
export function CardFace({ card, people, show = true, children }) {
  const words = cardWords(card.text);
  const target = card.target ? people.find((q) => q.num === card.target) : null;
  return html`
    <span className="card-face">
      <span className="card-words">
        ${show &&
        html`
          <span className="card-chips">
            <span className="chip" style=${chipStyle('mission')}>${t('미션카드')}</span>
            ${!!card.seconds && html`<span className="chip card-time">${timeWords(card.seconds)}</span>`}
          </span>
          ${target && html`<span className="card-who">${whoText(target)}</span>`}
          ${children ??
          html`<span className=${'card-text' + (textSize(words) > LONG ? ' is-long' : '')}>${words}</span>`}
        `}
      </span>
      <img className="card-image" src=${CARD_IMAGE} alt="" draggable=${false} />
    </span>
  `;
}
