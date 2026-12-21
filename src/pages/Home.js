// 홈: 게임을 켜면 처음 나오는 화면. 새 게임, 이어 하기(저장된 방 목록), 게임 방법, 설정(소리 크기). 시안은 design/Home.dc.html.
import { html, useState } from '../lib.js';
import { HomeScene } from '../scene/home.js';
import { SceneCanvas } from '../components/SceneCanvas.js';
import { RulesPopup } from '../components/RulesPopup.js';
import { SettingsPopup } from '../components/SettingsPopup.js';
import { GearIcon, Icon } from '../components/icons.js';
import { samplePlayers } from '../data/players.js';
import { lang, t } from '../lang/lang.js';

export function Home({ map, cells, savedCount, quality, onNew, onContinue }) {
  const [rules, setRules] = useState(false);
  const [settings, setSettings] = useState(false);

  return html`
    <div className="home">
      <div className="home-top">
        <div className="home-text">
          <span className="home-chip">${t('다 같이 보는 파티 보드게임')}</span>
          <h1>Cheer Cup!</h1>
          <p>${t('모여서 주사위를 굴리고,')}<br />${t('도착한 칸의 미션을 해요.')}</p>
        </div>
        <${SceneCanvas} key=${lang()} className="home-scene" quality=${quality} make=${(canvas) => new HomeScene(canvas, { map, players: samplePlayers(4), quality })} />
      </div>
      <nav className="home-menu" aria-label=${t('시작 메뉴')}>
        <button type="button" className="btn btn-red home-new" onClick=${onNew}>
          <svg width="60" height="60" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l13-7.5z" fill="#FFFFFF"></path></svg>
          ${t('새 게임')}
        </button>
        <button type="button" className="btn btn-white home-continue" onClick=${onContinue} disabled=${!savedCount}>
          <b>${t('이어 하기')}</b>
          <small>${savedCount ? t('저장된 방 {n}개', { n: savedCount }) : t('저장된 방이 없어요')}</small>
        </button>
        <button type="button" className="btn btn-white home-rules" onClick=${() => setRules(true)}>
          <${Icon} size=${56}>
            <circle cx="12" cy="12" r="10"></circle>
            <path d="M9.2 9.2a2.9 2.9 0 0 1 5.6 1c0 2-2.8 2.6-2.8 4.3"></path>
            <circle cx="12" cy="17.6" r="0.6" fill="currentColor"></circle>
          <//>
          ${t('게임 방법')}
        </button>
      </nav>
      <button type="button" className="btn btn-white home-settings" onClick=${() => setSettings(true)}><${GearIcon} size=${52} />${t('설정')}</button>
      <p className="home-note">${t('마우스나 터치로 진행해요 · 방은 이 기기에만 저장돼요')}</p>
      ${settings && html`<${SettingsPopup} onClose=${() => setSettings(false)} />`}
      ${rules && html`<${RulesPopup} cells=${cells} onClose=${() => setRules(false)} />`}
    </div>
  `;
}
