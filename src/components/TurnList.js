// 왼쪽 순서 목록: 진행 순서대로, 모두의 칸 번호를 늘 보여 준다 (말이 화면 밖에 있어도). 지금 차례는 강조.
import { html } from '../lib.js';

export function Medal({ person, size = 64 }) {
  const style = {
    width: size + 'px',
    height: size + 'px',
    background: person.photo ? 'center / cover no-repeat url(' + person.photo + ')' : person.color,
    borderColor: person.base,
    fontSize: Math.round(size * 0.46) + 'px',
  };
  return html`<span className="medal" style=${style}>${person.photo ? '' : [...person.name][0]}</span>`;
}

// people: 진행 순서대로 늘어놓은 참가자, skips: 사람마다 앞으로 쉴 턴 수, restingId: 지금 "쉬는 중"이라고 알려 주는 사람
export function TurnList({ people, positions, skips = {}, currentId, restingId = null, goal }) {
  return html`
    <ol className="turn-list" aria-label="순서 목록">
      ${people.map((p, i) => {
        const cur = p.id === (restingId ?? currentId);
        const resting = p.id === restingId || (!cur && skips[p.id] > 0);
        const at = positions[p.id];
        const where = at === 0 ? '출발' : at === goal ? '골인' : at + '번 칸';
        const sub = p.id === restingId ? '쉬는 중 · ' : cur ? '지금 차례 · ' : resting ? skips[p.id] + '턴 쉬는 중 · ' : '';
        return html`
          <li key=${p.id} className=${'turn' + (cur ? ' is-current' : '') + (resting ? ' is-resting' : '')} style=${{ '--me': p.color, '--me-side': p.base }}>
            <span className="turn-num">${i + 1}</span>
            <${Medal} person=${p} size=${60} />
            <span className="turn-text">
              <b>${p.name}</b>
              <small>${sub + where}</small>
            </span>
          </li>
        `;
      })}
    </ol>
  `;
}
