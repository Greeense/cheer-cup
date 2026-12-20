// 들판 길 맵 미리보기. 게임과 따로 열어 보는 화면이다: http://localhost:8000/preview/map.html
// 예전 맵(board.js)과 지금 게임의 맵(meadow.js)을 같은 카메라, 같은 말로 나란히 보여 준다. 여기서 한 것은 저장하지 않는다.
import * as THREE from 'three';
import { BoardScene } from '../src/scene/scene.js';
import { samplePlayers } from '../src/data/players.js';
import { mountStage, onStageResize, pixelRatio } from '../src/stage.js';
import { buildBoard } from '../src/scene/board.js';
import { addLights } from '../src/scene/light.js';
import { fontReady } from '../src/scene/looks.js';

const quality = new URLSearchParams(location.search).get('quality') === 'low' ? 'low' : 'high';
const $ = (id) => document.getElementById(id);

// 게임 장면을 그대로 쓰고 보드판과 조명만 예전 것으로 바꾼다
class OldScene extends BoardScene {
  constructor(canvas, options) {
    super(canvas, options);
    this.scene.remove(this.board.group);
    this.board.dispose();
    this.scene.children.filter((o) => o.isLight).forEach((o) => this.scene.remove(o));
    addLights(this.scene, options);
    const { sky } = options.map;
    this.scene.background = new THREE.Color(sky);
    this.scene.fog = new THREE.Fog(sky, 45, 110);
    this.renderer.setClearColor(sky);
    this.board = { ...buildBoard(options.map, options.board, this.renderer), update() {} };
    this.scene.add(this.board.group);
    this.layoutCells(true);
  }
}

mountStage($('stage'));
const load = (path) => fetch(new URL(path, import.meta.url)).then((r) => r.json());
const [board, map] = await Promise.all([load('../src/data/board.json'), load('../src/data/maps/field.json')]);
await fontReady();

const START = [1, 7, 12, 18]; // 말 4개가 처음 서 있는 칸
const people = samplePlayers(4).map((p, i) => ({ ...p, position: START[i] }));
const me = people[1].id;
const make = (Scene, id) => ({ box: $(id), scene: new Scene($(id).querySelector('canvas'), { map, board: board.cells, players: people, quality }) });
const halves = { before: make(OldScene, 'before'), after: make(BoardScene, 'after') };
const both = Object.values(halves);

let show = 'both';
let view = 'all';
const SHOWS = [['both', '나란히'], ['before', '예전 맵'], ['after', '지금 맵']];
const VIEWS = [['all', '맵 전체'], ['near', '가까이']];

const fit = () => {
  for (const { box, scene } of both) if (box.clientWidth) scene.setSize(box.clientWidth, box.clientHeight, pixelRatio(quality));
};
function look(instant = false) {
  for (const { scene } of both) {
    if (view === 'all') scene.overview();
    else scene.follow(me);
    if (instant) scene.snap();
  }
}
function draw() {
  for (const [id, { box, scene }] of Object.entries(halves)) {
    const on = show === 'both' || show === id;
    box.classList.toggle('is-off', !on);
    box.classList.toggle('is-full', show === id);
    scene.renderer.setAnimationLoop(on ? (time) => scene.tick(time) : null); // 안 보이는 쪽은 그리지 않는다
  }
  fit();
  const buttons = (list, now, pick) => list.map(([id, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = label;
    b.setAttribute('aria-pressed', String(id === now));
    b.addEventListener('click', () => pick(id));
    return b;
  });
  $('shows').replaceChildren(...buttons(SHOWS, show, (id) => { show = id; draw(); look(true); }));
  $('views').replaceChildren(...buttons(VIEWS, view, (id) => { view = id; draw(); look(); }));
}

// 말 하나가 4칸을 폴짝폴짝. 골에 닿으면 출발로 돌아간다
$('walk').addEventListener('click', async () => {
  $('walk').disabled = true;
  if (view !== 'near') {
    view = 'near';
    draw();
    look();
  }
  const goal = map.cells.length - 1;
  const shown = both.filter(({ box }) => box.clientWidth);
  const from = shown[0].scene.pawns.get(me).cell;
  const start = from === goal ? 0 : from;
  const path = [1, 2, 3, 4].map((k) => start + k).filter((c) => c <= goal);
  if (from === goal) both.forEach(({ scene }) => scene.setPositions({ [me]: 0 }));
  await Promise.all(shown.map(({ scene }) => scene.movePawn(me, path)));
  both.filter((h) => !shown.includes(h)).forEach(({ scene }) => scene.setPositions({ [me]: path.at(-1) }));
  $('walk').disabled = false;
});

both.forEach(({ scene }) => scene.setTurn(me));
onStageResize(fit);
draw();
look(true);
$('loading').hidden = true;

if (location.hash.includes('debug')) {
  window.mapPreview = { halves, info: () => Object.fromEntries(Object.entries(halves).map(([id, { scene }]) => [id, { ...scene.renderer.info.render, ...scene.renderer.info.memory }])) };
}
