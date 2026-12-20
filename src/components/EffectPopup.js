// 효과 팝업: 앞으로·뒤로 가기와 쉬기를 잠깐 보여 주고 저절로 닫힌다.
import { html } from '../lib.js';
import { CELL_LOOK } from '../scene/looks.js';
import { KINDS } from './kinds.js';

const cellName = (n, goal) => (n === 0 ? '출발' : n === goal ? '골' : n + '번 칸');

// 칸의 효과(game.js의 effect)를 화면에 쓸 글로 바꾼다
export const effectNotice = ({ kind, value, from, to }, person, goal) =>
  kind === 'rest'
    ? { tone: kind, title: value + '턴 쉬기!', sub: person.name + '님은 ' + (value === 1 ? '다음 차례를' : '다음 차례를 ' + value + '번') + ' 쉬어요' }
    : {
        tone: kind,
        title: value + '칸 ' + (kind === 'back' ? '뒤로!' : '앞으로!'),
        sub: person.name + '님 ' + cellName(from, goal) + ' → ' + cellName(to, goal),
      };

// 쉬는 사람의 차례를 건너뛸 때
export const restingNotice = (person, left) => ({
  tone: 'rest',
  title: person.name + '님은 쉬는 중',
  sub: left > 0 ? '앞으로 ' + left + '번 더 쉬어요' : '다음 차례부터 다시 굴려요',
});

export function EffectPopup({ notice }) {
  const { tone, title, sub } = notice;
  const look = CELL_LOOK[tone];
  return html`
    <div className="overlay is-light">
      <div className="dialog effect-dialog" role="status" aria-label=${KINDS[tone].name} style=${{ background: look.bg, color: look.fg, '--rim': look.bd, '--side': look.side }}>
        <span className="chip" style=${{ background: look.side, color: '#FFFFFF' }}>${KINDS[tone].name}</span>
        <h2 className="effect-title">${title}</h2>
        <p className="effect-sub">${sub}</p>
      </div>
    </div>
  `;
}
