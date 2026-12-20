// 게임 방법 팝업 (홈 화면). 칸 개수와 앞으로 칸 수는 보드(board.json)에서 세어서 보여 준다.
import { html } from '../lib.js';
import { CELL_LOOK } from '../scene/looks.js';
import { CloseButton } from './icons.js';

const STEPS = ['주사위 굴리기', '말 이동', '칸 효과', '다음 사람'];

export function RulesPopup({ cells, onClose }) {
  const count = (type) => cells.filter((c) => c.type === type).length;
  const range = (type) => {
    const steps = cells.filter((c) => c.type === type).map((c) => c.value);
    return Math.min(...steps) + '~' + Math.max(...steps) + '칸 ';
  };
  const kinds = [
    ['mission', '미션 ' + count('mission'), '미션카드 뽑고 1분 도전'],
    ['forward', '앞으로 ' + count('forward'), range('forward') + '앞으로'],
    ['back', '뒤로 ' + count('back'), range('back') + '뒤로'],
    ['rest', '쉬기 ' + count('rest'), '다음 차례 건너뛰기'],
    ['blank', '빈칸 ' + count('blank'), '아무 일 없이 통과'],
    ['goal', '출발 · 골', '0번 출발 → ' + (cells.length - 1) + '번 골'],
  ];
  return html`
    <div className="overlay">
      <div className="dialog rules-dialog" role="dialog" aria-label="게임 방법">
        <${CloseButton} onClick=${onClose} />
        <h2>게임 방법</h2>
        <div className="rules-cols">
          <section className="rules-turn">
            <h3>한 차례</h3>
            <ol>${STEPS.map((text, i) => html`<li key=${text}><i>${i + 1}</i>${text}</li>`)}</ol>
            <p>옮겨 간 칸의 일도 이어서 해요.</p>
          </section>
          <section className="rules-kinds">
            <h3>칸 종류</h3>
            <ul>
              ${kinds.map(([type, name, text]) => {
                const look = CELL_LOOK[type];
                return html`<li key=${type}><i style=${{ background: look.bg, borderColor: look.bd, color: look.fg }}>${name}</i>${text}</li>`;
              })}
            </ul>
          </section>
          <section className="rules-end">
            <h3>끝과 순위</h3>
            <p><b>골에 먼저 도착하면 1등이고, 게임이 바로 끝나요.</b></p>
            <p>나머지는 골까지 남은 칸이 적은 순서예요.</p>
            <p>같은 칸이면 같은 등수예요. (2등, 2등, 다음은 4등)</p>
          </section>
        </div>
        <button type="button" className="btn btn-red rules-ok" onClick=${onClose}>알겠어요</button>
      </div>
    </div>
  `;
}
