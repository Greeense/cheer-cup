// 3D 컵 말: 눈 달린 컵 + 팔다리. 컵 색과 담긴 내용물(drink)을 사람마다 다르게 할 수 있다.
// 모두 간단한 도형을 코드로 만든다. 움직이지 않는 부분은 한 덩어리로 합쳐서 가볍게 그린다.
// 장면은 root(자리), hop(점프), medal(카메라 쪽으로 돌리기)을 옮기고, 팔 들기·눈 깜빡임·자리에 맞추기(fit)를 부른다.
// 쓰는 곳: 게임(scene.js), 홈 화면 장식(home.js), 컵 고르기(cupView.js)
import * as THREE from 'three';
import { medalTexture } from './textures.js';

export const CUP_RADIUS = 0.56; // 컵 가장 넓은 곳의 반지름
export const CUP_MEDAL_RADIUS = 0.38;
export const CUP_MEDAL_HEIGHT = 2.48; // 메달 가운데 높이 (컵 머리 위에 떠 있음)
const MEDAL_DROP = 0.36; // 한 칸에 여럿이 모이면 메달을 이만큼까지 낮춘다 (뒷줄 컵의 얼굴을 덜 가리게)
const MEDAL_GROW = 0.4; // 맵 전체보기처럼 멀리서 볼 때 메달을 이만큼까지 더 키운다
const HANDLE_TURN = 1.15; // 붐비면 손잡이를 뒤로 돌린다 (옆 컵을 뚫고 나오지 않게)

const CUP_BOTTOM = 0.66; // 컵 바닥 높이
const CUP_HEIGHT = 0.76;
const CURVE = 0.42; // 바닥에서 이 높이까지 둥글고, 그 위는 곧다
const FILL = 0.66; // 내용물이 차 있는 높이 (컵 바닥부터)
const FILL_RADIUS = 0.5;
const LEAN = -0.14; // 머리를 살짝 뒤로 젖혀서, 위에서 내려다봐도 얼굴이 보이게

const CREAM = '#FFF8EC';

// 컵 바깥면 반지름 (h: 컵 바닥부터의 높이)
function cupRadius(h) {
  if (h >= CURVE) return CUP_RADIUS;
  const u = 1 - h / CURVE;
  return 0.24 + (CUP_RADIUS - 0.24) * Math.sqrt(Math.max(0, 1 - u * u));
}

// 도형 하나를 자리에 놓고 색을 칠한다
function part(geo, color, { at = [0, 0, 0], rot = [0, 0, 0], scale = [1, 1, 1] } = {}) {
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot));
  geo.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), q, new THREE.Vector3(...scale)));
  return { geo, color: new THREE.Color(color) };
}

// 색칠한 도형 여러 개를 하나로 합친다 (한 번에 그려서 TV·태블릿에서도 가볍게)
function merge(parts) {
  const pos = [];
  const nor = [];
  const col = [];
  const idx = [];
  for (const { geo, color } of parts) {
    const base = pos.length / 3;
    const p = geo.attributes.position;
    const n = geo.attributes.normal;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      col.push(color.r, color.g, color.b);
    }
    if (geo.index) for (const i of geo.index.array) idx.push(base + i);
    else for (let i = 0; i < p.count; i++) idx.push(base + i);
    geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setIndex(idx);
  return out;
}

const sphere = (r, seg = 20) => new THREE.SphereGeometry(r, seg, Math.round(seg * 0.7));
const disc = (r, seg = 36, start = 0, len = Math.PI * 2) => new THREE.CircleGeometry(r, seg, start, len).rotateX(-Math.PI / 2);
const tint = (color, to, amount) => new THREE.Color(color).lerp(new THREE.Color(to), amount);
const bend = (points) => new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));

