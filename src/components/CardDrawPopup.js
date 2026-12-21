// 카드 뽑기 팝업: 미션칸에 도착하면 뜬다. X로 닫으면 보드 아래에 "미션카드 뽑기" 버튼이 남는다.
import { html } from '../lib.js';
import { CloseButton } from './icons.js';
import { t, who } from '../lang/lang.js';

export function CardDrawPopup({ person, onDraw, onClose }) {
  return html`
    <div className="overlay">
      <div className="dialog draw-dialog" role="dialog" aria-label=${t('미션 카드 뽑기')}>
        <${CloseButton} onClick=${onClose} />
        <span className="chip">${t('미션 카드 뽑기')}</span>
        <span className="card-fan" aria-hidden="true">
          ${[-14, 0, 14].map((r) => html`<i key=${r} style=${{ transform: 'rotate(' + r + 'deg)' }}></i>`)}
        </span>
        <h2 className="draw-title">${t('{name}님', { name: who(person) })}<br />${t('미션카드를 뽑아주세요!')}</h2>
        <button type="button" className="btn btn-card draw-button" onClick=${onDraw}>${t('뽑기')}</button>
      </div>
    </div>
  `;
}
