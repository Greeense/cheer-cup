// 컵 색 8가지와 시험용 참가자 8명.
// 앞의 4가지 색은 시안 Main.dc.html 의 players()와 같다. color: 컵, base: 진한 색(신발·메달 가장자리)
import { DRINKS } from './drinks.js';
import { lang } from '../lang/lang.js';

export const CUP_COLORS = [
  { name: '빨강', color: '#C62F35', base: '#8E1F24' },
  { name: '파랑', color: '#2F62D6', base: '#1E4296' },
  { name: '초록', color: '#1F7A45', base: '#13512D' },
  { name: '갈색', color: '#8A5A00', base: '#5C3C00' },
  { name: '보라', color: '#7B4BC4', base: '#52308A' },
  { name: '청록', color: '#138A8A', base: '#0B5E5E' },
  { name: '분홍', color: '#C2407E', base: '#86274F' },
  { name: '남색', color: '#4A5875', base: '#2E374A' },
];

// 자리마다 처음 정해 두는 컵: 색은 서로 다르고, 내용물도 하나씩 다르다 (방 만들기에서 바꾼다)
export const startCup = (i) => ({ color: CUP_COLORS[i].color, base: CUP_COLORS[i].base, drink: DRINKS[i].id });

// 시험용 참가자 n명 (2~8). 주소에 ?players=4 를 붙였을 때, 홈 화면 장식, 컵 말 미리보기에서 쓴다.
// 영어로 볼 때는 영어 이름을 쓴다 (홈 화면 장식의 메달 글자도 바뀐다)
const NAMES = {
  ko: ['지민', '현우', '서연', '도윤', '하은', '민준', '지우', '서준'],
  en: ['Mia', 'Leo', 'Zoe', 'Sam', 'Ava', 'Max', 'Lily', 'Noah'],
};
export function samplePlayers(n) {
  const count = Math.max(2, Math.min(8, n || 4));
  return NAMES[lang()].slice(0, count).map((name, i) => ({ id: 'p' + (i + 1), num: i + 1, name, ...startCup(i), photo: null }));
}