// 점들을 부드럽게 잇는 팔다리. thick(t)는 그 자리의 굵기(반지름). t: 0 몸통 쪽 ~ 1 끝
function limb(points, thick, color, seg = 14, round = 16) {
  const curve = bend(points);
  const geo = new THREE.TubeGeometry(curve, seg, 1, round, false);
  const p = geo.attributes.position;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    curve.getPointAt(i / seg, c);
    for (let j = 0; j <= round; j++) {
      const k = i * (round + 1) + j;
      v.fromBufferAttribute(p, k).sub(c).multiplyScalar(thick(i / seg)).add(c);
      p.setXYZ(k, v.x, v.y, v.z);
    }
  }
  return [part(geo, color), ...[0, 1].map((t) => part(sphere(thick(t), 16), color, { at: curve.getPointAt(t).toArray() }))];
}

// 컵 벽에 붙는 것(눈, 볼, 입)의 자리. a: 정면에서 옆으로 돌아간 각도, h: 컵 바닥부터의 높이
function onWall(a, h, out = 0) {
  const slope = (cupRadius(h + 0.01) - cupRadius(h - 0.01)) / 0.02;
  const r = cupRadius(h) + out;
  return { at: [Math.sin(a) * r, h, Math.cos(a) * r], rot: [0, a, 0], tilt: Math.atan(slope) };
}

function cupParts(color) {
  const inner = tint(color, '#FFFFFF', 0.72); // 컵 안쪽은 밝은 도자기 색
  const outer = [new THREE.Vector2(0.001, 0)];
  for (let i = 0; i <= 12; i++) outer.push(new THREE.Vector2(cupRadius((CURVE * i) / 12), (CURVE * i) / 12));
  outer.push(new THREE.Vector2(CUP_RADIUS, CUP_HEIGHT - 0.03));
  const wall = CUP_RADIUS - 0.03;
  return [
    part(new THREE.LatheGeometry(outer, 44), color),
    part(new THREE.TorusGeometry(wall, 0.03, 10, 44), color, { at: [0, CUP_HEIGHT - 0.03, 0], rot: [Math.PI / 2, 0, 0] }),
    part(new THREE.LatheGeometry([new THREE.Vector2(wall - 0.025, CUP_HEIGHT - 0.03), new THREE.Vector2(FILL_RADIUS, FILL - 0.04)], 44), inner),
  ];
}

// 손잡이는 옆 컵을 피해 돌릴 수 있게 따로
function handleParts(color) {
  const ring = new THREE.TorusGeometry(0.2, 0.065, 12, 26, Math.PI * 1.3).rotateZ(-Math.PI * 0.65);
  return [part(ring, color, { at: [CUP_RADIUS + 0.06, 0.43, 0] })];
}

function faceParts(color) {
  const mouth = onWall(0, 0.29, 0.012);
  const list = [
    part(new THREE.CircleGeometry(0.085, 24, Math.PI, Math.PI), '#4A1620', { at: mouth.at, rot: [mouth.tilt, 0, 0] }),
    part(new THREE.CircleGeometry(0.045, 20), '#FF8FA0', { at: [0, mouth.at[1] - 0.05, mouth.at[2] - 0.006], rot: [mouth.tilt, 0, 0], scale: [1, 0.6, 1] }),
  ];
  for (const s of [-1, 1]) {
    const cheek = onWall(s * 0.78, 0.33, 0);
    list.push(part(sphere(1, 16), tint(color, '#FFB3C0', 0.75), { at: cheek.at, rot: cheek.rot, scale: [0.075, 0.05, 0.02] }));
  }
  return list;
}

// 눈은 깜빡일 수 있게 따로. 가운데 높이가 0이 되게 만든다.
const EYE_H = 0.5;
function eyeParts() {
  const list = [];
  for (const s of [-1, 1]) {
    const w = onWall(s * 0.36, EYE_H, 0);
    const a = s * 0.36;
    const off = (dx, dy, out) => {
      const r = cupRadius(EYE_H) + out;
      return [Math.sin(a) * r + Math.cos(a) * dx, dy, Math.cos(a) * r - Math.sin(a) * dx];
    };
    list.push(part(sphere(1, 24), '#FFFFFF', { at: [w.at[0], 0, w.at[2]], rot: w.rot, scale: [0.145, 0.185, 0.05] }));
    list.push(part(sphere(1, 20), '#15171D', { at: off(-s * 0.015, -0.015, 0.036), rot: w.rot, scale: [0.09, 0.12, 0.03] }));
    list.push(part(sphere(1, 12), '#FFFFFF', { at: off(-0.03, 0.04, 0.062), rot: w.rot, scale: [0.032, 0.04, 0.012] }));
    list.push(part(sphere(1, 10), '#FFFFFF', { at: off(0.03, -0.06, 0.06), rot: w.rot, scale: [0.016, 0.02, 0.01] }));
  }
  return list;
}

