// 맵마다 장면을 만드는 함수와 먼 곳의 색. 이름은 src/data/maps/*.json의 id와 같다.
// mist: 먼 곳이 흐려지는 색, fog: 흐려지기 시작하는 거리와 끝, reach: 그림자를 만드는 넓이
import { buildFantasy } from './fantasy.js';
import { buildMeadow } from './meadow.js';
import { buildMountain } from './mountain.js';

export const WORLDS = {
  field: { build: buildMeadow, mist: '#D3E8CF', fog: [34, 78], reach: [17, 15] },
  mountain: { build: buildMountain, mist: '#CFE4F3', fog: [40, 92], reach: [21, 18] },
  fantasy: { build: buildFantasy, mist: '#9C6A42', fog: [60, 150], reach: [22, 18] },
};
