// 컵 말 하나만 보여 주는 작은 장면. 방 만들기에서 컵을 고를 때 쓴다.
//   CupView: 컵 고르기 창의 큰 그림 (움직이고, 바꿀 때마다 폴짝 뛴다)
//   cupPicture: 참가자 칸에 넣는 작은 그림 한 장 (움직이지 않음)
import * as THREE from 'three';
import { createCupPawn } from './cup.js';
import { addLights } from './light.js';

const HOP = 0.5; // 한 번 뛰는 시간 (초)

function place(camera, { target, dist, elev }) {
  const a = THREE.MathUtils.degToRad(elev);
  camera.position.set(0, target + Math.sin(a) * dist, Math.cos(a) * dist);
  camera.lookAt(0, target, 0);
}

export class CupView {
  constructor(canvas, { quality = 'high' } = {}) {
    this.quality = quality;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.shadowMap.enabled = quality !== 'low';
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(30, 1, 0.5, 60);
    place(this.camera, { target: 1.36, dist: 7.5, elev: 24 });
    addLights(this.scene, { quality, reach: 4 });

    // 잔디색 동그란 받침
    this.pad = new THREE.Mesh(
      new THREE.CylinderGeometry(1.25, 1.25, 0.2, 60).translate(0, -0.1, 0),
      new THREE.MeshLambertMaterial({ color: '#8DC27F' }),
    );
    this.pad.receiveShadow = true;
    this.scene.add(this.pad);

    this.pawn = null;
    this.hopAt = -10;
    this.timer = new THREE.Timer();
    this.renderer.setAnimationLoop((time) => this.tick(time));
  }

  // 색·내용물·사진이 바뀌면 컵을 새로 만들고 한 번 뛴다
  show(player) {
    if (this.pawn) {
      this.scene.remove(this.pawn.root);
      this.pawn.dispose();
      this.hopAt = this.timer.getElapsed();
    }
    this.pawn = createCupPawn(player, this.renderer, this.quality);
    this.scene.add(this.pawn.root);
  }

  setSize(width, height, pixelRatio) {
    if (!width || !height) return;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
  }

  tick(time) {
    this.timer.update(time);
    const now = this.timer.getElapsed();
    const { pawn } = this;
    if (pawn) {
      const t = (now - this.hopAt) / HOP;
      if (t < 1.3) pawn.jump(t, 0.55);
      else pawn.raiseArms(0.03 + 0.03 * Math.sin(now * 2.4));
      pawn.root.rotation.y = -0.3 * Math.sin(now * 0.9); // 손잡이와 옆모습이 보이게 천천히 돌아본다
      pawn.blink(now);
      pawn.medal.rotation.set(0, 0, 0);
      pawn.medal.quaternion.premultiply(pawn.root.quaternion.clone().invert().multiply(this.camera.quaternion));
    }
    this.renderer.render(this.scene, this.camera);
  }

  dispose() {
    this.renderer.setAnimationLoop(null);
    this.pawn?.dispose();
    this.pad.geometry.dispose();
    this.pad.material.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}

const PICTURE = 220; // 그림 한 변 (px)
const pictures = new Map(); // 한 번 그린 컵은 다시 그리지 않는다
let studio = null;

// 그림 주소(data URL)를 돌려준다. 이름표는 빼고 컵만.
export function cupPicture({ color, base, drink, face }) {
  const key = color + drink + face;
  if (!pictures.has(key)) {
    if (!studio) {
      const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(1);
      renderer.setSize(PICTURE, PICTURE, false);
      const scene = new THREE.Scene();
      addLights(scene, { quality: 'low' });
      const camera = new THREE.PerspectiveCamera(30, 1, 0.5, 60);
      place(camera, { target: 1, dist: 4.15, elev: 30 });
      studio = { renderer, scene, camera };
    }
    const { renderer, scene, camera } = studio;
    const pawn = createCupPawn({ name: ' ', color, base, drink, face }, renderer);
    pawn.medal.visible = false;
    pawn.root.rotation.y = -0.25;
    scene.add(pawn.root);
    renderer.render(scene, camera);
    pictures.set(key, renderer.domElement.toDataURL());
    scene.remove(pawn.root);
    pawn.dispose();
  }
  return pictures.get(key);
}

// 방 만들기 화면을 나갈 때 그림 그리던 도구를 정리한다 (그려 둔 그림은 남겨 둔다)
export function closePictures() {
  studio?.renderer.dispose();
  studio?.renderer.forceContextLoss();
  studio = null;
}
