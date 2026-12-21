import { t } from '../lang/lang.js';

// 3D 장면의 색과 글자. 시안 design/Main.dc.html 의 look, label을 따랐다 (쉬기칸과 빈칸 색은 새로 정함).

export const FONT = '"Jua", "Noto Sans KR", "Malgun Gothic", "Apple SD Gothic Neo", sans-serif';

// 칸과 메달의 글씨는 그림으로 한 번만 그리므로, 글꼴을 다 불러온 뒤에 장면을 만든다.
// 글꼴을 못 불러와도 3초 뒤에는 컴퓨터에 깔린 글꼴로 시작한다.
export const fontReady = () =>
  Promise.race([document.fonts.load('64px Jua', '가').catch(() => {}), new Promise((resolve) => setTimeout(resolve, 3000))]);

// 칸 종류별 색: bg 윗면, bd 테두리, fg 글자, num 번호, side 옆면
export const CELL_LOOK = {
  start: { bg: '#1F2430', bd: '#3A4358', fg: '#FFFFFF', num: '#C9D0DC', side: '#0C0F16' },
  goal: { bg: '#FFC93C', bd: '#C99700', fg: '#1F2430', num: '#5B4500', side: '#A67C00' },
  mission: { bg: '#DCE8FF', bd: '#3B6FE0', fg: '#1D3F99', num: '#1D3F99', side: '#2A55B8' },
  forward: { bg: '#DDF3E4', bd: '#2E9E5B', fg: '#17663A', num: '#17663A', side: '#217A45' },
  back: { bg: '#FFE3D6', bd: '#E0662E', fg: '#9A3A10', num: '#9A3A10', side: '#B84E1C' },
  rest: { bg: '#EEE3FA', bd: '#8A5BD1', fg: '#5B2E9E', num: '#5B2E9E', side: '#6A41AC' },
  blank: { bg: '#FBF8EE', bd: '#B5AC92', fg: '#6B644F', num: '#6B644F', side: '#938A70' },
};

export function cellLabel(cell) {
  if (cell.label !== undefined) return cell.label; // 홈 화면 장식처럼 이름을 따로 정한 칸
  switch (cell.type) {
    case 'start': return t('출발');
    case 'goal': return t('골인');
    case 'mission': return t('미션');
    case 'forward': return cell.value ? t('앞으로 {n}', { n: cell.value }) : t('앞으로');
    case 'back': return cell.value ? t('뒤로 {n}', { n: cell.value }) : t('뒤로');
    case 'rest': return cell.value ? t('{n}턴 쉬기', { n: cell.value }) : t('쉬기');
    default: return ''; // 빈칸
  }
}

export const TURN_RING = '#D9411E';
