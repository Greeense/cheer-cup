// 3D 컵 말: 눈 달린 컵 + 팔다리. 컵 색과 담긴 내용물(drink)을 사람마다 다르게 할 수 있다.
// 모두 간단한 도형을 코드로 만든다. 움직이지 않는 부분은 한 덩어리로 합쳐서 가볍게 그린다.
// 장면은 root(자리), hop(점프), medal(카메라 쪽으로 돌리기)을 옮기고, 팔 들기·달리기·엉덩이 실룩(wiggle)·눈 깜빡임·자리에 맞추기(fit)를 부른다.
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

// 엉덩이 실룩실룩: 컵 가운데쯤을 축으로 아래(몸통)를 좌우로 흔들고 살짝 비튼다. 다리는 발이 제자리에 있게 반대로 기운다
const WIGGLE_AXIS = 1.0; // 흔드는 축의 높이 (이보다 아래가 크게 움직인다)
const WIGGLE_TILT = 0.15; // 좌우로 기우는 정도
const WIGGLE_TWIST = 0.2; // 좌우로 비트는 정도
const WIGGLE_SPEED = Math.PI * 2 * 1.6; // 1초에 1.6번 왔다 갔다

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
    const c = geo.attributes.color; // 도형이 색을 따로 갖고 있으면 그 색을 쓴다
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i));
      nor.push(n.getX(i), n.getY(i), n.getZ(i));
      if (c) col.push(c.getX(i), c.getY(i), c.getZ(i));
      else col.push(color.r, color.g, color.b);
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

// 몸통은 아래가 통통한 물방울 모양
function bodyParts(color) {
  const side = bend([[0.001, 0.265, 0], [0.12, 0.28, 0], [0.208, 0.345, 0], [0.228, 0.43, 0], [0.196, 0.54, 0], [0.172, 0.65, 0], [0.165, 0.78, 0]]);
  const torso = side.getSpacedPoints(26).map((p) => new THREE.Vector2(Math.max(0.001, p.x), p.y));
  return [part(new THREE.LatheGeometry(torso, 32), color)];
}

// 다리 두 개: 허벅지에서 발목으로 가늘어지고 무릎이 살짝 휜다. 엉덩이(HIP)와 무릎(KNEE)에서 접는다 (오른쪽 +x 기준)
const HIP = [0.095, 0.4, 0];
const KNEE = [0.143, 0.215, 0.026];
function legGeometry(color, base) {
  const bones = [];
  const pull = [];
  const legs = [1, -1].map((s, k) => {
    const geo = merge([
      ...limb([[s * HIP[0], HIP[1], HIP[2]], [s * 0.135, 0.28, 0.03], [s * 0.15, 0.17, 0.02], [s * 0.155, 0.085, -0.015]], (t) => 0.115 - 0.045 * Math.min(1, t * 1.2), color, 20),
      part(footGeometry(), base, { at: [s * 0.175, 0, 0.035], rot: [0, s * 0.42, 0] }),
    ]);
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const shin = THREE.MathUtils.smoothstep(KNEE[1] - p.getY(i), -0.06, 0.06);
      bones.push(k * 2, k * 2 + 1, 0, 0); // 허벅지, 정강이
      pull.push(1 - shin, shin, 0, 0);
    }
    return { geo, color: new THREE.Color(color) };
  });
  const out = merge(legs);
  out.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(bones, 4));
  out.setAttribute('skinWeight', new THREE.Float32BufferAttribute(pull, 4));
  return out;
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
const ARMS_RUN = [[[0.72, -0.4, 0.57], [0.3, 0.35, 0.89], 0.2], [[0.86, -0.3, -0.42], [0.62, -0.62, -0.48], 0.2]]; // 달릴 때 앞으로, 뒤로 흔든 팔
const ARMS_FLAIL = [[[0.95, 0.3, 0.05], [0.72, 0.69, 0.05], 0.6], [[0.88, -0.2, 0.43], [0.72, -0.05, 0.69], 0.4]]; // 뒷걸음질할 때 허우적거리는 팔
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

