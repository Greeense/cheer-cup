// 3D 주사위: 화면 전체가 주사위를 굴리는 판이다 (위에서 내려다본 모습).
// 손가락이나 마우스로 잡아서 끌다가 놓으면, 놓을 때의 방향과 빠르기로 굴러가고 화면 가장자리에서 튕긴다.
// 숫자는 game.js가 정한다. 여기서는 그 숫자 면이 위(화면 쪽)로 오면서 멈추게 굴러가는 모습만 보여 준다.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { diceFaceTexture } from './textures.js';

// 면 순서 +x, -x, +y, -y, +z, -z 에 붙일 숫자 (마주 보는 면의 합은 7)
const FACE_VALUES = [3, 4, 5, 2, 1, 6];
const NORMALS = [
  new THREE.Vector3(1, 0, 0), new THREE.Vector3(-1, 0, 0),
  new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, -1, 0),
  new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, -1),
];
const CAMERA_DIST = 16.6;
const FOV = 30;
const SIZE = 1.15; // 주사위 크기 (한 변의 절반)
const ROUND = 0.32; // 모서리 둥글기 (크기 1일 때)
const REACH = SIZE * ((1 - ROUND) * Math.sqrt(3) + ROUND); // 주사위 가운데에서 가장 먼 모서리까지
const GRAB = 2.1; // 주사위 가운데에서 이만큼 안을 누르면 잡힌다 (손가락으로 잡기 쉽게 넉넉히)
const LIFT = 1.1; // 잡으면 이만큼 떠오른다
const THROW_MIN = 10; // 던지는 빠르기 (1초에 움직이는 거리)
const THROW_MAX = 30;
const STILL = 3; // 이보다 느리게 놓으면 (톡 누르기 포함) 아무 방향으로나 가볍게 굴린다
const STEP = 1 / 120;
const HOPS = 3.5; // 굴러가며 통통 튀는 횟수
const BOUNCES = [1, 2, 3, 3.5].map((n) => n / HOPS); // 튀다가 바닥에 닿는 때 (굴러가는 시간을 1로)
const EDGE = 1.9; // 이만큼 굴러갈 때마다 모서리가 바닥에 닿는다
const FRONT_TIME = 0.55; // 멈춘 뒤 나온 숫자 면을 화면 가운데 정면으로 가져오는 시간 (초)
const FRONT_SIZE = 1.8; // 정면으로 보여 줄 때의 크기

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const smooth = (t) => t * t * (3 - 2 * t);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t) => 1 + 2.6 * Math.pow(t - 1, 3) + 1.6 * Math.pow(t - 1, 2); // 살짝 넘쳤다가 돌아옴

// 숫자 value가 있는 면이 앞(화면 쪽)을 보는 회전
export function faceUp(value) {
  return new THREE.Quaternion().setFromUnitVectors(NORMALS[FACE_VALUES.indexOf(value)], new THREE.Vector3(0, 0, 1));
}

// (dx, dy)만큼 굴러갈 때의 회전
function rollTurn(dx, dy, amount) {
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return new THREE.Quaternion();
  return new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(-dy / d, dx / d, 0), (d * amount) / SIZE);
}

