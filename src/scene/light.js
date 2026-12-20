// 해와 하늘빛. 홈 화면과 컵 고르기 창이 쓴다. 게임 화면의 햇빛은 meadow.js에 있다.
import * as THREE from 'three';

// reach: 그림자가 생기는 범위 (가운데에서 사방으로)
export function addLights(scene, { quality = 'high', reach = 15 } = {}) {
  scene.add(new THREE.HemisphereLight('#FFFFFF', '#7FA36F', 1.6));
  const sun = new THREE.DirectionalLight('#FFFFFF', 2.2);
  sun.position.set(-9, 22, 14);
  sun.castShadow = quality !== 'low';
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 70 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  scene.add(sun);
}
