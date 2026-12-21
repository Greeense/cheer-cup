// 소리 들어 보기: 게임에서 쓰는 배경음악(src/sound/music.js)과 효과음(src/sound/recipes.js)을 하나씩 눌러서 들어 본다.
import { RECIPES } from '../src/sound/recipes.js';
import { TUNES, renderTune } from '../src/sound/music.js';
import { soundBox, playIn } from '../src/sound/sound.js';

// 게임에서는 여러 번 이어서 나는 소리: [몇 초 뒤, 넘겨줄 값] 여러 개
const SERIES = {
  dice: [[0, { power: 0.85 }], [0.14, { power: 0.6 }], [0.3, { power: 0.5 }], [0.5, { power: 0.7 }], [0.75, { power: 0.4 }], [1.1, { power: 0.45 }], [1.4, { power: 0.35 }]],
  foot: Array.from({ length: 10 }, (_, i) => [i * 0.13]),
  cell: [0, 1, 2, 3, 4, 5].map((k) => [k * 0.3, { k }]),
  tick: [5, 4, 3, 2, 1].map((left) => [5 - left, { left }]),
};

let box = null;
let song = null; // 나오고 있는 배경음악: { id, source }
const addButton = (list, num, name, onClick) => {
  const button = document.createElement('button');
  button.type = 'button';
  const b = document.createElement('b');
  b.textContent = num;
  button.append(b, name);
  button.addEventListener('click', async () => {
    box ??= soundBox(new AudioContext());
    await box.ctx.resume();
    onClick(button);
  });
  document.getElementById(list).append(button);
};

Object.entries(TUNES).forEach(([id, { name }]) =>
  addButton('music', '♪', name, async (button) => {
    const same = song?.id === id;
    song?.source.stop();
    song = null;
    document.querySelectorAll('#music button').forEach((b) => b.classList.toggle('is-on', b === button && !same));
    if (same) return;
    const mine = (song = { id, source: box.ctx.createBufferSource() });
    mine.source.loop = true;
    mine.source.connect(box.music);
    mine.source.start();
    mine.source.buffer = await renderTune(id);
  }),
);
Object.entries(RECIPES).forEach(([id, { name }], i) =>
  addButton('list', i + 1, name, () => {
    for (const [at, values] of SERIES[id] ?? [[0]]) playIn(box, id, values, box.ctx.currentTime + 0.02 + at);
  }),
);