// 몸통은 아래가 통통한 물방울 모양, 다리는 허벅지에서 발목으로 가늘어지고 무릎이 살짝 휜다
function bodyParts(color, base) {
  const side = bend([[0.001, 0.265, 0], [0.12, 0.28, 0], [0.208, 0.345, 0], [0.228, 0.43, 0], [0.196, 0.54, 0], [0.172, 0.65, 0], [0.165, 0.78, 0]]);
  const torso = side.getSpacedPoints(26).map((p) => new THREE.Vector2(Math.max(0.001, p.x), p.y));
  const list = [part(new THREE.LatheGeometry(torso, 32), color)];
  for (const s of [-1, 1]) {
    list.push(...limb([[s * 0.095, 0.4, 0], [s * 0.135, 0.28, 0.03], [s * 0.15, 0.17, 0.02], [s * 0.155, 0.085, -0.015]], (t) => 0.115 - 0.045 * Math.min(1, t * 1.2), color));
    list.push(part(footGeometry(), base, { at: [s * 0.175, 0, 0.035], rot: [0, s * 0.42, 0] }));
  }
  return list;
}

// 발: 바닥은 납작하고, 뒤꿈치는 좁고, 앞코는 넓고 둥글다 (앞이 +z)
function footGeometry() {
  const geo = sphere(1, 26);
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const wide = 0.1 + 0.028 * z; // 앞으로 갈수록 넓게
    const tall = 0.1 - 0.012 * z;
    p.setXYZ(i, x * wide, 0.052 + (y > 0 ? y * tall : Math.max(y, -0.62) * 0.084), z * 0.175);
  }
  geo.computeVertexNormals();
  return geo;
}

// 팔: 어깨가 원점이고 아래(-y)로 뻗은 모양. 팔꿈치(ELBOW)를 뼈 두 개로 반씩 나눠 접어서, 많이 접어도 찌그러지지 않는다.
const ELBOW = 0.27;
const WRIST = 0.43;
const JOINTS = [ELBOW - 0.035, ELBOW + 0.035]; // 나눠 접는 두 자리
function armGeometry(color, s) {
  const thick = (t) => 0.076 - 0.016 * Math.sin((Math.min(1, t * 1.15) * Math.PI) / 2);
  const geo = merge([
    ...limb([[0, 0, 0], [0, -ELBOW, 0], [0, -WRIST, 0]], thick, color, 24),
    // 벙어리장갑 같은 손: 손바닥과 손가락이 이어진 둥근 덩어리 + 앞을 보는 엄지
    part(sphere(1, 20), color, { at: [0, -WRIST - 0.05, 0.008], scale: [0.09, 0.108, 0.078] }),
    part(new THREE.CapsuleGeometry(0.037, 0.065, 6, 14), color, { at: [-s * 0.062, -WRIST - 0.04, 0.062], rot: [-0.55, 0, -s * 0.6] }),
  ]);
  const p = geo.attributes.position;
  const bones = [];
  const pull = [];
  for (let i = 0; i < p.count; i++) {
    const [a, b] = JOINTS.map((y) => THREE.MathUtils.smoothstep(-p.getY(i), y - 0.06, y + 0.06));
    bones.push(0, 1, 2, 0); // 윗팔, 팔꿈치, 아랫팔
    pull.push(1 - a, a - b, b, 0);
  }
  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(pull, 4));
  return geo;
}

