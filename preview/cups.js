// 컵 말 미리보기. 게임과 따로 열어 보는 화면이다: http://localhost:8000/preview/cups.html
// 컵 8개의 모양·색·내용물·표정을 바꿔 보고, 실제 보드판 위에서 어떻게 보이는지 확인한다. 여기서 고른 것은 저장하지 않는다.
import * as THREE from 'three';
import { createCupPawn } from '../src/scene/cup.js';
import { crowdSize, crowding, slotOffsets } from '../src/scene/scene.js';
import { addWarmLights } from '../src/scene/mapkit.js';
import { buildMeadow } from '../src/scene/meadow.js';
import { fontReady, TURN_RING } from '../src/scene/looks.js';
import { CUP_COLORS, samplePlayers } from '../src/data/players.js';
import { DRINKS } from '../src/data/drinks.js';
import { FACES } from '../src/data/faces.js';
import { faceIcon } from '../src/scene/faces.js';
import { mountStage, onStageResize, pixelRatio, STAGE_W, STAGE_H } from '../src/stage.js';

const PANEL = 290; // 아래 고르는 칸 높이 (px). 그림을 그만큼 위로 올린다.
const CROWD_CELL = 8;
const rad = THREE.MathUtils.degToRad;
const $ = (id) => document.getElementById(id);

const people = samplePlayers(8);
let chosen = 0;
let mode = 'row';

mountStage($('stage'));
const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(38, STAGE_W / STAGE_H, 0.5, 300);
camera.setViewOffset(STAGE_W, STAGE_H, 0, PANEL / 2, STAGE_W, STAGE_H);
const resize = () => {
  renderer.setPixelRatio(pixelRatio('high'));
  renderer.setSize(STAGE_W, STAGE_H, false);
};
resize();
onStageResize(resize);

addWarmLights(scene);

const load = (path) => fetch(new URL(path, import.meta.url)).then((r) => r.json());
const [boardData, map] = await Promise.all([load('../src/data/board.json'), load('../src/data/maps/field.json')]);
await fontReady();
scene.background = new THREE.Color(map.sky);
const board = buildMeadow(map, boardData.cells, renderer);
scene.add(board.group);
const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), new THREE.MeshLambertMaterial({ color: '#BFDDA8' }));
floor.receiveShadow = true;
scene.add(floor);
const ring = new THREE.Mesh(
  new THREE.RingGeometry(0.66, 0.82, 40).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: TURN_RING, transparent: true, opacity: 0.9, depthWrite: false }),
);
scene.add(ring);

const pawns = people.map(() => null);
function build(i) {
  if (pawns[i]) {
    scene.remove(pawns[i].root);
    pawns[i].dispose();
  }
  pawns[i] = { ...createCupPawn(people[i], renderer), jumping: pawns[i]?.jumping ?? null };
  scene.add(pawns[i].root);
  place(i);
}

// "한 칸에 8명"의 자리와 크기는 게임(scene.js)과 같은 것을 쓴다
const CROWD_SIZE = crowdSize(8);
const CROWD_SPOTS = slotOffsets(8);
function place(i) {
  const root = pawns[i].root;
  root.scale.setScalar(mode === 'crowd' ? CROWD_SIZE : 1);
  pawns[i].fit(mode === 'crowd' ? crowding(CROWD_SIZE) : 0);
  if (mode === 'game') root.position.copy(board.cellTop(i + 1));
  else if (mode === 'crowd') {
    const [x, z] = CROWD_SPOTS[i];
    root.position.copy(board.cellTop(CROWD_CELL)).add(new THREE.Vector3(x, 0, z));
  } else root.position.set((i - 3.5) * 1.95, 0, 0);
}

const view = { target: new THREE.Vector3(), dist: 24, elev: rad(12) };
function goal() {
  const at = pawns[chosen].root.position;
  if (mode === 'one') return { target: new THREE.Vector3(at.x, 1.75, at.z), dist: 8.2, elev: rad(20) };
  if (mode === 'game') return { target: at.clone().setY(at.y + 0.4), dist: 15, elev: rad(50) }; // 게임의 따라가기 카메라
  if (mode === 'crowd') return { target: board.cellTop(CROWD_CELL).setY(0.8), dist: 15, elev: rad(50) };
  return { target: new THREE.Vector3(0, 1.75, 0), dist: 14.4, elev: rad(16) };
}

