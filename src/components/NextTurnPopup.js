// "다음 차례는 ○○님!" 창 (2026-12-22 승은 요청). 그 사람의 컵 색 띠가 화면을 비스듬히 가로지르고, 저절로 닫힌다. 화면을 누르면 바로 닫힌다.
// 누르는 버튼으로 보이지 않게 상자(둥근 네모, 아래 두께)로 만들지 않는다.
import { html } from '../lib.js';
import { t, who } from '../lang/lang.js';
import { inkOn } from '../data/players.js';
import { Flow } from './Flow.js';
import { Medal } from './TurnList.js';

export function NextTurnPopup({ person, onClose }) {
  const look = { background: person.color, color: inkOn(person.color) };
  return html`
    <div className="overlay is-light" onClick=${onClose}>
      <div className="next-band" role="status" style=${look}>
        <${Flow} />
        <div className="next-row">
          <${Medal} person=${person} size=${260} />
          <span className="next-text">
            <small>${t('다음 차례는')}</small>
            <b>${t('{name}님!', { name: who(person) })}</b>
          </span>
        </div>
      </div>
    </div>
  `;
}
