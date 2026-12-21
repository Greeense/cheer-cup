// 설정 창: 효과음과 배경음악의 크기, 화면 글씨의 언어. 홈의 "설정"과 게임 화면의 스피커 버튼으로 연다.
// 고른 크기는 바로 들리고, 고른 언어는 바로 바뀐다. 둘 다 이 기기에 남는다 (sound.js의 setLevel, lang.js의 setLang).
import { html, useRef, useState } from '../lib.js';
import { MAX_LEVEL, play, setLevel, soundLevels } from '../sound/sound.js';
import { LANGS, lang, setLang, t } from '../lang/lang.js';
import { CloseButton, GlobeIcon, MinusIcon, MusicIcon, PlusIcon, SpeakerIcon } from './icons.js';

const ROWS = [
  { kind: 'effects', name: '효과음', hint: '주사위, 카드, 골인 소리', icon: SpeakerIcon },
  { kind: 'music', name: '배경음악', hint: '미션을 하는 동안에는 저절로 작아져요', icon: MusicIcon },
];

export function SettingsPopup({ onClose }) {
  const [levels, setLevels] = useState(soundLevels);
  const last = useRef({}); // 끄기 전의 크기 (다시 켤 때 돌아갈 곳)

  const change = (kind, level) => {
    if (!level && levels[kind]) last.current[kind] = levels[kind];
    setLevel(kind, level);
    setLevels(soundLevels());
    if (kind === 'effects') play('number'); // 바뀐 크기로 한 번 들려준다
  };

  return html`
    <div className="overlay">
      <div className="dialog settings-dialog" role="dialog" aria-label=${t('설정')}>
        <${CloseButton} onClick=${onClose} />
        <h2>${t('설정')}</h2>
        ${ROWS.map(({ kind, name, hint, icon }) => {
          const level = levels[kind];
          const label = t(name);
          return html`
            <section key=${kind} className=${'volume volume-' + kind + (level ? '' : ' is-off')}>
              <button
                type="button"
                className="volume-mute"
                aria-label=${t(level ? '{name} 끄기' : '{name} 켜기', { name: label })}
                aria-pressed=${!!level}
                onClick=${() => change(kind, level ? 0 : last.current[kind] || 3)}
              >
                <${icon} size=${76} on=${!!level} />
              </button>
              <div className="volume-text">
                <h3>${label}</h3>
                <p>${level ? t(hint) : t('꺼져 있어요')}</p>
              </div>
              <div className="volume-steps" role="group" aria-label=${t('{name} 크기 {n}', { name: label, n: level })}>
                <button type="button" className="btn btn-white" aria-label=${t('{name} 작게', { name: label })} disabled=${!level} onClick=${() => change(kind, level - 1)}><${MinusIcon} size=${56} /></button>
                ${Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).map(
                  (n) => html`<button key=${n} type="button" className=${'volume-bar' + (n <= level ? ' is-on' : '')} aria-label=${label + ' ' + n} onClick=${() => change(kind, n)}><i style=${{ height: 26 + n * 18 + 'px' }}></i></button>`,
                )}
                <button type="button" className="btn btn-white" aria-label=${t('{name} 크게', { name: label })} disabled=${level === MAX_LEVEL} onClick=${() => change(kind, level + 1)}><${PlusIcon} size=${56} /></button>
              </div>
            </section>
          `;
        })}
        <section className="volume language">
          <span className="volume-mute" aria-hidden="true"><${GlobeIcon} size=${76} /></span>
          <div className="volume-text">
            <h3>언어 · Language</h3>
            <p>${t('화면 글씨와 미션카드')}</p>
          </div>
          <div className="language-choice" role="group" aria-label="언어 · Language">
            ${LANGS.map(
              ({ id, name }) => html`
                <button key=${id} type="button" lang=${id} className=${'btn ' + (lang() === id ? 'is-on' : 'btn-white')} aria-pressed=${lang() === id} onClick=${() => setLang(id)}>${name}</button>
              `,
            )}
          </div>
        </section>
        <button type="button" className="btn btn-red settings-ok" onClick=${onClose}>${t('다 됐어요')}</button>
      </div>
    </div>
  `;
}
