// 컵 색 8가지와 시험용 참가자 8명.
// 앞의 3가지 색은 시안 Main.dc.html 의 players()와 같다. color: 컵, base: 진한 색(신발·메달 가장자리)
// 2026-12-21: 갈색과 마젠타(진한 분홍) 대신 노랑과 밝은 분홍(핑크)을 넣었다 (승은 요청). 전에 만든 방의 말은 그때 색 그대로다.
import { DRINKS } from './drinks.js';
import { FACES } from './faces.js';
import { lang } from '../lang/lang.js';

export const CUP_COLORS = [
  { name: '빨강', color: '#C62F35', base: '#8E1F24' },
  { name: '파랑', color: '#2F62D6', base: '#1E4296' },
  { name: '초록', color: '#1F7A45', base: '#13512D' },
  { name: '노랑', color: '#F5C200', base: '#B88600' },
  { name: '보라', color: '#7B4BC4', base: '#52308A' },
  { name: '청록', color: '#138A8A', base: '#0B5E5E' },
  { name: '분홍', color: '#F07AAE', base: '#B8477C' },
  { name: '남색', color: '#4A5875', base: '#2E374A' },
];

// 말 색 위에 쓰는 글자 색 (메달의 첫 글자, 순서 목록의 지금 차례 줄, 번호 동그라미).
// 노랑과 분홍처럼 밝은 색은 흰 글자가 잘 안 보여서 진한 남색(--ink)으로 쓴다. 흰 글자와 대비가 3 아래면 밝은 색으로 본다.
export function inkOn(color) {
  const m = /^#?([0-9a-f]{6})$/i.exec(color ?? '');
  if (!m) return '#FFFFFF';
  const lin = (i) => {
    const c = parseInt(m[1].slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const light = 0.2126 * lin(0) + 0.7152 * lin(2) + 0.0722 * lin(4);
  return 1.05 / (light + 0.05) < 3 ? '#1C2B4A' : '#FFFFFF';
}

// 자리마다 처음 정해 두는 컵: 색은 서로 다르고, 내용물과 표정도 하나씩 다르다 (방 만들기에서 바꾼다)
export const startCup = (i) => ({ color: CUP_COLORS[i].color, base: CUP_COLORS[i].base, drink: DRINKS[i].id, face: FACES[i].id });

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