// 마시멜로우: 짧고 통통한 원통. 모서리는 말랑하게 둥글고 두 끝은 거의 평평하다.
// 흰색끼리 뭉쳐 보이지 않게 옆면은 조금 더 진하고, 끝으로 갈수록 하얘진다.
function marshmallowGeometry(r = 0.14, h = 0.23) {
  const round = 0.042;
  const top = [[0, h / 2], [r * 0.4, h / 2], [r - round - 0.012, h / 2 - 0.002]];
  for (let k = 1; k <= 5; k++) {
    const a = (k / 5) * (Math.PI / 2);
    top.push([r - round + Math.sin(a) * round, h / 2 - round - 0.003 + Math.cos(a) * round]);
  }
  const outline = [...top.map(([x, y]) => [x, -y]), [r + 0.007, 0], ...top.reverse()];
  const g = new THREE.LatheGeometry(outline.map(([x, y]) => new THREE.Vector2(x, y)), 26);
  const side = new THREE.Color('#F2E3D2');
  const end = new THREE.Color('#FFFDF8');
  const p = g.attributes.position;
  const col = [];
  for (let i = 0; i < p.count; i++) {
    const c = side.clone().lerp(end, THREE.MathUtils.smoothstep(Math.abs(p.getY(i)), h / 2 - round * 0.75, h / 2 - round * 0.2));
    col.push(c.r, c.g, c.b);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// 마시멜로우가 녹아 번진 우유 거품: 가장자리가 울퉁불퉁한 납작한 얼룩
function meltGeometry(radius, turn) {
  const g = new THREE.CircleGeometry(radius, 40);
  const p = g.attributes.position;
  for (let i = 1; i < p.count; i++) {
    const a = Math.atan2(p.getY(i), p.getX(i)) + turn;
    const k = 1 + 0.07 * Math.sin(3 * a) + 0.025 * Math.sin(5 * a + 1);
    p.setXY(i, p.getX(i) * k, p.getY(i) * k);
  }
  return g.rotateX(-Math.PI / 2);
}

// 코코아에 띄운 마시멜로우 자리: 서 있는 것, 기운 것, 누운 것을 섞어서 모은다
const MARSHMALLOWS = [
  { at: [-0.18, 0.04, -0.01], rot: [0.14, 0, 0.14] },
  { at: [0.1, 0.055, -0.19], rot: [0.34, 0, -0.24] },
  { at: [0.12, 0.065, 0.14], rot: [1.2, 0, -0.65] },
];

// 딸기: 어깨는 통통하고 끝은 뾰족하다. 꼭지가 위(+y), 끝이 아래(-y). 길이는 1이고 쓸 때 줄인다.
const BERRY = [[0, -0.5], [0.05, -0.485], [0.13, -0.42], [0.22, -0.3], [0.3, -0.15], [0.36, 0.02], [0.385, 0.16], [0.365, 0.29], [0.29, 0.385], [0.17, 0.42], [0.06, 0.4], [0, 0.385]];
const berryCurve = new THREE.SplineCurve(BERRY.map(([x, y]) => new THREE.Vector2(x, y)));

// 씨가 박힌 자리: 꼭지 쪽부터 끝까지 빙글빙글 돌며 고르게
const SEEDS = Array.from({ length: 34 }, (_, i) => {
  const u = 0.13 + 0.64 * Math.sqrt((i + 0.5) / 34);
  return { p: berryCurve.getPoint(u), along: berryCurve.getTangent(u), a: i * 2.39996 };
});

// 딸기 몸: 씨 자리가 살짝 파이고, 꼭지 둘레는 조금 연하다
function berryGeometry() {
  const g = new THREE.LatheGeometry(berryCurve.getPoints(30).map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), 48);
  const seeds = SEEDS.map(({ p, a }) => new THREE.Vector3(Math.sin(a) * p.x, p.y, Math.cos(a) * p.x));
  const red = new THREE.Color('#E01F35');
  const deep = new THREE.Color('#B5122A');
  const pale = new THREE.Color('#F5715F');
  const pos = g.attributes.position;
  const v = new THREE.Vector3();
  const col = [];
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const near = Math.min(...seeds.map((s) => s.distanceTo(v)));
    const pit = 1 - THREE.MathUtils.smoothstep(near, 0.02, 0.075);
    const c = red.clone().lerp(pale, THREE.MathUtils.smoothstep(v.y, 0.3, 0.42) * 0.8).lerp(deep, pit * 0.55);
    v.x *= 1 - pit * 0.05;
    v.z *= 1 - pit * 0.05;
    pos.setXYZ(i, v.x, v.y, v.z);
    col.push(c.r, c.g, c.b);
  }
  g.computeVertexNormals();
  // 한 바퀴 돌아 만나는 곳에 줄이 생기지 않게, 첫 줄과 마지막 줄의 빛 방향을 맞춘다
  const n = g.attributes.normal;
  const row = pos.count / 49;
  for (let j = 0; j < row; j++) {
    const k = pos.count - row + j;
    v.set(n.getX(j) + n.getX(k), n.getY(j) + n.getY(k), n.getZ(j) + n.getZ(k)).normalize();
    n.setXYZ(j, v.x, v.y, v.z);
    n.setXYZ(k, v.x, v.y, v.z);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}

// 꼭지 잎 하나: 바깥쪽 끝이 뾰족하고 딸기 어깨를 따라 내려온다. flick은 끝이 위로 말리는 정도
function sepalGeometry(flick) {
  const g = sphere(1, 12);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const t = (p.getX(i) + 1) / 2;
    p.setXYZ(i, t * 0.43, p.getY(i) * 0.014 - 0.15 * t ** 4 + flick * t ** 3, p.getZ(i) * 0.1 * (1 - t * t * 0.8));
  }
  g.computeVertexNormals();
  return g;
}