// 팔 자세: 오른쪽(+x) 팔의 윗팔·아랫팔이 뻗는 방향과, 팔을 축으로 돌린 각도. 왼쪽은 좌우만 뒤집는다.
const ARMS_HIPS = [[0.92, -0.38, -0.08], [-0.74, -0.36, 0.5], 0]; // 평소: 양손을 허리에 얹음
const ARMS_UP = [[0.93, 0.1, 0.35], [0.68, 0.68, 0.28], 0.75]; // 번쩍. 엄지가 머리 쪽을 본다
const DOWN = new THREE.Vector3(0, -1, 0);
function armTurns([upper, lower, twist], s) {
  const roll = new THREE.Quaternion().setFromAxisAngle(DOWN, -s * twist);
  const aim = ([x, y, z]) => new THREE.Quaternion().setFromUnitVectors(DOWN, new THREE.Vector3(x * s, y, z).normalize()).multiply(roll);
  const shoulder = aim(upper);
  const half = new THREE.Quaternion().slerp(shoulder.clone().invert().multiply(aim(lower)), 0.5);
  return [shoulder, half, half];
}

// 짤주머니로 짠 것 같은 크림: 위로 갈수록 좁아지고, 골이 비틀려 올라간다
function creamGeometry(radius, height) {
  const around = 60;
  const up = 22;
  const pos = [];
  const idx = [];
  for (let j = 0; j <= up; j++) {
    const t = j / up;
    const bulge = 1 + 0.1 * Math.sin(t * Math.PI * 5);
    const r = radius * Math.pow(1 - t, 0.72) * bulge;
    for (let i = 0; i <= around; i++) {
      const a = (i / around) * Math.PI * 2;
      const rr = r * (1 + 0.13 * Math.cos(6 * a + t * 7));
      pos.push(Math.cos(a) * rr, t * height, Math.sin(a) * rr);
    }
  }
  const row = around + 1;
  for (let j = 0; j < up; j++) {
    for (let i = 0; i < around; i++) {
      const k = j * row + i;
      idx.push(k, k + row, k + 1, k + 1, k + row, k + row + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function heartGeometry(size) {
  const s = new THREE.Shape();
  s.moveTo(0, -0.9);
  s.bezierCurveTo(-1.5, 0.1, -0.9, 1.15, 0, 0.45);
  s.bezierCurveTo(0.9, 1.15, 1.5, 0.1, 0, -0.9);
  return new THREE.ShapeGeometry(s, 14).rotateX(-Math.PI / 2).scale(size, 1, size);
}

// 내용물. 원점은 내용물 윗면의 가운데. 앞쪽(+z)이 화면에서 아래다.
const FILLINGS = {
  coffee: () => [
    part(disc(FILL_RADIUS), '#9A6436'),
    part(disc(FILL_RADIUS * 0.88), '#3F2213', { at: [0, 0.004, 0] }),
    part(new THREE.RingGeometry(0.12, 0.16, 30, 1, 0.4, 4.4).rotateX(-Math.PI / 2), '#9A6436', { at: [0.04, 0.008, 0.02] }),
  ],
  latte: () => [
    part(disc(FILL_RADIUS), '#B98552'),
    part(heartGeometry(0.3), CREAM, { at: [0, 0.006, 0.03] }),
  ],
  cream: () => [
    part(disc(FILL_RADIUS), CREAM),
    part(creamGeometry(0.47, 0.5), CREAM),
    part(sphere(0.095, 18), '#D7263D', { at: [0, 0.5, 0] }),
    part(new THREE.CylinderGeometry(0.012, 0.012, 0.16, 6), '#4E7A2E', { at: [0.03, 0.64, 0], rot: [0, 0, -0.35] }),
  ],
  greentea: () => [
    part(disc(FILL_RADIUS), '#9DBE4B'),
    part(disc(FILL_RADIUS * 0.86), '#B5D166', { at: [0, 0.004, 0] }),
    part(sphere(1, 16), '#2F7D3A', { at: [0.08, 0.03, 0.1], rot: [0, 0.7, 0.12], scale: [0.2, 0.025, 0.09] }),
    part(sphere(1, 16), '#3F9448', { at: [-0.1, 0.035, 0], rot: [0, -0.6, -0.1], scale: [0.17, 0.025, 0.075] }),
  ],
  blacktea: () => {
    const tilt = { rot: [0.16, 0, 0.1] };
    const lift = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...tilt.rot)).setPosition(0.04, 0.07, 0.05);
    const lemon = [
      part(new THREE.CylinderGeometry(0.29, 0.29, 0.06, 36), '#F6C51F'),
      part(disc(0.25), '#FFF6C9', { at: [0, 0.033, 0] }),
    ];
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      lemon.push(part(disc(0.2, 6, a + 0.09, Math.PI / 4 - 0.18), '#FFDD4A', { at: [Math.cos(a + Math.PI / 8) * 0.025, 0.037, -Math.sin(a + Math.PI / 8) * 0.025] }));
    }
    lemon.forEach((x) => x.geo.applyMatrix4(lift));
    return [part(disc(FILL_RADIUS), '#A23C16'), ...lemon];
  },
  orange: () => {
    const list = [part(disc(FILL_RADIUS), '#FF9A1F'), part(disc(FILL_RADIUS * 0.84), '#FFAE3D', { at: [0, 0.004, 0] })];
    // 줄무늬 빨대: 왼쪽 뒤로 기울어짐
    const lean = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.2, 0, 0.42)).setPosition(-0.08, -0.05, -0.06);
    for (let k = 0; k < 8; k++) {
      const s = part(new THREE.CylinderGeometry(0.045, 0.045, 0.1, 14), k % 2 ? '#E5383B' : '#FFFFFF', { at: [0, 0.05 + k * 0.1, 0] });
      s.geo.applyMatrix4(lean);
      list.push(s);
    }
    return list;
  },
  strawberry: () => [
    part(disc(FILL_RADIUS), '#F7A9BC'),
    part(sphere(1, 20), '#E0263F', { at: [0.02, 0.1, 0.05], scale: [0.17, 0.2, 0.17] }),
    ...[0, 1, 2, 3, 4].map((k) => {
      const a = (k / 5) * Math.PI * 2;
      return part(sphere(1, 10), '#3F9448', { at: [0.02 + Math.cos(a) * 0.08, 0.285, 0.05 + Math.sin(a) * 0.08], rot: [0, -a, -0.35], scale: [0.09, 0.016, 0.035] });
    }),
  ],
  cocoa: () => [
    part(disc(FILL_RADIUS), '#8A5536'),
    part(disc(FILL_RADIUS * 0.9), '#5E3320', { at: [0, 0.004, 0] }),
    ...[[-0.17, 0.08, 0.3], [0.15, 0.15, -0.4], [0.03, -0.17, 0.9]].map(([x, z, r]) =>
      part(new THREE.CapsuleGeometry(0.095, 0.05, 5, 16), CREAM, { at: [x, 0.06, z], rot: [Math.PI / 2, 0, r] })),
  ],
};

