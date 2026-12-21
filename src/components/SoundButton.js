// 게임 화면의 스피커 버튼. 누르면 설정 창(SettingsPopup)이 열린다. 소리를 모두 꺼 두었으면 ×가 보인다.
import { html } from '../lib.js';
import { soundLevels } from '../sound/sound.js';
import { SpeakerIcon } from './icons.js';
import { t } from '../lang/lang.js';

export function SoundButton({ onClick }) {
  const on = Object.values(soundLevels()).some(Boolean);
  return html`
    <button type="button" className="btn btn-white map-btn game-sound" aria-label=${t('설정')} onClick=${onClick}>
      <${SpeakerIcon} size=${58} on=${on} />
    </button>
  `;
}