// 딸기 한 알: 몸, 씨, 꼭지 잎, 짧은 줄기
function wholeBerry() {
  const up = new THREE.Vector3(0, 1, 0);
  return [
    part(berryGeometry(), '#FFFFFF'),
    ...SEEDS.map(({ p, along, a }) => {
      const s = part(sphere(1, 8), '#FFD66B', { scale: [0.014, 0.026, 0.012] });
      const dir = new THREE.Vector3(Math.sin(a) * along.x, along.y, Math.cos(a) * along.x).normalize();
      s.geo.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, dir)).translate(Math.sin(a) * p.x * 0.985, p.y, Math.cos(a) * p.x * 0.985);
      return s;
    }),
    ...Array.from({ length: 8 }, (_, k) => part(sepalGeometry(k % 2 ? 0 : 0.1), k % 2 ? '#3F9A3F' : '#57B14B', { at: [0, k % 2 ? 0.445 : 0.46, 0], rot: [0, (k / 8) * Math.PI * 2 + 0.2, 0] })),
    part(new THREE.CylinderGeometry(0.022, 0.03, 0.15, 8), '#6FBF56', { at: [0.012, 0.49, 0], rot: [0, 0, -0.16] }),
  ];
}

// 반으로 자른 딸기: 자른 면(+z)에 연한 속이 보인다
function halfBerry() {
  const line = berryCurve.getPoints(30);
  const face = (k, y) => new THREE.ShapeGeometry(new THREE.Shape([...line.map((p) => [p.x, p.y]), ...line.slice(1, -1).reverse().map((p) => [-p.x, p.y])].map(([x, yy]) => new THREE.Vector2(x * k, (yy + y) * k - y))));
  const back = new THREE.LatheGeometry(line.map((p) => new THREE.Vector2(Math.max(0, p.x), p.y)), 24, Math.PI / 2, Math.PI);
  return [
    part(back, '#E01F35'),
    part(face(1, 0), '#E01F35'),
    part(face(0.88, -0.02), '#F8828A', { at: [0, 0, 0.004] }),
    part(face(0.62, -0.06), '#FFC4C0', { at: [0, 0, 0.008] }),
    part(face(0.3, -0.12), '#FFF1EA', { at: [0, 0, 0.012] }),
  ];
}

