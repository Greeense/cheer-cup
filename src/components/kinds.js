// 이름표(칩)의 이름. 앞으로·뒤로·쉬기 팝업의 색은 칸 색(scene/looks.js)을 그대로 쓴다. 미션카드 자체의 색은 base.css의 --card에 있다.
import { isNumberName, t } from '../lang/lang.js';

export const KINDS = {
  mission: { name: '미션', chipBg: '#DCE8FF', chipFg: '#1D3F99' },
  forward: { name: '보상' },
  back: { name: '뒤로' },
  rest: { name: '쉬는 차례' },
};
export const chipStyle = (kind) => ({ background: KINDS[kind].chipBg, color: KINDS[kind].chipFg });

// 카드 앞면 아래에 들어가는 그림. 모든 미션카드가 같은 그림을 쓴다.
// 바꿀 때는 src/images/card-mission.png를 같은 이름으로 덮어쓰면 된다 (PNG, 1200×600).
export const CARD_IMAGE = new URL('../images/card-mission.png', import.meta.url).href;

// 지명 표시: "2번 참가자(현우)에게". 이름이 없으면 "2번 참가자에게"
export const whoText = (person) =>
  isNumberName(person) ? t('{n}번 참가자에게', { n: person.num }) : t('{n}번 참가자({name})에게', { n: person.num, name: person.name });
