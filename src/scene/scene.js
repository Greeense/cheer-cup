// 게임 화면의 3D 장면 (보드판, 말, 카메라).
// 규칙은 모른다. game.js가 정한 결과(말 위치, 차례)를 받아서 그리기만 한다.
import * as THREE from 'three';
import { createCupPawn, CUP_MEDAL_RADIUS } from './cup.js';
import { addWarmLights, buildMeadow, MIST } from './meadow.js';
import { TURN_RING } from './looks.js';

const STEP_TIME = 0.4; // 한 칸 점프 시간 (초)
const HOP_HEIGHT = 0.9;
const FOLLOW = { dist: 15, elev: THREE.MathUtils.degToRad(50) };
const BOTTOM_UI = 190; // 화면 아래 "주사위 굴리기" 버튼이 차지하는 높이 (px). 그림을 그만큼 위로 올려서 보여 준다.
const OVERVIEW_ELEV = THREE.MathUtils.degToRad(58);
const EASE_RATE = 4.5; // 카메라가 따라가는 빠르기 (약 0.7초에 거의 도착)

const smooth = (t) => t * t * (3 - 2 * t);

// 한 칸에 말이 많으면 말을 조금 작게 그린다 (컵과 메달이 서로 덜 가리게)
const SMALLEST = 0.68;
export function crowdSize(n) {
  return n <= 1 ? 1 : n === 2 ? 0.9 : n <= 4 ? 0.8 : SMALLEST;
}
// 얼마나 붐비나: 0 혼자 ~ 1 가장 작게 그릴 때
export const crowding = (size) => Math.min(1, Math.max(0, (1 - size) / (1 - SMALLEST)));

// 한 칸에 말 여러 개가 있을 때 자리 (칸 가운데 기준).
// 2개는 어긋나게 나란히 (손잡이가 옆 컵에 안 닿게). 3개부터는 뒷줄·앞줄 두 줄로 놓고
// 앞줄을 반 칸 비켜서, 뒷줄 얼굴이 앞줄 메달 사이로 보이게 한다.
export function slotOffsets(n) {
  if (n <= 1) return [[0, 0]];
  if (n === 2) return [[-0.62, -0.22], [0.58, 0.22]];
  const back = Math.ceil(n / 2);
  const front = n - back;
  const s = back === 2 ? 1.14 : back === 3 ? 0.84 : 0.66;
  const z = 0.52;
  const row = (cnt, shift, zz) => Array.from({ length: cnt }, (_, k) => [(k - (cnt - 1) / 2) * s + shift, zz]);
  return [...row(back, -s / 4, -z), ...row(front, back === front ? s / 4 : 0, z)];
}

export class BoardScene {
  constructor(canvas, { map, board, players, quality = 'high' }) {
    this.map = map;
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    this.renderer.setClearColor(MIST);
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(MIST);
    this.scene.fog = new THREE.Fog(MIST, 34, 78);
    this.camera = new THREE.PerspectiveCamera(38, 16 / 9, 0.5, 300);

    addWarmLights(this.scene, { quality });

    this.board = buildMeadow(map, board, this.renderer, { quality });
    this.scene.add(this.board.group);
    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; // 움직임을 줄여 달라고 한 기기에서는 바람과 물결을 멈춘다

    // 지금 차례 표시: 말 발밑의 빨간 고리
    this.ring = new THREE.Mesh(
      new THREE.RingGeometry(0.66, 0.82, 40),
      new THREE.MeshBasicMaterial({ color: TURN_RING, transparent: true, opacity: 0.9, depthWrite: false }),
    );
    this.ring.rotation.x = -Math.PI / 2;
    this.ring.visible = false;
    this.scene.add(this.ring);

    // 차례인 사람 이름표 위에서 까딱거리는 세모. 말이 많아서 발밑 고리가 안 보일 때도 누구 차례인지 보인다.
    this.arrow = new THREE.Group();
    [['#FFFFFF', 0.27, 0], [TURN_RING, 0.19, 0.01]].forEach(([color, r, z]) => {
      const tri = new THREE.Mesh(new THREE.CircleGeometry(r, 3, -Math.PI / 2), new THREE.MeshBasicMaterial({ color }));
      tri.position.z = z;
      this.arrow.add(tri);
    });
    this.arrow.visible = false;
    this.scene.add(this.arrow);

    this.order = players.map((p) => p.id);
    this.pawns = new Map();
    players.forEach((p) => {
      const pawn = createCupPawn(p, this.renderer, quality);
      pawn.cell = p.position ?? 0;
      pawn.anim = null;
      pawn.arms = 0;
      this.pawns.set(p.id, pawn);
      this.scene.add(pawn.root);
    });
    this.layoutCells(true);

    // 카메라: 바라보는 곳(target)과 거리·높이각을 목표값으로 부드럽게 옮긴다
    this.view = { target: new THREE.Vector3(), dist: 30, elev: OVERVIEW_ELEV };
    this.goal = { target: new THREE.Vector3(), dist: 30, elev: OVERVIEW_ELEV };
    this.followId = null;
    this.turnId = null;
    this.mode = 'overview';
    this.overviewDist = 30;

    this.timer = new THREE.Timer();
    this.renderer.setAnimationLoop((time) => this.tick(time));
  }

