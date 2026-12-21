// 설정 창: 효과음과 배경음악의 크기. 홈의 "설정"과 게임 화면의 스피커 버튼으로 연다.
// 고른 크기는 바로 들리고, 이 기기에 남는다 (sound.js의 setLevel).
import { html, useRef, useState } from '../lib.js';
import { MAX_LEVEL, play, setLevel, soundLevels } from '../sound/sound.js';
import { CloseButton, MinusIcon, MusicIcon, PlusIcon, SpeakerIcon } from './icons.js';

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
      <div className="dialog settings-dialog" role="dialog" aria-label="설정">
        <${CloseButton} onClick=${onClose} />
        <h2>설정</h2>
        ${ROWS.map(({ kind, name, hint, icon }) => {
          const level = levels[kind];
          return html`
            <section key=${kind} className=${'volume volume-' + kind + (level ? '' : ' is-off')}>
              <button
                type="button"
                className="volume-mute"
                aria-label=${name + (level ? ' 끄기' : ' 켜기')}
                aria-pressed=${!!level}
                onClick=${() => change(kind, level ? 0 : last.current[kind] || 3)}
              >
                <${icon} size=${76} on=${!!level} />
              </button>
              <div className="volume-text">
                <h3>${name}</h3>
                <p>${level ? hint : '꺼져 있어요'}</p>
              </div>
              <div className="volume-steps" role="group" aria-label=${name + ' 크기 ' + level}>
                <button type="button" className="btn btn-white" aria-label=${name + ' 작게'} disabled=${!level} onClick=${() => change(kind, level - 1)}><${MinusIcon} size=${56} /></button>
                ${Array.from({ length: MAX_LEVEL }, (_, i) => i + 1).map(
                  (n) => html`<button key=${n} type="button" className=${'volume-bar' + (n <= level ? ' is-on' : '')} aria-label=${name + ' ' + n} onClick=${() => change(kind, n)}><i style=${{ height: 26 + n * 18 + 'px' }}></i></button>`,
                )}
                <button type="button" className="btn btn-white" aria-label=${name + ' 크게'} disabled=${level === MAX_LEVEL} onClick=${() => change(kind, level + 1)}><${PlusIcon} size=${56} /></button>
              </div>
            </section>
          `;
        })}
        <button type="button" className="btn btn-red settings-ok" onClick=${onClose}>다 됐어요</button>
      </div>
    </div>
  `;
}