// 여러 조각으로 된 것을 한꺼번에 줄이고 돌려서 자리에 놓는다
function place(parts, { at, rot, size }) {
  const m = new THREE.Matrix4().compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), new THREE.Vector3(size, size, size));
  parts.forEach((x) => x.geo.applyMatrix4(m));
  return parts;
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
    part(disc(FILL_RADIUS), '#FBC6D2'),
    part(disc(FILL_RADIUS * 0.9), '#F7A9BC', { at: [0, 0.004, 0] }),
    ...place(wholeBerry(), { at: [-0.12, 0.13, -0.02], rot: [-0.8, 0, 0.28], size: 0.52 }),
    ...place(halfBerry(), { at: [0.235, 0.075, 0.09], rot: [-1.28, 0, -0.5], size: 0.36 }),
  ],
  cocoa: () => [
    part(disc(FILL_RADIUS), '#8A5536'),
    part(disc(FILL_RADIUS * 0.9), '#5E3320', { at: [0, 0.004, 0] }),
    ...MARSHMALLOWS.map(({ at: [x, , z] }, i) => part(meltGeometry(0.2, i * 2), '#94603E', { at: [x, 0.008, z] })),
    ...MARSHMALLOWS.map(({ at, rot }) => part(marshmallowGeometry(), '#FFFFFF', { at, rot })),
  ],
};

