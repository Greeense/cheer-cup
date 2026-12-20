// 판 모양 보드: 잔디 판, 모래색 길, 두께 있는 칸, 골 깃발, 풀숲·나무 장식.
// 홈 화면 장식이 쓴다. 게임 화면의 들판 길 맵은 meadow.js에 있다.
// 칸 위치·높이·색은 맵 정보(src/data/maps/*.json)에서 가져온다.
// scenery가 false면 판 밖의 들판과 나무를 그리지 않는다 (홈 화면 장식처럼 판만 보여 줄 때).
import * as THREE from 'three';
import { CELL_LOOK } from './looks.js';
import { cellTexture } from './textures.js';

function roundedShape(w, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -d / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r);
  s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d);
  s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// 둥근 모서리 판 (바닥 y=0, 윗면 y=thick). 재질 0: 윗면·바닥, 재질 1: 옆면
export function slabGeometry(w, d, thick, r) {
  const g = new THREE.ExtrudeGeometry(roundedShape(w, d, Math.min(r, w / 2, d / 2)), {
    depth: thick,
    bevelEnabled: false,
    curveSegments: 6,
  });
  g.rotateX(-Math.PI / 2);
  return g;
}

const lambert = (color) => new THREE.MeshLambertMaterial({ color });

// 같은 결과가 나오는 난수 (장식이 새로고침마다 바뀌지 않게)
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function buildBoard(map, cells, renderer, { scenery = true } = {}) {
  const group = new THREE.Group();
  const [cw, cd] = map.cellSize;
  const B = map.board;
  const roadTop = B.thickness + 0.06;
  const cellBase = (i) => roadTop + (map.cells[i].h || 0);
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);

  // 멀리 보이는 들판
  const ground = new THREE.Mesh(keep(new THREE.PlaneGeometry(400, 400)), keep(lambert(map.ground)));
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  if (scenery) group.add(ground);

  // 잔디 판
  const slab = new THREE.Mesh(keep(slabGeometry(B.width, B.depth, B.thickness, B.radius)), [keep(lambert(B.top)), keep(lambert(B.side))]);
  slab.receiveShadow = true;
  slab.castShadow = true;
  group.add(slab);

  // 길: 칸마다 받침 + 이웃 칸을 잇는 띠 (시안: 칸보다 사방 10px 넓은 모래색 길)
  const m = map.roadMargin;
  const roadMats = [keep(lambert(map.road.color)), keep(lambert(map.road.side))];
  const roadRects = [];
  const padGeo = keep(slabGeometry(cw + 2 * m, cd + 2 * m, 0.06, 0.45));
  map.cells.forEach((c, i) => {
    const pad = new THREE.Mesh(padGeo, roadMats);
    pad.position.set(c.x, B.thickness + (c.h || 0), c.z);
    pad.receiveShadow = true;
    group.add(pad);
    roadRects.push({ x: c.x, z: c.z, w: cw + 2 * m, d: cd + 2 * m });
    const n = map.cells[i + 1];
    if (!n) return;
    const dx = n.x - c.x;
    const dz = n.z - c.z;
    const alongX = Math.abs(dx) >= Math.abs(dz);
    const len = Math.hypot(dx, dz);
    const width = (alongX ? cd : cw) + 2 * m;
    const strip = new THREE.Mesh(keep(slabGeometry(alongX ? len : width, alongX ? width : len, 0.06, 0.05)), roadMats);
    strip.position.set((c.x + n.x) / 2, B.thickness + ((c.h || 0) + (n.h || 0)) / 2, (c.z + n.z) / 2);
    strip.receiveShadow = true;
    group.add(strip);
    roadRects.push({ x: strip.position.x, z: strip.position.z, w: alongX ? len : width, d: alongX ? width : len });
  });

  // 칸: 두께 있는 둥근 판 + 윗면 그림(테두리, 번호, 이름)
  const cellGeo = keep(slabGeometry(cw, cd, map.cellThickness, 0.3));
  const topGeo = keep(new THREE.PlaneGeometry(cw, cd));
  topGeo.rotateX(-Math.PI / 2);
  const sideMats = {};
  cells.forEach((cell, i) => {
    const c = map.cells[i];
    const lk = CELL_LOOK[cell.type];
    sideMats[cell.type] ??= [keep(lambert(lk.bg)), keep(lambert(lk.side))];
    const mesh = new THREE.Mesh(cellGeo, sideMats[cell.type]);
    mesh.position.set(c.x, cellBase(i), c.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    group.add(mesh);
    const tex = keep(cellTexture(cell, map.cellSize, renderer));
    const top = new THREE.Mesh(topGeo, keep(new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.5 })));
    top.position.set(c.x, cellBase(i) + map.cellThickness + 0.004, c.z);
    top.receiveShadow = true;
    group.add(top);
  });

  // 골 깃발
  const goal = map.cells[map.cells.length - 1];
  const flag = new THREE.Group();
  const pole = new THREE.Mesh(keep(new THREE.CylinderGeometry(0.06, 0.06, 2.6, 10)), keep(lambert('#F4F1EA')));
  pole.position.y = 1.3;
  pole.castShadow = true;
  const cloth = new THREE.Shape();
  cloth.moveTo(0, 0);
  cloth.lineTo(1.2, -0.42);
  cloth.lineTo(0, -0.84);
  cloth.closePath();
  const clothMesh = new THREE.Mesh(keep(new THREE.ShapeGeometry(cloth)), keep(new THREE.MeshLambertMaterial({ color: map.goalFlag, side: THREE.DoubleSide })));
  clothMesh.position.set(0.04, 2.55, 0);
  clothMesh.castShadow = true;
  flag.add(pole, clothMesh);
  flag.position.set(goal.x - cw / 2 + 0.25, cellBase(map.cells.length - 1) + map.cellThickness, goal.z - cd / 2 + 0.25);
  group.add(flag);

  // 장식: 잔디 판 위 풀숲·꽃 (길과 겹치지 않게), 판 밖 들판의 나무
  const rand = seeded(20261215);
  const onRoad = (x, z, pad) => roadRects.some((r) => Math.abs(x - r.x) < r.w / 2 + pad && Math.abs(z - r.z) < r.d / 2 + pad);
  const bushGeo = keep(new THREE.IcosahedronGeometry(0.34, 0));
  const bushMats = ['#5E9A50', '#6FAE5F', '#4F8A45'].map((c) => keep(lambert(c)));
  const flowerGeo = keep(new THREE.SphereGeometry(0.09, 8, 6));
  const flowerMats = ['#FFFFFF', '#FFD84D', '#F49AB8'].map((c) => keep(lambert(c)));
  let bushes = 0;
  for (let tries = 0; tries < 900 && bushes < 34; tries++) {
    const x = (rand() - 0.5) * (B.width - 1.2);
    const z = (rand() - 0.5) * (B.depth - 1.2);
    if (onRoad(x, z, 0.35)) continue;
    const big = rand() < 0.5;
    const mesh = new THREE.Mesh(big ? bushGeo : flowerGeo, big ? bushMats[bushes % 3] : flowerMats[bushes % 3]);
    const s = big ? 0.7 + rand() * 0.6 : 1;
    mesh.scale.set(s, s * 0.8, s);
    mesh.position.set(x, B.thickness + (big ? 0.18 * s : 0.08), z);
    mesh.rotation.y = rand() * Math.PI;
    mesh.castShadow = big;
    group.add(mesh);
    bushes++;
  }
  const trunkGeo = keep(new THREE.CylinderGeometry(0.16, 0.22, 1.2, 7));
  trunkGeo.translate(0, 0.6, 0);
  const crownGeo = keep(new THREE.ConeGeometry(1, 2.4, 7));
  crownGeo.translate(0, 2.2, 0);
  const TREES = 70;
  const trunks = new THREE.InstancedMesh(trunkGeo, keep(lambert('#8A6440')), TREES);
  const crowns = new THREE.InstancedMesh(crownGeo, keep(lambert('#4E8F4A')), TREES);
  // 판 밖 나무는 그림자 범위 밖이라 그림자를 만들지 않는다 (가볍게, 그림자가 잘리지 않게)
  const mtx = new THREE.Matrix4();
  const q = new THREE.Quaternion();
  let placed = 0;
  for (let tries = 0; tries < 2000 && placed < TREES; tries++) {
    const x = (rand() - 0.5) * 70;
    const z = (rand() - 0.5) * 56 - 6;
    if (Math.abs(x) < B.width / 2 + 1.6 && Math.abs(z) < B.depth / 2 + 1.6) continue;
    if (z > B.depth / 2 + 1.6 && Math.abs(x) < B.width / 2 + 4) continue; // 카메라 앞을 가리지 않게
    const s = 0.7 + rand() * 0.7;
    q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), rand() * Math.PI);
    mtx.compose(new THREE.Vector3(x, 0, z), q, new THREE.Vector3(s, s, s));
    trunks.setMatrixAt(placed, mtx);
    crowns.setMatrixAt(placed, mtx);
    placed++;
  }
  trunks.count = crowns.count = placed;
  if (scenery) group.add(trunks, crowns);

  // 칸 윗면 가운데 (말이 서는 곳)
  const cellTop = (i) => new THREE.Vector3(map.cells[i].x, cellBase(i) + map.cellThickness, map.cells[i].z);
  // 맵 전체보기에서 다 보여야 하는 범위
  const bounds = new THREE.Box3(
    new THREE.Vector3(-B.width / 2, 0, -B.depth / 2),
    new THREE.Vector3(B.width / 2, B.thickness + 2.2, B.depth / 2),
  );
  const dispose = () => disposables.forEach((d) => d.dispose());
  return { group, cellTop, bounds, dispose };
}
