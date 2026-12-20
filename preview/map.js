// 맵 미리보기. 게임과 따로 열어 보는 화면이다: http://localhost:8000/preview/map.html
// 맵 3개(들판 길, 산 오르기, 판타지 지도)를 게임과 같은 카메라와 말로 보여 준다. 말이 폴짝 뛰는 것과 달리는 것도 견줘 볼 수 있다.
// 여기서 한 것은 저장하지 않는다.
import { BoardScene } from '../src/scene/scene.js';
import { samplePlayers } from '../src/data/players.js';
import { mountStage, onStageResize, pixelRatio } from '../src/stage.js';
import { fontReady } from '../src/scene/looks.js';

const params = new URLSearchParams(location.search);
const quality = params.get('quality') === 'low' ? 'low' : 'high';
const $ = (id) => document.getElementById(id);
const load = (path) => fetch(new URL(path, import.meta.url)).then((r) => r.json());

const MAPS = [['field', '들판 길'], ['mountain', '산 오르기'], ['fantasy', '판타지 지도']];
const VIEWS = [['all', '맵 전체'], ['near', '가까이']];
const STYLES = [['run', '달리기'], ['hop', '폴짝폴짝']];
const START = [1, 7, 12, 18]; // 말 4개가 처음 서 있는 칸
const people = samplePlayers(4).map((p, i) => ({ ...p, position: START[i] }));
const me = people[1].id;

mountStage($('stage'));
const [board] = await Promise.all([load('../src/data/board.json'), fontReady()]);
const goal = board.cells.length - 1;

const worlds = {}; // 한 번 본 맵은 다시 만들지 않는다: { box, scene }
let showing = MAPS.some(([id]) => id === params.get('map')) ? params.get('map') : 'field';
let view = 'all';
let style = 'run';
let moving = false;

const fit = () => {
  const { box, scene } = worlds[showing];
  scene.setSize(box.clientWidth, box.clientHeight, pixelRatio(quality));
};
function look(instant = false) {
  const { scene } = worlds[showing];
  if (view === 'all') scene.overview();
  else scene.follow(me);
  if (instant) scene.snap();
}

async function open(id) {
  showing = id;
  draw();
  if (!worlds[id]) {
    $('loading').hidden = false;
    const map = await load(`../src/data/maps/${id}.json`);
    await new Promise((r) => setTimeout(r, 30)); // "만드는 중"이 먼저 보이게
    const box = document.createElement('canvas');
    $('screens').append(box);
    const scene = new BoardScene(box, { map, board: board.cells, players: people, quality });
    scene.setTurn(me);
    worlds[id] = { box, scene };
  }
  if (showing !== id) return; // 만드는 사이에 다른 맵을 눌렀다
  for (const [key, { box, scene }] of Object.entries(worlds)) {
    box.hidden = key !== id;
    scene.renderer.setAnimationLoop(key === id ? (time) => scene.tick(time) : null); // 안 보이는 맵은 그리지 않는다
  }
  fit();
  look(true);
  $('loading').hidden = true;
}

function draw() {
  const fill = (id, list, now, pick) => $(id).replaceChildren(...list.map(([key, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.disabled = moving;
    b.setAttribute('aria-pressed', String(key === now));
    b.addEventListener('click', () => pick(key));
    return b;
  }));
  fill('maps', MAPS, showing, open);
  fill('views', VIEWS, view, (id) => { view = id; draw(); look(); });
  fill('styles', STYLES, style, (id) => { style = id; draw(); });
  $('ahead').disabled = $('back').disabled = moving;
}

// 말 하나를 step만큼 옮긴다. 더 갈 데가 없으면 반대쪽 끝에서 다시 시작한다
async function move(step) {
  const { scene } = worlds[showing];
  moving = true;
  if (view !== 'near') {
    view = 'near';
    look();
  }
  draw();
  if (scene.pawns.get(me).cell === (step > 0 ? goal : 0)) {
    scene.setPositions({ [me]: step > 0 ? 0 : goal });
    look(true);
  }
  const from = scene.pawns.get(me).cell;
  const path = Array.from({ length: Math.abs(step) }, (_, k) => from + (k + 1) * Math.sign(step)).filter((c) => c >= 0 && c <= goal);
  scene.moveStyle = style;
  await scene.movePawn(me, path);
  moving = false;
  draw();
}
$('ahead').addEventListener('click', () => move(4));
$('back').addEventListener('click', () => move(-3));

onStageResize(() => worlds[showing] && fit());
await open(showing);

if (location.hash.includes('debug')) window.mapPreview = { worlds, info: () => ({ ...worlds[showing].scene.renderer.info.render, ...worlds[showing].scene.renderer.info.memory }) };
