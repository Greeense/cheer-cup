// 골인 화면: 누가 골에 먼저 도착하면 그 사람이 1등이고 게임이 바로 끝난다. "결과 보기"를 누르면 결과 화면으로 간다.
import { html } from '../lib.js';
import { Medal } from './TurnList.js';
import { t, who } from '../lang/lang.js';

export function GoalPopup({ person, onNext }) {
  return html`
    <div className="overlay" role="dialog" aria-label=${t('골인')}>
      <${Medal} person=${person} size=${150} />
      <h2 className="goal-title">${t('{name}님 골인!', { name: who(person) })}</h2>
      <span className="goal-chip">${t('1등 · 게임 끝')}</span>
      <button type="button" className="btn btn-red goal-again" onClick=${onNext}>${t('결과 보기')}</button>
    </div>
  `;
}
