// 결과 화면: 1등을 크게, 그 옆에 2등부터 등수와 골까지 남은 칸. 순위는 game.js의 rankPlayers가 정한다.
import { html } from '../lib.js';
import { rankPlayers, playerById } from '../game/game.js';
import { Medal } from '../components/TurnList.js';
import { fitSize } from '../components/fit.js';
import { t, who } from '../lang/lang.js';

const TrophyIcon = () => html`
  <svg width="120" height="120" viewBox="0 0 24 24" fill="none" stroke="#1C2B4A" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M8 21h8"></path><path d="M12 17v4"></path><path d="M7 4h10v5a5 5 0 0 1-10 0V4z"></path>
    <path d="M17 6h3v1a3 3 0 0 1-3 3"></path><path d="M7 6H4v1a3 3 0 0 0 3 3"></path>
  </svg>
`;

export function Result({ room, onAgain, onExit }) {
  const personOf = (id) => playerById(room, id);
  const [first, ...rest] = rankPlayers(room);
  const winner = personOf(first.playerId);
  const title = t('{name}님 1등!', { name: who(winner) });

  return html`
    <div className="result">
      <section className="winner" aria-label=${t('1등')}>
        <${TrophyIcon} />
        <${Medal} person=${{ ...winner, base: '#FFFFFF' }} size=${270} />
        <h1 style=${fitSize(title, 116, 700)}>${title}</h1>
        <span className="goal-chip">${t('가장 먼저 골인')}</span>
        <div className="result-buttons">
          <button type="button" className="btn btn-white" onClick=${onExit}>${t('홈으로')}</button>
          <button type="button" className="btn btn-red" onClick=${onAgain}>${t('한 판 더')}</button>
        </div>
      </section>

      <section className="ranking" aria-label=${t('이번 판 순위')}>
        <h2>${t('이번 판 순위')}</h2>
        <p>${t('{name}님이 골인한 순간, 골까지 남은 칸이 적은 순서예요. 같은 칸이면 같은 등수예요.', { name: who(winner) })}</p>
        <ol>
          ${rest.map((r) => {
            const p = personOf(r.playerId);
            return html`
              <li key=${r.playerId}>
                <b className="rank-num">${t('{n}등', { n: r.rank })}</b>
                <${Medal} person=${p} size=${80} />
                <b className="rank-name" style=${fitSize(who(p), 54, 240)}>${who(p)}</b>
                <span className="rank-left">
                  <small>${r.position === 0 ? t('출발') : t('{n}번 칸', { n: r.position })}</small>
                  <b>${t('{n}칸 남음', { n: r.left })}</b>
                </span>
              </li>
            `;
          })}
        </ol>
      </section>
    </div>
  `;
}