// player: { name, color, base, photo, drink }. quality가 'low'면 빛 계산이 가벼운 재질을 쓴다.
export function createCupPawn(player, renderer, quality = 'high') {
  const keep = [];
  const own = (x) => (keep.push(x), x);
  const root = new THREE.Group(); // 칸 위 위치 (장면이 옮김)
  const hop = new THREE.Group(); // 점프 높이와 눌림
  root.add(hop);
  const mat = own(
    quality === 'low'
      ? new THREE.MeshLambertMaterial({ vertexColors: true })
      : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0 }),
  );
  const mesh = (geo) => {
    const m = new THREE.Mesh(own(geo), mat);
    m.castShadow = true;
    return m;
  };

  // 머리(컵): 살짝 뒤로 젖힌 자리
  const headAt = new THREE.Matrix4().makeRotationX(LEAN).setPosition(0, CUP_BOTTOM, 0);
  const filling = (FILLINGS[player.drink] ?? FILLINGS.coffee)();
  filling.forEach((x) => x.geo.translate(0, FILL, 0));
  const head = [...cupParts(player.color), ...faceParts(player.color), ...filling];
  head.forEach((x) => x.geo.applyMatrix4(headAt));
  hop.add(mesh(merge([...head, ...bodyParts(player.color, player.base)])));

  const neck = new THREE.Group();
  neck.applyMatrix4(headAt);
  const handle = mesh(merge(handleParts(player.color)));
  neck.add(handle);
  hop.add(neck);

  const eyes = new THREE.Group();
  eyes.position.set(0, EYE_H, 0).applyMatrix4(headAt);
  eyes.rotation.x = LEAN;
  const eyeMesh = mesh(merge(eyeParts()));
  eyeMesh.castShadow = false;
  eyes.add(eyeMesh);
  hop.add(eyes);

  // 팔 두 개: 어깨와 팔꿈치에서 돌린다
  const arms = [1, -1].map((s) => {
    const arm = new THREE.SkinnedMesh(own(armGeometry(player.color, s)), mat);
    arm.castShadow = true;
    arm.frustumCulled = false; // 팔을 들면 처음 잰 크기를 벗어난다
    arm.position.set(s * 0.155, 0.61, 0.02);
    const bones = [new THREE.Bone(), new THREE.Bone(), new THREE.Bone()];
    bones[1].position.y = -JOINTS[0];
    bones[2].position.y = JOINTS[0] - JOINTS[1];
    bones[0].add(bones[1].add(bones[2]));
    bones[0].updateMatrixWorld(true); // 뼈대가 곧게 뻗은 처음 자리를 기억하게
    arm.bind(own(new THREE.Skeleton(bones)), new THREE.Matrix4());
    arm.add(bones[0]);
    hop.add(arm);
    return { bones, rest: armTurns(ARMS_HIPS, s), up: armTurns(ARMS_UP, s) };
  });
  // a: 0 허리에 손 ~ 1 번쩍
  const raiseArms = (a) => arms.forEach(({ bones, rest, up }) => bones.forEach((bone, i) => bone.quaternion.slerpQuaternions(rest[i], up[i], a)));
  raiseArms(0);
  // 가끔 눈을 깜빡인다. now: 장면이 시작한 뒤 흐른 시간(초)
  let nextBlink = null;
  const blink = (now) => {
    nextBlink ??= now + 1 + Math.random() * 4;
    const since = now - nextBlink;
    const shut = since > 0 && since < 0.16 ? Math.sin((since / 0.16) * Math.PI) : 0;
    eyes.scale.y = 1 - 0.92 * shut;
    if (since > 0.16) nextBlink = now + 2 + Math.random() * 4;
  };
  // 제자리에서 폴짝. t: 0 뛰기 시작 ~ 1 착지 ~ 1.25 눌렸다 펴짐
  const jump = (t, height = 0.9) => {
    const up = t > 0 && t < 1 ? 4 * t * (1 - t) : 0;
    const squash = Math.max(0, 1 - Math.abs(t - 1.03) / 0.2) * 0.16;
    hop.position.y = up * height;
    hop.scale.set(1 + squash * 0.5, 1 - squash, 1 + squash * 0.5);
    raiseArms(up);
  };

  // 메달: 사진이나 이름 첫 글자. 컵 머리 위에 떠 있다.
  const medal = new THREE.Group();
  // crowded: 0 혼자 ~ 1 한 칸에 5명 이상, far: 0 가까이 따라가는 화면 ~ 1 맵 전체보기
  const fit = (crowded, far = 0) => {
    const grow = MEDAL_GROW * far * (1 - crowded * 0.7);
    medal.scale.setScalar(1 + grow);
    medal.position.y = CUP_MEDAL_HEIGHT - MEDAL_DROP * crowded + CUP_MEDAL_RADIUS * grow;
    handle.rotation.y = HANDLE_TURN * Math.max(0, (crowded - 0.65) / 0.35);
  };
  fit(0);
  const rimMat = own(new THREE.MeshStandardMaterial({ color: player.base, roughness: 0.5 }));
  const rim = new THREE.Mesh(own(new THREE.CylinderGeometry(CUP_MEDAL_RADIUS, CUP_MEDAL_RADIUS, 0.11, 40).rotateX(Math.PI / 2)), rimMat);
  rim.castShadow = true;
  const face = new THREE.Mesh(
    own(new THREE.CircleGeometry(CUP_MEDAL_RADIUS * 0.91, 40)),
    own(new THREE.MeshBasicMaterial({ map: own(medalTexture(player, renderer)) })),
  );
  face.position.z = 0.058;
  medal.add(rim, face);
  hop.add(medal);

  return { root, hop, medal, raiseArms, blink, jump, fit, dispose: () => keep.forEach((x) => x.dispose()) };
}