const MODES = [['row', '나란히'], ['one', '하나 크게'], ['game', '게임 화면 각도'], ['crowd', '한 칸에 8명']];
function setMode(next) {
  mode = next;
  board.group.visible = mode === 'game' || mode === 'crowd';
  floor.visible = !board.group.visible;
  people.forEach((_, i) => place(i));
  draw();
}

function button(className, label, on, act) {
  const b = document.createElement('button');
  b.type = 'button';
  b.className = className + (on ? ' on' : '');
  b.setAttribute('aria-pressed', String(on));
  b.setAttribute('aria-label', label);
  b.addEventListener('click', act);
  return b;
}
function draw() {
  const me = people[chosen];
  $('modes').replaceChildren(...MODES.map(([id, label]) => {
    const b = button('', label, id === mode, () => setMode(id));
    b.textContent = label;
    return b;
  }));
  $('people').replaceChildren(...people.map((p, i) => {
    const b = button('round', p.name, i === chosen, () => { chosen = i; draw(); });
    b.textContent = p.name[0];
    b.style.background = p.color;
    return b;
  }));
  $('colors').replaceChildren(...CUP_COLORS.map((c) => {
    const b = button('round', c.name, c.color === me.color, () => setColor(c));
    b.style.background = c.color;
    return b;
  }));
  $('drinks').replaceChildren(...DRINKS.map((d) => {
    const b = button('drink', d.name, d.id === me.drink, () => { me.drink = d.id; build(chosen); draw(); });
    const dot = document.createElement('i');
    dot.style.background = d.color;
    b.append(dot, d.name);
    return b;
  }));
  $('faces').replaceChildren(...FACES.map((f) => {
    const b = button('face', f.name, f.id === (me.face ?? 'smile'), () => { me.face = f.id; build(chosen); draw(); });
    const img = document.createElement('img');
    img.src = faceIcon(f.id, me.color);
    img.alt = '';
    b.append(img);
    return b;
  }));
}
// 색은 서로 겹치지 않게: 다른 사람이 쓰던 색을 고르면 둘이 바꾼다
function setColor({ color, base }) {
  const me = people[chosen];
  const other = people.findIndex((p) => p.color === color);
  if (other === chosen) return;
  if (other >= 0) {
    Object.assign(people[other], { color: me.color, base: me.base });
    build(other);
  }
  Object.assign(me, { color, base });
  build(chosen);
  draw();
}
$('jump').addEventListener('click', () => {
  const who = mode === 'one' || mode === 'game' ? [chosen] : people.map((_, i) => i);
  who.forEach((i, k) => (pawns[i].jumping = { t: -k * 0.12 }));
});

people.forEach((_, i) => build(i));
setMode('row');
Object.assign(view, goal());

const timer = new THREE.Timer();
renderer.setAnimationLoop((time) => {
  timer.update(time);
  const dt = Math.min(timer.getDelta(), 0.1);
  const now = timer.getElapsed();
  if (board.group.visible) board.update(now);
  pawns.forEach((p, i) => {
    p.root.visible = mode !== 'one' || i === chosen; // "하나 크게"는 고른 컵만
    p.blink(now);
    if (p.jumping) {
      p.jumping.t += dt / 0.5;
      p.jump(p.jumping.t);
      if (p.jumping.t >= 1.25) p.jumping = null;
    } else p.raiseArms(0.03 + 0.03 * Math.sin(now * 2 + i));
  });
  const sel = pawns[chosen].root;
  ring.position.copy(sel.position).setY(sel.position.y + 0.012);
  ring.scale.setScalar(sel.scale.x);
  ring.visible = mode !== 'one';

  const g = goal();
  const k = 1 - Math.exp(-dt * 4.5);
  view.target.lerp(g.target, k);
  view.dist += (g.dist - view.dist) * k;
  view.elev += (g.elev - view.elev) * k;
  camera.position.set(view.target.x, view.target.y + Math.sin(view.elev) * view.dist, view.target.z + Math.cos(view.elev) * view.dist);
  camera.lookAt(view.target);
  pawns.forEach((p) => p.medal.quaternion.copy(camera.quaternion));
  renderer.render(scene, camera);
});

if (location.hash.includes('debug')) {
  window.cups = {
    setMode,
    choose: (i) => { chosen = i; draw(); },
    freezeJump: (t) => pawns.forEach((p) => (p.jumping = { t })),
    info: () => ({ mode, chosen, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
  };
}
