// 왼쪽 등수 목록: 골에 가까운 사람(1등)부터, 모두의 칸 번호를 늘 보여 준다 (말이 화면 밖에 있어도). 지금 차례는 컵 색으로 강조.
import { html, useLayoutEffect, useRef } from '../lib.js';
import { t, who } from '../lang/lang.js';
import { inkOn } from '../data/players.js';

export function Medal({ person, size = 64 }) {
  const style = {
    width: size + 'px',
    height: size + 'px',
    background: person.photo ? 'center / cover no-repeat url(' + person.photo + ')' : person.color,
    borderColor: person.base,
    color: inkOn(person.color),
    fontSize: Math.round(size * 0.46) + 'px',
  };
  return html`<span className="medal" style=${style}>${person.photo ? '' : [...person.name][0]}</span>`;
}

// 등수가 바뀌면 줄이 새 자리로 미끄러져 간다. 움직임을 줄이도록 설정한 기기에서는 바로 바뀐다.
function useSlide(ref, order) {
  const tops = useRef({});
  useLayoutEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
    for (const li of ref.current.children) {
      const id = li.dataset.id;
      const from = tops.current[id];
      tops.current[id] = li.offsetTop;
      if (!still && from !== undefined && from !== li.offsetTop) li.animate([{ transform: `translateY(${from - li.offsetTop}px)` }, { transform: 'none' }], { duration: 350, easing: 'ease-out' });
    }
  }, [order]);
}

// people: 1등부터 늘어놓은 참가자, ranks: 사람마다 지금 등수, skips: 사람마다 앞으로 쉴 턴 수, restingId: 지금 "쉬는 중"이라고 알려 주는 사람
export function TurnList({ people, ranks, positions, skips = {}, currentId, restingId = null, goal }) {
  const list = useRef(null);
  useSlide(list, people.map((p) => p.id).join());
  return html`
    <ol className="turn-list" ref=${list} aria-label=${t('등수 목록')}>
      ${people.map((p) => {
        const cur = p.id === (restingId ?? currentId);
        const resting = p.id === restingId || (!cur && skips[p.id] > 0);
        const at = positions[p.id];
        const where = at === 0 ? t('출발') : at === goal ? t('골인') : t('{n}번 칸', { n: at });
        const sub = p.id === restingId ? t('쉬는 중') + ' · ' : cur ? t('지금 차례') + ' · ' : resting ? t('{n}턴 쉬는 중', { n: skips[p.id] }) + ' · ' : '';
        return html`
          <li key=${p.id} data-id=${p.id} className=${'turn' + (cur ? ' is-current' : '') + (resting ? ' is-resting' : '')} style=${{ '--me': p.color, '--me-side': p.base, '--me-ink': inkOn(p.color) }}>
            <span className="turn-num">${t('{n}등', { n: ranks[p.id] })}</span>
            <${Medal} person=${p} size=${60} />
            <span className="turn-text">
              <b>${who(p)}</b>
              <small>${sub + where}</small>
            </span>
          </li>
        `;
      })}
    </ol>
  `;
}
