// 게임 방법 팝업 (홈 화면). 칸 개수와 앞으로 칸 수는 보드(board.json)에서 세어서 보여 준다.
import { html } from '../lib.js';
import { CELL_LOOK } from '../scene/looks.js';
import { CloseButton } from './icons.js';
import { t } from '../lang/lang.js';

const STEPS = ['주사위 굴리기', '말 이동', '칸 효과', '다음 사람'];

export function RulesPopup({ cells, onClose }) {
  const count = (type) => cells.filter((c) => c.type === type).length;
  const range = (type) => {
    const steps = cells.filter((c) => c.type === type).map((c) => c.value);
    return Math.min(...steps) + '~' + Math.max(...steps);
  };
  const kinds = [
    ['mission', t('미션 {count}', { count: count('mission') }), t('미션카드 뽑고 도전')],
    ['forward', t('앞으로 {count}', { count: count('forward') }), t('{range}칸 앞으로', { range: range('forward') })],
    ['back', t('뒤로 {count}', { count: count('back') }), t('{range}칸 뒤로', { range: range('back') })],
    ['rest', t('쉬기 {count}', { count: count('rest') }), t('다음 차례 건너뛰기')],
    ['blank', t('빈칸 {count}', { count: count('blank') }), t('아무 일 없이 통과')],
    ['goal', t('출발 · 골'), t('0번 출발 → {n}번 골', { n: cells.length - 1 })],
  ];
  return html`
    <div className="overlay">
      <div className="dialog rules-dialog" role="dialog" aria-label=${t('게임 방법')}>
        <${CloseButton} onClick=${onClose} />
        <h2>${t('게임 방법')}</h2>
        <div className="rules-cols">
          <section className="rules-turn">
            <h3>${t('한 차례')}</h3>
            <ol>${STEPS.map((text, i) => html`<li key=${text}><i>${i + 1}</i>${t(text)}</li>`)}</ol>
            <p>${t('옮겨 간 칸의 일도 이어서 해요.')}</p>
          </section>
          <section className="rules-kinds">
            <h3>${t('칸 종류')}</h3>
            <ul>
              ${kinds.map(([type, name, text]) => {
                const look = CELL_LOOK[type];
                return html`<li key=${type}><i style=${{ background: look.bg, borderColor: look.bd, color: look.fg }}>${name}</i>${text}</li>`;
              })}
            </ul>
          </section>
          <section className="rules-end">
            <h3>${t('끝과 순위')}</h3>
            <p><b>${t('골에 먼저 도착하면 1등이고, 게임이 바로 끝나요.')}</b></p>
            <p>${t('나머지는 골까지 남은 칸이 적은 순서예요.')}</p>
            <p>${t('같은 칸이면 같은 등수예요. (2등, 2등, 다음은 4등)')}</p>
          </section>
        </div>
        <button type="button" className="btn btn-red rules-ok" onClick=${onClose}>${t('알겠어요')}</button>
      </div>
    </div>
  `;
}