  setSize(width, height, pixelRatio) {
    if (!width || !height) return;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // 바라보는 곳이 버튼 위 빈 곳 가운데에 오게 그림을 위로 올린다
    this.camera.setViewOffset(width, height, 0, BOTTOM_UI / 2, width, height);
    this.camera.updateProjectionMatrix();
    this.bottomLimit = -1 + (2 * BOTTOM_UI) / height + 0.04;
    this.overviewDist = this.fitDistance();
    if (this.mode === 'overview') this.goal.dist = this.overviewDist;
  }

  // 맵 전체가 화면에 들어오는 카메라 거리
  fitDistance() {
    const b = this.board.bounds;
    const center = b.getCenter(new THREE.Vector3());
    const corners = [];
    for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) corners.push(new THREE.Vector3(x, y, z));
    const cam = this.camera.clone();
    const fits = (d) => {
      this.placeCamera(cam, center, d, OVERVIEW_ELEV);
      cam.updateMatrixWorld();
      return corners.every((c) => {
        const p = c.clone().project(cam);
        return Math.abs(p.x) <= 0.9 && p.y <= 0.84 && p.y >= this.bottomLimit && p.z < 1;
      });
    };
    let lo = 5;
    let hi = 120;
    for (let i = 0; i < 30; i++) {
      const mid = (lo + hi) / 2;
      if (fits(mid)) hi = mid;
      else lo = mid;
    }
    return hi;
  }

  placeCamera(cam, target, dist, elev) {
    cam.position.set(target.x, target.y + Math.sin(elev) * dist, target.z + Math.cos(elev) * dist);
    cam.lookAt(target);
  }

  // 차례인 사람 말을 따라가기
  follow(id) {
    this.mode = 'follow';
    this.followId = id;
    this.goal.dist = FOLLOW.dist;
    this.goal.elev = FOLLOW.elev;
  }

  // 맵 전체보기
  overview() {
    this.mode = 'overview';
    this.followId = null;
    this.goal.target.copy(this.board.bounds.getCenter(new THREE.Vector3()));
    this.goal.target.y = 0;
    this.goal.dist = this.overviewDist;
    this.goal.elev = OVERVIEW_ELEV;
  }

  // 처음 보여 줄 때는 부드럽게 옮기지 않고 바로 그 자리로
  snap() {
    this.updateGoal();
    this.view.target.copy(this.goal.target);
    this.view.dist = this.goal.dist;
    this.view.elev = this.goal.elev;
  }

  setTurn(id) {
    this.turnId = id;
    this.ring.visible = !!id;
    this.arrow.visible = !!id;
  }

  // 칸 번호 목록(path)을 따라 한 칸씩 폴짝 이동. onStep(칸 번호)은 한 칸 도착할 때마다.
  async movePawn(id, path, onStep) {
    const pawn = this.pawns.get(id);
    for (const cell of path) {
      const left = pawn.cell;
      const from = pawn.root.position.clone();
      const to = this.slotPosition(cell, id, true);
      await this.animate(pawn, { from, to, time: STEP_TIME, height: HOP_HEIGHT });
      pawn.cell = cell;
      this.layoutCell(left); // 떠난 칸에 남은 말은 다시 모인다
      onStep?.(cell);
    }
    this.layoutCell(pawn.cell);
    await new Promise((r) => setTimeout(r, 250));
  }

  // 모든 말을 지정한 칸에 바로 놓기 (다시 시작할 때)
  setPositions(positions) {
    for (const [id, cell] of Object.entries(positions)) {
      const pawn = this.pawns.get(id);
      if (pawn) pawn.cell = cell;
    }
    this.layoutCells(true);
  }

  // 한 칸에 있는 말들의 자리. joining이면 그 말이 막 들어오는 중.
  slotPosition(cell, id, joining = false) {
    const ids = this.order.filter((pid) => this.pawns.get(pid).cell === cell && pid !== id);
    if (joining || this.pawns.get(id).cell === cell) ids.push(id);
    ids.sort((a, b) => this.order.indexOf(a) - this.order.indexOf(b));
    const offs = slotOffsets(ids.length);
    const k = ids.indexOf(id);
    const base = this.board.cellTop(cell);
    return new THREE.Vector3(base.x + offs[k][0], base.y, base.z + offs[k][1]);
  }

  // 한 칸에 있는 말들 자리 다시 맞추기 (0.25초 동안 미끄러지듯)
  layoutCell(cell) {
    for (const [id, pawn] of this.pawns) {
      if (pawn.cell !== cell || pawn.anim) continue;
      const to = this.slotPosition(cell, id);
      if (to.distanceTo(pawn.root.position) > 0.001) this.animate(pawn, { from: pawn.root.position.clone(), to, time: 0.25, height: 0 });
    }
  }

  // 모든 말 자리 맞추기 (instant면 바로)
  layoutCells(instant = false) {
    for (const [id, pawn] of this.pawns) {
      const to = this.slotPosition(pawn.cell, id);
      if (instant) {
        pawn.root.position.copy(to);
        const n = [...this.pawns.values()].filter((o) => o.cell === pawn.cell).length;
        pawn.root.scale.setScalar(crowdSize(n));
      } else if (!pawn.anim) this.animate(pawn, { from: pawn.root.position.clone(), to, time: 0.25, height: 0 });
    }
  }

  animate(pawn, { from, to, time, height }) {
    return new Promise((resolve) => {
      pawn.anim = { from, to, time, height, t: 0, resolve };
    });
  }

  updateGoal() {
    if (this.mode === 'follow' && this.followId) {
      const p = this.pawns.get(this.followId).root.position;
      this.goal.target.set(p.x, p.y + 0.4, p.z);
    }
  }

  tick(time) {
    this.timer.update(time);
    const dt = Math.min(this.timer.getDelta(), 0.1);
    const now = this.timer.getElapsed();
    if (!this.still) this.board.update(now);

    // 같은 칸에 말이 많을수록 조금 작게 (부드럽게 바뀜)
    const grow = 1 - Math.exp(-dt * 10);
    const far = THREE.MathUtils.clamp((this.view.dist - FOLLOW.dist) / Math.max(1, this.overviewDist - FOLLOW.dist), 0, 1);
    for (const pawn of this.pawns.values()) {
      let n = 0;
      for (const other of this.pawns.values()) if (other.cell === pawn.cell) n++;
      const cur = pawn.root.scale.x;
      const size = cur + (crowdSize(n) - cur) * grow;
      pawn.root.scale.setScalar(size);
      pawn.fit(crowding(size), far);
    }

    for (const pawn of this.pawns.values()) {
      const a = pawn.anim;
      if (!a) continue;
      a.t = Math.min(1, a.t + dt / a.time);
      const e = a.height > 0 ? a.t : smooth(a.t);
      pawn.root.position.lerpVectors(a.from, a.to, e);
      pawn.hop.position.y = a.height * 4 * a.t * (1 - a.t);
      // 착지할 때 살짝 눌렸다가 펴짐
      const squash = a.height > 0 ? Math.max(0, 1 - Math.abs(a.t - 0.95) / 0.1) * 0.12 : 0;
      pawn.hop.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
      if (a.t >= 1) {
        pawn.hop.position.y = 0;
        pawn.hop.scale.set(1, 1, 1);
        pawn.anim = null;
        a.resolve();
      }
    }

    // 팔과 눈: 점프할 때 팔을 번쩍 들고, 차례인 사람은 팔을 살랑살랑 흔든다. 가끔 눈을 깜빡인다.
    for (const [id, pawn] of this.pawns) {
      const a = pawn.anim;
      const want = a && a.height > 0 ? 4 * a.t * (1 - a.t) : id === this.turnId ? 0.28 + 0.28 * Math.sin(now * 5) : 0;
      pawn.arms += (want - pawn.arms) * (1 - Math.exp(-dt * 18));
      pawn.raiseArms(pawn.arms);
      pawn.blink(now);
    }

    // 차례 고리
    if (this.turnId) {
      const p = this.pawns.get(this.turnId);
      this.ring.position.set(p.root.position.x, p.root.position.y + 0.01, p.root.position.z);
      this.ring.scale.setScalar(p.root.scale.x);
      this.ring.material.opacity = 0.65 + 0.3 * Math.sin(now * 4);
    }

    // 카메라
    this.updateGoal();
    const k = 1 - Math.exp(-dt * EASE_RATE);
    this.view.target.lerp(this.goal.target, k);
    this.view.dist += (this.goal.dist - this.view.dist) * k;
    this.view.elev += (this.goal.elev - this.view.elev) * k;
    this.placeCamera(this.camera, this.view.target, this.view.dist, this.view.elev);

    // 메달은 늘 카메라 쪽을 본다
    for (const pawn of this.pawns.values()) pawn.medal.quaternion.copy(this.camera.quaternion);
    if (this.turnId) {
      const { root, hop, medal } = this.pawns.get(this.turnId);
      const size = root.scale.x * medal.scale.x;
      const up = new THREE.Vector3(0, CUP_MEDAL_RADIUS + 0.28 + 0.07 * Math.sin(now * 5), 0.1).multiplyScalar(size);
      this.arrow.quaternion.copy(this.camera.quaternion);
      this.arrow.scale.setScalar(size);
      this.arrow.position.copy(medal.position).add(hop.position).multiplyScalar(root.scale.x).add(root.position).add(up.applyQuaternion(this.camera.quaternion));
    }

    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    for (const pawn of this.pawns.values()) pawn.dispose();
    this.board.dispose();
    this.ring.geometry.dispose();
    this.ring.material.dispose();
    this.arrow.children.forEach((tri) => {
      tri.geometry.dispose();
      tri.material.dispose();
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss(); // "한 판 더"를 할 때마다 그림판이 쌓이지 않게
  }
}
