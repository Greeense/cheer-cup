// 효과음 켜기·끄기 버튼. 홈과 게임 화면에 있다. 고른 것은 이 기기에 남는다.
import { html, useState } from '../lib.js';
import { play, setSound, soundOn } from '../sound/sound.js';
import { Icon } from './icons.js';

export function SoundButton({ className = '' }) {
  const [on, setOn] = useState(soundOn);
  const toggle = () => {
    setSound(!on);
    setOn(!on);
    play('number'); // 켤 때만 난다
  };
  return html`
    <button type="button" className=${'btn btn-white sound-btn ' + className} aria-label=${on ? '소리 끄기' : '소리 켜기'} aria-pressed=${on} onClick=${toggle}>
      <${Icon} size=${62}>
        <path d="M4 9.5v5h3.2L12 18.5v-13L7.2 9.5z" fill="currentColor"></path>
        ${on ? html`<path d="M15.2 9.2a4 4 0 0 1 0 5.6M17.8 6.6a7.6 7.6 0 0 1 0 10.8"></path>` : html`<path d="M15.5 9.5l5 5M20.5 9.5l-5 5"></path>`}
      <//>
    </button>
  `;
}