// 던진 주사위가 지나갈 길을 미리 계산한다.
// 자리는 앞에서부터(가장자리에서 튕기며 점점 느려짐), 회전은 뒤에서부터(마지막에 end가 되게) 계산해서
// 굴러가는 모습이 자연스러우면서도 꼭 정해진 숫자에서 멈춘다.
export function planThrow({ from, velocity, limit, end, random = Math.random }) {
  let speed = Math.hypot(velocity.x, velocity.y);
  let angle = Math.atan2(velocity.y, velocity.x);
  if (speed < STILL) {
    angle = random() * Math.PI * 2;
    speed = THROW_MIN + random() * 4;
  }
  speed = clamp(speed, THROW_MIN, THROW_MAX);
  const time = 1.35 + 0.6 * (speed / THROW_MAX);
  const count = Math.round(time / STEP);
  const p = { x: from.x, y: from.y };
  const dir = { x: Math.cos(angle), y: Math.sin(angle) };
  const spots = [{ ...p }];
  const hits = []; // 부딪히는 소리가 날 때: { t: 몇 초, power: 세기 0~1 }
  let rolled = 0;
  const turns = [];
  for (let k = 0; k < count; k++) {
    const s = speed * (1 - (k + 0.5) / count) * STEP;
    turns.push(rollTurn(dir.x * s, dir.y * s, 1.5));
    for (const a of ['x', 'y']) {
      p[a] += dir[a] * s;
      if (Math.abs(p[a]) > limit[a]) {
        const wall = Math.sign(p[a]) * limit[a];
        p[a] = clamp(2 * wall - p[a], -limit[a], limit[a]);
        dir[a] = -Math.sign(wall) * Math.abs(dir[a]);
        hits.push({ t: k * STEP, power: 0.9 });
      }
    }
    // 굴러가며 모서리가 바닥에 닿을 때마다 (느려질수록 뜸하고 작게)
    rolled += s;
    if (rolled > EDGE) {
      rolled = 0;
      hits.push({ t: k * STEP, power: 0.25 + 0.4 * (1 - k / count) });
    }
    spots.push({ ...p });
  }
  const rots = new Array(count + 1);
  rots[count] = end.clone();
  for (let k = count - 1; k >= 0; k--) rots[k] = turns[k].invert().multiply(rots[k + 1]).normalize();
  for (const u of BOUNCES) hits.push({ t: u * time, power: Math.max(0.35, 1 - u) });
  hits.sort((x, y) => x.t - y.t);
  return { time, spots, rots, hits };
}

