// 홈 화면 오른쪽 장식: 들판 길 한 조각 위에서 컵 말 4개가 차례로 폴짝 뛴다 (시안 design/Home.dc.html).
import * as THREE from 'three';
import { buildBoard } from './board.js';
import { createCupPawn } from './cup.js';
import { addLights } from './light.js';

const ELEV = THREE.MathUtils.degToRad(44);
const TURN = THREE.MathUtils.degToRad(9); // 판을 살짝 비스듬히 놓는다
const CYCLE = 3.2; // 4명이 한 번씩 뛰는 시간 (초)
const HOP = 0.5; // 한 번 뛰는 시간 (초)

// 5칸 줄 2개를 꺾임 칸 1개가 잇는 짧은 길. 장식이라 칸 번호는 없고, 말이 서 있는 칸은 이름도 비운다.
const ROAD = [
  ['start', 0, 0], ['mission', 1, 0], ['forward', 2, 0], ['mission', 3, 0], ['back', 4, 0],
  ['mission', 4, 1],
  ['rest', 4, 2], ['mission', 3, 2], ['forward', 2, 2], ['mission', 1, 2], ['goal', 0, 2],
];
const STANDS = [1, 3, 7, 9];

function homeMap(map) {
  return {
    ...map,
    board: { ...map.board, width: 14.4, depth: 6.9 },
    cells: ROAD.map(([, col, row]) => ({ x: (col - 2) * 2.6, z: (row - 1) * 1.9, h: 0 })),
  };
}

export class HomeScene {
  constructor(canvas, { map, players, quality = 'high' }) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 4 / 3, 0.5, 100);
    addLights(this.scene, { quality, reach: 9 });

    const cells = ROAD.map(([type], i) => ({ type, label: STANDS.includes(i) ? '' : undefined }));
    this.board = buildBoard(homeMap(map), cells, this.renderer, { scenery: false });
    this.table = new THREE.Group();
    this.table.rotation.y = TURN;
    this.table.add(this.board.group);
    this.scene.add(this.table);
    this.pawns = players.map((p, i) => {
      const pawn = createCupPawn(p, this.renderer, quality);
      pawn.root.position.copy(this.board.cellTop(STANDS[i]));
      pawn.root.rotation.y = -TURN; // 말은 화면 앞쪽을 본다
      pawn.fit(0, 0.6);
      pawn.medal.visible = false; // 홈 화면에서는 머리 위 글자(메달)를 보여 주지 않는다 (2026-12-21 승은 요청)
      this.table.add(pawn.root);
      return pawn;
    });

    this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; // 움직임을 줄여 달라고 한 기기에서는 가만히
    this.timer = new THREE.Timer();
    this.renderer.setAnimationLoop((time) => this.tick(time));
  }

  setSize(width, height, pixelRatio) {
    if (!width || !height) return;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    const dist = 23.5 * Math.max(1, 1.38 / this.camera.aspect); // 판이 그림판 가로에 거의 꽉 차게
    this.camera.position.set(0, Math.sin(ELEV) * dist, Math.cos(ELEV) * dist);
    this.camera.lookAt(0, 0.6, 0);
  }

  tick(time) {
    this.timer.update(time);
    const now = this.timer.getElapsed();
    this.pawns.forEach((pawn, i) => {
      const since = now - 0.6 - (i * CYCLE) / this.pawns.length;
      if (!this.still && since > 0) pawn.jump((since % CYCLE) / HOP);
      pawn.blink(now);
      pawn.medal.quaternion.copy(this.camera.quaternion);
    });
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.pawns.forEach((p) => p.dispose());
    this.board.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
