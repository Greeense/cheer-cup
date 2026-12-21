// 여러 화면에서 같이 쓰는 작은 그림과 버튼.
import { html } from '../lib.js';
import { t } from '../lang/lang.js';

export function Icon({ size = 48, width = 2.2, fill = 'none', children }) {
  return html`
    <svg width=${size} height=${size} viewBox="0 0 24 24" fill=${fill} stroke="currentColor" strokeWidth=${width} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      ${children}
    </svg>
  `;
}

export const PlusIcon = ({ size }) => html`<${Icon} size=${size} width=${2.6}><path d="M12 5v14M5 12h14"></path><//>`;
export const MinusIcon = ({ size }) => html`<${Icon} size=${size} width=${2.6}><path d="M5 12h14"></path><//>`;
export const PencilIcon = ({ size }) => html`<${Icon} size=${size}><path d="M5 19l1-4L16.5 4.5l3 3L9 18z"></path><//>`;
export const PrevIcon = ({ size }) => html`<${Icon} size=${size} width=${2.6}><path d="M15 18l-6-6 6-6"></path><//>`;
export const NextIcon = ({ size }) => html`<${Icon} size=${size} width=${2.6}><path d="M9 18l6-6-6-6"></path><//>`;
export const LockIcon = ({ size }) => html`<${Icon} size=${size}><rect x="5" y="11" width="14" height="10" rx="2"></rect><path d="M8 11V8a4 4 0 0 1 8 0v3"></path><//>`;
export const TrashIcon = ({ size }) => html`<${Icon} size=${size}><path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5"></path><//>`;
export const CameraIcon = ({ size }) => html`<${Icon} size=${size}><path d="M4 8h3l2-3h6l2 3h3v11H4z"></path><circle cx="12" cy="13" r="3.5"></circle><//>`;
export const DownloadIcon = ({ size }) => html`<${Icon} size=${size}><path d="M12 4v11M7 10.5l5 5 5-5M5 20h14"></path><//>`;
export const ClockIcon = ({ size }) => html`<${Icon} size=${size} width=${2.6}><circle cx="12" cy="12" r="8.5"></circle><path d="M12 7.5V12l3 2"></path><//>`;
// 미션 시간 버튼 (영상 재생기 모양)
export const PlayIcon = ({ size }) => html`<${Icon} size=${size} fill="currentColor"><path d="M8 5.5v13l10.5-6.5z"></path><//>`;
export const PauseIcon = ({ size }) => html`<${Icon} size=${size} fill="currentColor"><path d="M7.5 6v12h1.5v-12zM15 6v12h1.5v-12z"></path><//>`;
export const ResetIcon = ({ size }) => html`<${Icon} size=${size} width=${2.4}><path d="M5.2 4.2v5h5M5.6 8.8a7.4 7.4 0 1 1-.9 4.4"></path><//>`;
export const HomeIcon = ({ size }) => html`<${Icon} size=${size}><path d="M4 11l8-7 8 7M6.5 9.5V20h11V9.5"></path><//>`;

export const GearIcon = ({ size }) => html`<${Icon} size=${size} width=${2.6}>
  <circle cx="12" cy="12" r="6"></circle>
  <circle cx="12" cy="12" r="1.6"></circle>
  <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"></path>
<//>`;
// 언어
export const GlobeIcon = ({ size }) => html`<${Icon} size=${size}>
  <circle cx="12" cy="12" r="9"></circle>
  <path d="M3 12h18M12 3c2.6 2.6 3.8 5.6 3.8 9s-1.2 6.4-3.8 9c-2.6-2.6-3.8-5.6-3.8-9S9.4 5.6 12 3z"></path>
<//>`;
// on이 false면 ×를 그린다
export const SpeakerIcon = ({ size, on = true }) => html`<${Icon} size=${size}>
  <path d="M4 9.5v5h3.2L12 18.5v-13L7.2 9.5z" fill="currentColor"></path>
  ${on ? html`<path d="M15.2 9.2a4 4 0 0 1 0 5.6M17.8 6.6a7.6 7.6 0 0 1 0 10.8"></path>` : html`<path d="M15.5 9.5l5 5M20.5 9.5l-5 5"></path>`}
<//>`;
export const MusicIcon = ({ size, on = true }) => html`<${Icon} size=${size}>
  <path d="M9 17.5V5.5l10-2v12" ></path>
  <circle cx="6.6" cy="17.5" r="2.4" fill="currentColor"></circle>
  <circle cx="16.6" cy="15.5" r="2.4" fill="currentColor"></circle>
  ${!on && html`<path d="M3.5 3.5l17 17"></path>`}
<//>`;

// 창 오른쪽 위 X
export const CloseButton = ({ onClick }) => html`
  <button type="button" className="dialog-close" aria-label=${t('닫기')} onClick=${onClick}>
    <${Icon} width=${2.6}><path d="M6 6l12 12M18 6L6 18"></path><//>
  </button>
`;

// 화면 왼쪽 위 뒤로 가기
export const BackButton = ({ onClick, label = '홈으로' }) => html`
  <button type="button" className="btn btn-white back-btn" aria-label=${t(label)} onClick=${onClick}>
    <${PrevIcon} size=${56} />
  </button>
`;
