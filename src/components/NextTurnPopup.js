// "다음 차례는 ○○님!" 창 (2026-12-22 승은 요청). 그 사람의 컵 색으로 잠깐 보여 주고 저절로 닫힌다. 화면을 누르면 바로 닫힌다.
import { html } from '../lib.js';
import { t, who } from '../lang/lang.js';
import { inkOn } from '../data/players.js';
import { Medal } from './TurnList.js';

export function NextTurnPopup({ person, onClose }) {
  const look = { background: person.color, color: inkOn(person.color), '--rim': person.base, '--side': person.base };
  return html`
    <div className="overlay is-light" onClick=${onClose}>
      <div className="dialog effect-dialog next-dialog" role="status" style=${look}>
        <${Medal} person=${person} size=${220} />
        <p className="next-lead">${t('다음 차례는')}</p>
        <h2 className="effect-title">${t('{name}님!', { name: who(person) })}</h2>
      </div>
    </div>
  `;
}
