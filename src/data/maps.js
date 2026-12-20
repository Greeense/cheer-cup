// 방 만들기에서 고르는 맵. 첫 번째가 기본 맵이다. id는 방에 저장되는 이름이라 바꾸지 않는다.
// file: 칸 위치·높이 (src/data/), picture: 맵 고르기 칸의 작은 그림 (src/images/, 게임의 맵을 찍은 것). 장면을 그리는 코드는 src/scene/worlds.js가 잇는다.
export const MAPS = [
  { id: 'field', name: '들판 길', file: 'maps/field.json', picture: 'maps/field.jpg' },
  { id: 'mountain', name: '산 오르기', file: 'maps/mountain.json', picture: 'maps/mountain.jpg' },
  { id: 'fantasy', name: '판타지 지도', file: 'maps/fantasy.json', picture: 'maps/fantasy.jpg' },
];