// player: { name, color, base, photo, drink }. quality가 'low'면 빛 계산이 가벼운 재질을 쓴다.
export function createCupPawn(player, renderer, quality = 'high') {
  const keep = [];
  const own = (x) => (keep.push(x), x);
  const root = new THREE.Group(); // 칸 위 위치 (장면이 옮김)
  const hop = new THREE.Group(); // 점프 높이와 눌림
  const sway = new THREE.Group(); // 엉덩이 실룩실룩 (달리기와 따로 움직인다)
  sway.position.y = WIGGLE_AXIS;
  hop.add(sway);
  const body = new THREE.Group(); // 몸이 보는 쪽과 기울기 (메달은 돌지 않는다)
  body.rotation.order = 'YXZ';
  body.position.y = -WIGGLE_AXIS;
  const bodyAt = body.position.y;
  sway.add(body);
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
  body.add(mesh(merge([...head, ...bodyParts(player.color)])));

  const neck = new THREE.Group();
  neck.applyMatrix4(headAt);
  const handle = mesh(merge(handleParts(player.color)));
  neck.add(handle);
  body.add(neck);

  const eyes = new THREE.Group();
  eyes.position.set(0, EYE_H, 0).applyMatrix4(headAt);
  eyes.rotation.x = LEAN;
  const eyeMesh = mesh(merge(eyeParts()));
  eyeMesh.castShadow = false;
  eyes.add(eyeMesh);
  body.add(eyes);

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
    body.add(arm);
    return { bones, rest: armTurns(ARMS_HIPS, s), up: armTurns(ARMS_UP, s), run: ARMS_RUN.map((a) => armTurns(a, s)), flail: ARMS_FLAIL.map((a) => armTurns(a, s)) };
  });
  // 다리 두 개는 한 덩어리: 뼈만 따로 돌린다
  const legBones = [1, -1].map((s) => {
    const [hip, knee] = [new THREE.Bone(), new THREE.Bone()];
    hip.position.set(s * HIP[0], HIP[1], HIP[2]);
    knee.position.set(s * (KNEE[0] - HIP[0]), KNEE[1] - HIP[1], KNEE[2] - HIP[2]);
    hip.add(knee);
    hip.updateMatrixWorld(true);
    return [hip, knee];
  });
  const legs = new THREE.SkinnedMesh(own(legGeometry(player.color, player.base)), mat);
  legs.castShadow = true;
  legs.frustumCulled = false;
  legs.bind(own(new THREE.Skeleton(legBones.flat())), new THREE.Matrix4());
  legs.add(...legBones.map(([hip]) => hip));
  body.add(legs);

  // a: 0 허리에 손 ~ 1 번쩍
  const raiseArms = (a) => arms.forEach(({ bones, rest, up }) => bones.forEach((bone, i) => bone.quaternion.slerpQuaternions(rest[i], up[i], a)));
  raiseArms(0);
  // 달리기. raiseArms 다음에 부른다. k: 0 서 있음 ~ 1 달림, phase: 두 걸음에 2π (뒷걸음질이면 거꾸로 줄어든다), back: 뒷걸음질, wow: 놀라서 눈이 커진 정도
  let wide = 0;
  const q = new THREE.Quaternion();
  const run = (k, phase, back, wow) => {
    wide = wow;
    body.position.y = bodyAt + 0.1 * k; // 다리를 쭉 뻗은 만큼 몸이 올라간다
    body.rotation.x = k * (back ? -0.13 + 0.05 * Math.sin(phase * 2) : -0.02 + 0.04 * Math.sin(phase * 2));
    body.rotation.z = k * 0.07 * Math.sin(phase); // 뒤뚱뒤뚱
    legBones.forEach(([hip, knee], i) => {
      const p = phase + i * Math.PI;
      hip.rotation.x = -k * (0.95 * Math.sin(p) + (back ? 0.3 : 0.12));
      knee.rotation.x = k * (0.2 + 1.35 * Math.max(0, Math.cos(p + 0.25)));
      hip.scale.setScalar(1 + 0.24 * k); // 위에서 봐도 달리는 다리가 보이게 조금 크게
    });
    arms.forEach((arm, i) => {
      const swing = 0.5 + 0.5 * Math.sin(back ? phase * 1.3 + i * 2.2 : phase + i * Math.PI); // 팔은 같은 쪽 다리와 반대로
      const [a, b] = back ? arm.flail : arm.run;
      arm.bones[0].scale.setScalar(1 + 0.3 * Math.max(0.5 * k, wow)); // 팔도 위에서 잘 보이게 조금 크게
      arm.bones.forEach((bone, j) => bone.quaternion.slerp(q.slerpQuaternions(a[j], b[j], swing), k));
    });
  };
  // 엉덩이 실룩실룩 (차례를 기다릴 때). k: 0 가만히 ~ 1 실룩, now: 장면이 시작한 뒤 흐른 시간(초)
  let wiggled = false;
  const wiggle = (k, now) => {
    if (k < 0.001 && !wiggled) return;
    wiggled = k >= 0.001;
    const s = wiggled ? Math.sin(now * WIGGLE_SPEED) : 0;
    const tilt = k * WIGGLE_TILT * s;
    sway.rotation.z = tilt;
    sway.rotation.y = k * WIGGLE_TWIST * s;
    // 엉덩이가 옆으로 간 만큼 다리를 반대로 기울여서 발은 제자리
    const lean = -Math.asin(Math.min(1, ((WIGGLE_AXIS - HIP[1]) * Math.sin(tilt)) / HIP[1])) - tilt;
    legBones.forEach(([hip]) => (hip.rotation.z = lean));
  };
  // 몸이 보는 쪽 (0이면 화면 앞)
  const face = (angle) => (body.rotation.y = angle);
  // 가끔 눈을 깜빡인다. now: 장면이 시작한 뒤 흐른 시간(초)
  let nextBlink = null;
  const blink = (now) => {
    nextBlink ??= now + 1 + Math.random() * 4;
    const since = now - nextBlink;
    const shut = since > 0 && since < 0.16 ? Math.sin((since / 0.16) * Math.PI) : 0;
    eyes.scale.set(1 + 0.05 * wide, (1 + 0.16 * wide) * (1 - 0.92 * shut), 1 + 0.05 * wide);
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
  const front = new THREE.Mesh(
    own(new THREE.CircleGeometry(CUP_MEDAL_RADIUS * 0.91, 40)),
    own(new THREE.MeshBasicMaterial({ map: own(medalTexture(player, renderer)) })),
  );
  front.position.z = 0.058;
  medal.add(rim, front);
  hop.add(medal);

  return { root, hop, medal, raiseArms, run, wiggle, face, blink, jump, fit, dispose: () => keep.forEach((x) => x.dispose()) };
}