export class DiceView {
  constructor(canvas, { quality = 'high', value = 5 } = {}) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.5, 60);
    this.camera.position.set(0, 0, CAMERA_DIST);

    this.scene.add(new THREE.HemisphereLight('#FFFFFF', '#B8C0CF', 2.2));
    const sun = new THREE.DirectionalLight('#FFFFFF', 1.8);
    sun.position.set(-6, 9, 14);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 9, bottom: -9, near: 1, far: 40 });
    this.scene.add(sun);

    // 주사위가 굴러가는 판 (그림자만 보인다)
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 24), new THREE.ShadowMaterial({ opacity: 0.38 }));
    this.floor.position.z = -SIZE;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);

    this.materials = FACE_VALUES.map((n) => new THREE.MeshLambertMaterial({ map: diceFaceTexture(n, this.renderer) }));
    this.geometry = new RoundedBoxGeometry(2, 2, 2, 5, ROUND);
    this.cube = new THREE.Mesh(this.geometry, this.materials);
    this.cube.castShadow = true;
    this.scene.add(this.cube);

    // 기다릴 때는 비스듬히 기울여서 세 면이 보이게 (시안: rotateX(-20deg) rotateY(28deg))
    const tilt = new THREE.Euler(THREE.MathUtils.degToRad(22), THREE.MathUtils.degToRad(-28), 0);
    this.idleTurn = new THREE.Quaternion().setFromEuler(tilt).multiply(faceUp(value));
    this.cube.quaternion.copy(this.idleTurn);
    this.cube.scale.setScalar(SIZE);

    this.mode = 'idle'; // idle: 기다림 · held: 잡고 있음 · rolling: 굴러감 · landed: 멈춤 · front: 정면으로 보여 줌
    this.spot = new THREE.Vector3(); // 잡고 있을 때 주사위가 가야 할 자리
    this.grip = new THREE.Vector3(); // 잡은 곳과 주사위 가운데의 차이
    this.trail = []; // 최근에 움직인 자리 (놓을 때의 빠르기를 재려고)
    this.velocity = { x: 0, y: 0 };
    this.limit = { x: 5, y: 2.5 };
    this.value = value;
    this.onHit = null; // 주사위가 부딪힐 때마다 부른다 (세기 0~1). 소리를 내려고 쓴다

    this.timer = new THREE.Timer();
    this.renderer.setAnimationLoop((time) => this.tick(time));
  }

  setSize(width, height, pixelRatio) {
    if (!width || !height) return;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    // 떠올라서 화면에 더 가까이(크게) 보일 때도 잘리지 않게, 가장자리에서 주사위 크기만큼 안쪽까지만 간다
    const inside = (tan) => tan * (CAMERA_DIST - LIFT * 1.4) - REACH * Math.hypot(1, tan);
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    this.limit = { x: inside(tan * this.camera.aspect), y: inside(tan) };
  }

  // 화면에서 누른 자리 → 주사위가 떠 있는 높이에서의 자리
  toWorld(clientX, clientY) {
    const r = this.canvas.getBoundingClientRect();
    const half = Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * (CAMERA_DIST - this.cube.position.z);
    return new THREE.Vector3(
      (((clientX - r.left) / r.width) * 2 - 1) * half * this.camera.aspect,
      -(((clientY - r.top) / r.height) * 2 - 1) * half,
      0,
    );
  }

  // 잡기: 주사위를 눌렀으면 true
  grab(clientX, clientY) {
    if (this.mode !== 'idle') return false;
    const at = this.toWorld(clientX, clientY);
    const here = new THREE.Vector3(this.cube.position.x, this.cube.position.y, 0);
    if (at.distanceTo(here) > GRAB) return false;
    this.mode = 'held';
    this.grip.copy(here).sub(at);
    this.spot.copy(here);
    this.trail = [{ t: performance.now(), x: here.x, y: here.y }];
    return true;
  }

  // 끌기: 주사위는 화면 밖으로 나가지 않는다
  drag(clientX, clientY) {
    if (this.mode !== 'held') return;
    const at = this.toWorld(clientX, clientY).add(this.grip);
    this.spot.set(clamp(at.x, -this.limit.x, this.limit.x), clamp(at.y, -this.limit.y, this.limit.y), 0);
    const now = performance.now();
    this.trail.push({ t: now, x: at.x, y: at.y });
    while (this.trail.length > 2 && now - this.trail[0].t > 120) this.trail.shift();
  }

  // 놓기: 놓기 직전 0.12초 동안의 움직임으로 던지는 방향과 빠르기를 정한다. 바로 뒤에 roll(숫자)을 부른다.
  release() {
    const now = performance.now();
    const recent = this.trail.filter((s) => now - s.t <= 120);
    const a = recent[0];
    const b = recent[recent.length - 1];
    const dt = a ? Math.max(0.016, (now - a.t) / 1000) : 1;
    this.velocity = a && b ? { x: (b.x - a.x) / dt, y: (b.y - a.y) / dt } : { x: 0, y: 0 };
  }

  // 잡은 것을 취소 (전화가 오는 것처럼 기기가 터치를 끊었을 때): 굴리지 않고 가운데로 돌아간다
  cancel() {
    if (this.mode === 'held') this.mode = 'idle';
  }

  // 굴리기: 던진 방향으로 굴러가다가 value 면이 위로 오면서 멈춘다. 다 멈추면 끝나는 Promise.
  roll(value) {
    this.value = value;
    const yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), (Math.random() - 0.5) * 0.9);
    const plan = planThrow({ from: this.cube.position, velocity: this.velocity, limit: this.limit, end: yaw.multiply(faceUp(value)) });
    this.velocity = { x: 0, y: 0 };
    return new Promise((resolve) => {
      this.mode = 'rolling';
      this.anim = { ...plan, t: 0, start: this.cube.quaternion.clone(), undo: plan.rots[0].clone().invert(), lift: this.cube.position.z, resolve };
    });
  }

  // 다 굴러간 뒤: 나온 숫자 면을 화면 가운데 정면으로 크게 보여 준다. 다 돌면 끝나는 Promise.
  showFront() {
    return new Promise((resolve) => {
      this.mode = 'front';
      this.anim = { t: 0, from: this.cube.position.clone(), start: this.cube.quaternion.clone(), end: faceUp(this.value), resolve };
    });
  }

  tick(time) {
    this.timer.update(time);
    const dt = Math.min(this.timer.getDelta(), 0.1);
    const now = this.timer.getElapsed();
    const cube = this.cube;
    const a = this.anim;
    if (this.mode === 'idle') {
      // 기다리는 동안 살짝 떠 있는 느낌
      const k = 1 - Math.exp(-dt * 8);
      cube.position.lerp(new THREE.Vector3(0, Math.sin(now * 2.2) * 0.08, 0.2), k);
      cube.quaternion.slerp(this.idleTurn, k);
    } else if (this.mode === 'held') {
      // 손을 따라오면서, 움직이는 쪽으로 조금씩 구른다
      const k = 1 - Math.exp(-dt * 26);
      const dx = (this.spot.x - cube.position.x) * k;
      const dy = (this.spot.y - cube.position.y) * k;
      cube.position.x += dx;
      cube.position.y += dy;
      cube.position.z += (LIFT - cube.position.z) * (1 - Math.exp(-dt * 14));
      cube.quaternion.premultiply(rollTurn(dx, dy, 0.45)).normalize();
    } else if (this.mode === 'rolling') {
      a.t = Math.min(a.time, a.t + dt);
      const u = a.t / a.time;
      let hit = 0; // 한 번에 여러 번 부딪혔으면 가장 센 것만
      while (a.hits.length && a.hits[0].t <= a.t) hit = Math.max(hit, a.hits.shift().power);
      if (hit) this.onHit?.(hit);
      const k = Math.min(a.spots.length - 1, Math.round(a.t / STEP));
      // 잡고 있던 모습에서 미리 계산한 회전으로 처음 절반 동안 부드럽게 이어진다
      const blend = a.start.clone().slerp(a.rots[0], smooth(Math.min(1, u / 0.5)));
      cube.quaternion.copy(a.rots[k]).multiply(a.undo).multiply(blend).normalize();
      // 모서리가 판을 뚫지 않게 높이를 맞추고, 처음에는 통통 튄다
      const m = new THREE.Matrix4().makeRotationFromQuaternion(cube.quaternion).elements;
      const corner = SIZE * ((1 - ROUND) * (Math.abs(m[2]) + Math.abs(m[6]) + Math.abs(m[10])) + ROUND);
      const hop = Math.abs(Math.sin(u * Math.PI * HOPS)) * 1.5 * (1 - u) * (1 - u);
      const drop = a.lift * Math.max(0, 1 - u * 6);
      cube.position.set(a.spots[k].x, a.spots[k].y, corner - SIZE + hop + drop);
      if (u >= 1) this.finish('landed');
    } else if (this.mode === 'front' && a) {
      a.t = Math.min(1, a.t + dt / FRONT_TIME);
      const e = easeOut(a.t);
      cube.position.copy(a.from).multiplyScalar(1 - e);
      cube.quaternion.slerpQuaternions(a.start, a.end, e);
      cube.scale.setScalar(SIZE + (FRONT_SIZE - SIZE) * easeOutBack(a.t));
      if (a.t >= 1) this.finish('front');
    }
    this.renderer.render(this.scene, this.camera);
  }

  finish(mode) {
    const { resolve } = this.anim;
    this.anim = null;
    this.mode = mode;
    resolve();
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.materials.forEach((m) => {
      m.map.dispose();
      m.dispose();
    });
    this.geometry.dispose();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss(); // 창을 열고 닫을 때마다 그림판이 쌓이지 않게
  }
}
