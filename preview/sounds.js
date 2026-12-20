// 효과음 들어 보기: 게임에서 쓰는 소리(src/sound/recipes.js)를 하나씩 눌러서 들어 본다.
import { RECIPES } from '../src/sound/recipes.js';
import { soundBox, playIn } from '../src/sound/sound.js';

// 게임에서는 여러 번 이어서 나는 소리: [몇 초 뒤, 넘겨줄 값] 여러 개
const SERIES = {
  dice: [[0, { power: 0.85 }], [0.14, { power: 0.6 }], [0.3, { power: 0.5 }], [0.5, { power: 0.7 }], [0.75, { power: 0.4 }], [1.1, { power: 0.45 }], [1.4, { power: 0.35 }]],
  foot: Array.from({ length: 10 }, (_, i) => [i * 0.13]),
  cell: [0, 1, 2, 3, 4, 5].map((k) => [k * 0.3, { k }]),
  tick: [5, 4, 3, 2, 1].map((left) => [5 - left, { left }]),
};

let box = null;
Object.entries(RECIPES).forEach(([id, { name }], i) => {
  const button = document.createElement('button');
  button.type = 'button';
  const num = document.createElement('b');
  num.textContent = i + 1;
  button.append(num, name);
  button.addEventListener('click', async () => {
    box ??= soundBox(new AudioContext());
    await box.ctx.resume();
    for (const [at, values] of SERIES[id] ?? [[0]]) playIn(box, id, values, box.ctx.currentTime + 0.02 + at);
  });
  document.getElementById('list').append(button);
});
