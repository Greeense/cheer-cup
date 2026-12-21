// 효과 팝업: 앞으로·뒤로 가기와 쉬기를 잠깐 보여 주고 저절로 닫힌다.
import { html } from '../lib.js';
import { CELL_LOOK } from '../scene/looks.js';
import { KINDS } from './kinds.js';
import { t, who } from '../lang/lang.js';

const cellName = (n, goal) => (n === 0 ? t('출발') : n === goal ? t('골') : t('{n}번 칸', { n }));

// 칸의 효과(game.js의 effect)를 화면에 쓸 글로 바꾼다
export const effectNotice = ({ kind, value, from, to }, person, goal) =>
  kind === 'rest'
    ? {
        tone: kind,
        title: t('{n}턴 쉬기!', { n: value }),
        sub: t(value === 1 ? '{name}님은 다음 차례를 쉬어요' : '{name}님은 다음 차례를 {n}번 쉬어요', { name: who(person), n: value }),
      }
    : {
        tone: kind,
        title: t(kind === 'back' ? '{n}칸 뒤로!' : '{n}칸 앞으로!', { n: value }),
        sub: t('{name}님 {from} → {to}', { name: who(person), from: cellName(from, goal), to: cellName(to, goal) }),
      };

// 쉬는 사람의 차례를 건너뛸 때
export const restingNotice = (person, left) => ({
  tone: 'rest',
  title: t('{name}님은 쉬는 중', { name: who(person) }),
  sub: left > 0 ? t('앞으로 {n}번 더 쉬어요', { n: left }) : t('다음 차례부터 다시 굴려요'),
});

export function EffectPopup({ notice }) {
  const { tone, title, sub } = notice;
  const look = CELL_LOOK[tone];
  return html`
    <div className="overlay is-light">
      <div className="dialog effect-dialog" role="status" aria-label=${t(KINDS[tone].name)} style=${{ background: look.bg, color: look.fg, '--rim': look.bd, '--side': look.side }}>
        <span className="chip" style=${{ background: look.side, color: '#FFFFFF' }}>${t(KINDS[tone].name)}</span>
        <h2 className="effect-title">${title}</h2>
        <p className="effect-sub">${sub}</p>
      </div>
    </div>
  `;
}
