// 산 오르기 맵. 칸 자리와 높이는 src/data/maps/mountain.json에서 가져온다. 산기슭에서 구불구불 올라가 눈 덮인 꼭대기가 골이다:
// 줄과 줄 사이는 바위 절벽, 둘레에는 소나무 숲, 통나무집, 폭포와 시냇물, 텐트, 산양, 구름 바다, 꼭대기의 눈송이.
import * as THREE from 'three';
import {
  GROUND, clamp, lerp, smoothstep, rgb, seeded, hash, noise, roadRects, roadDistance, merge, shade, leaves,
  pineTree, bush, rock, grassTuft, petals, flowerRest, grassTexture, roadTexture, waterShader, createKit, scatter,
} from './mapkit.js';

const WATER = GROUND - 0.1;
const SNOW = 4.5; // 이 높이부터 눈이 덮인다 (길 높이 기준)
const POOL = { x: 11.5, z: 1.4, r: 1.75 }; // 폭포가 떨어지는 못
const LEDGE = { x: 11.1, z: -2.3, r: 1.35, h: 4.3 }; // 폭포가 시작하는 바위턱
const GOATS = [[-8.6, -4.5, 0.6, 0.95], [8.9, -5.4, 2.7, 0.9], [12.9, -3.9, 3.6, 0.8]]; // x, z, 보는 쪽, 크기
const CAMP = { x: -8.5, z: -1.9, r: 1.35, h: 3.85 }; // 텐트를 친 평평한 자리
const STREAM = [[11.5, 1.4], [13.1, 4], [13.4, 7.4], [12.4, 11], [13, 17], [12, 26]];

// ---------- 땅 모양 ----------

// 못과 시냇물 가장자리까지의 거리 (안쪽이면 음수)
function waterDistance(x, z) {
  const wob = (noise(x * 0.9 + 9, z * 0.9) - 0.5) * 0.4;
  let best = Math.hypot(x - POOL.x, z - POOL.z) - POOL.r;
  for (let i = 0; i + 1 < STREAM.length; i++) {
    const [[ax, az], [bx, bz]] = [STREAM[i], STREAM[i + 1]];
    const t = clamp(((x - ax) * (bx - ax) + (z - az) * (bz - az)) / ((bx - ax) ** 2 + (bz - az) ** 2), 0, 1);
    best = Math.min(best, Math.hypot(x - lerp(ax, bx, t), z - lerp(az, bz, t)) - 0.62);
  }
  return best + wob;
}

// 산에서 멀리 떨어진 둘레의 언덕 쪽으로 얼마나 나갔나
const farness = (x, z) => Math.max(Math.abs(x) - 18, -z - 21);

function createLand(map) {
  const rects = roadRects(map);
  const road = roadDistance(rects);
  const [hw, hd] = [map.cellSize[0] / 2 + map.roadMargin, map.cellSize[1] / 2 + map.roadMargin];

  // 가까운 길의 높이. 두 길 사이에서는 가운데에서 가파르게 바뀌어 절벽이 된다
  const trail = (x, z) => {
    let sum = 0;
    let total = 0;
    for (let i = 0; i + 1 < map.cells.length; i++) {
      const [a, b] = [map.cells[i], map.cells[i + 1]];
      const t = clamp(((x - a.x) * (b.x - a.x) + (z - a.z) * (b.z - a.z)) / ((b.x - a.x) ** 2 + (b.z - a.z) ** 2), 0, 1);
      const d = Math.hypot(Math.max(Math.abs(x - lerp(a.x, b.x, t)) - hw, 0), Math.max(Math.abs(z - lerp(a.z, b.z, t)) - hd, 0));
      const w = 1 / (d + 0.07) ** 4;
      sum += w * lerp(a.h, b.h, t);
      total += w;
    }
    return sum / total;
  };

  const pad = (h, x, z, p) => lerp(p.h, h, smoothstep(Math.hypot(x - p.x, z - p.z), p.r, p.r + 0.75));
  const height = (x, z) => {
    const away = road(x, z);
    const free = smoothstep(away, 0.12, 0.6);
    // 절벽 선이 반듯하지 않게 조금 흔들어서 읽는다
    const jag = free * ((noise(x * 1.1 + 40, z * 1.1) - 0.5) * 1 + (noise(x * 3.1 + 9, z * 2.2) - 0.5) * 0.45);
    const out = Math.max(0, away - 0.9);
    const ribs = 0.95 + 0.8 * noise(x * 0.42 + 11, z * 0.42 + 4); // 산줄기: 어떤 쪽은 가파르고 어떤 쪽은 완만하다
    let hill = trail(x, z + jag) - out * ribs * 1.05 + free * (noise(x * 1.3, z * 1.3 + 20) - 0.5) * 0.5;
    // 산 둘레의 들과 멀리 있는 산
    let base = smoothstep(away, 0.15, 1.2) * (noise(x * 0.6, z * 0.6) * 0.4 - 0.05);
    base += smoothstep(farness(x, z), 0, 14) * (1 + 6 * smoothstep(noise(x * 0.13 + 3, z * 0.13 + 7), 0.2, 0.85)) * (1 - 0.8 * smoothstep(z, 2, 14));
    const k = 0.9; // 산과 들이 부드럽게 만나게
    const u = clamp(0.5 + (hill - base) / (2 * k), 0, 1);
    let h = lerp(base, hill, u) + k * u * (1 - u);
    h = lerp(hill, h, smoothstep(away, 0.02, 0.5)); // 길 위는 그대로
    const water = waterDistance(x, z);
    h = lerp(h, 0.04, smoothstep(-water, -1.5, -0.1) * smoothstep(away, 0.05, 0.6));
    h -= smoothstep(-water, -0.25, 0.6) * 0.75;
    h = pad(h, x, z, LEDGE);
    if (away > 0) h = lerp(h, pad(h, x, z, CAMP), smoothstep(away, 0, 0.4));
    return GROUND + h;
  };
  return { rects, road, height };
}

// ---------- 모양 ----------

const snowPine = () =>
  merge([
    { geo: new THREE.CylinderGeometry(0.12, 0.17, 0.9, 8), at: [0, 0.4, 0], color: '#7C583F' },
    ...[[1.25, 0.98, 1.3], [2.05, 0.78, 1.15], [2.8, 0.55, 1.05]].flatMap(([y, r, h]) => [
      { geo: new THREE.ConeGeometry(r, h, 14), at: [0, y, 0], color: shade('#2F7350', '#5FA877', 0.6, 3.3) },
      { geo: new THREE.ConeGeometry(r * 0.72, h * 0.72, 14), at: [0, y + h * 0.17, 0], color: '#F7FBFF' },
    ]),
  ]);

const puff = (blobs) => merge(leaves(blobs, shade('#D5E4F2', '#FFFFFF', -0.5, 0.5), 2));

// 산양: 앞(+x)을 보고 서 있다
function goatParts() {
  const fur = shade('#E9DDC8', '#FFFDF6', 0.3, 1);
  return [
    { geo: new THREE.SphereGeometry(1, 16, 12), at: [0, 0.62, 0], size: [0.42, 0.27, 0.24], color: fur },
    { geo: new THREE.SphereGeometry(1, 14, 10), at: [0.3, 0.74, 0], size: [0.2, 0.25, 0.18], color: fur },
    ...[[0.24, 0.12], [0.24, -0.12], [-0.26, 0.12], [-0.26, -0.12]].flatMap(([x, z]) => [
      { geo: new THREE.CylinderGeometry(0.06, 0.045, 0.46, 8), at: [x, 0.28, z], color: '#E9DDC8' },
      { geo: new THREE.CylinderGeometry(0.05, 0.06, 0.1, 8), at: [x, 0.05, z], color: '#4A3F3A' },
    ]),
    { geo: new THREE.ConeGeometry(0.07, 0.2, 8), at: [-0.44, 0.74, 0], turn: [0, 0, 0.9], color: '#FFFDF6' },
  ];
}
function goatHeadParts() {
  const horn = (s) => ({ geo: new THREE.TorusGeometry(0.17, 0.04, 8, 14, 2.5).rotateZ(0.35), at: [-0.09, 0.14, s * 0.08], turn: [s * 0.25, 0, 0], color: '#8B7357' });
  return [
    { geo: new THREE.SphereGeometry(1, 14, 10), at: [0.05, 0.02, 0], size: [0.2, 0.15, 0.13], color: '#FFFDF6' },
    { geo: new THREE.SphereGeometry(1, 12, 8), at: [0.2, -0.04, 0], size: [0.1, 0.09, 0.09], color: '#F2E2CF' },
    { geo: new THREE.ConeGeometry(0.05, 0.2, 8), at: [0.14, -0.2, 0], turn: [Math.PI, 0, 0], color: '#FFFDF6' },
    ...[-1, 1].flatMap((s) => [
      horn(s),
      { geo: new THREE.SphereGeometry(1, 8, 6), at: [-0.04, 0.02, s * 0.17], size: [0.05, 0.035, 0.1], color: '#E9DDC8' },
      { geo: new THREE.SphereGeometry(0.026, 8, 6), at: [0.15, 0.06, s * 0.1], color: '#2A2320' },
    ]),
  ];
}

function cabinParts() {
  const wood = ['#B5804E', '#A87243'];
  const parts = [{ geo: new THREE.BoxGeometry(2.5, 0.3, 2.1), at: [0, 0.05, 0], color: '#A7A196' }];
  for (let k = 0; k < 6; k++) { // 통나무를 쌓은 벽
    const y = 0.3 + k * 0.22;
    for (const z of [-0.86, 0.86]) parts.push({ geo: new THREE.CylinderGeometry(0.125, 0.125, 2.5, 10), at: [0, y, z], turn: [0, 0, Math.PI / 2], color: wood[k % 2] });
    for (const x of [-1.05, 1.05]) parts.push({ geo: new THREE.CylinderGeometry(0.125, 0.125, 2.1, 10), at: [x, y + 0.04, 0], turn: [Math.PI / 2, 0, 0], color: wood[(k + 1) % 2] });
  }
  const gable = new THREE.Shape([[-0.95, 0], [0.95, 0], [0, 0.95]].map(([x, y]) => new THREE.Vector2(x, y)));
  for (const x of [-1.1, 1.02]) parts.push({ geo: new THREE.ExtrudeGeometry(gable, { depth: 0.08, bevelEnabled: false }).rotateY(Math.PI / 2), at: [x, 1.5, 0], color: '#C08C58' });
  for (const s of [-1, 1]) parts.push({ geo: new THREE.BoxGeometry(2.9, 0.14, 1.62), at: [0, 1.96, s * 0.6], turn: [s * 0.785, 0, 0], color: shade('#B23F2C', '#E06A45', 1.4, 2.5) });
  parts.push(
    { geo: new THREE.BoxGeometry(0.4, 1.1, 0.4), at: [-0.65, 2.45, -0.5], color: '#A7A196' },
    { geo: new THREE.BoxGeometry(0.5, 0.12, 0.5), at: [-0.65, 3.02, -0.5], color: '#8C867C' },
    { geo: new THREE.BoxGeometry(0.56, 0.95, 0.1), at: [-0.5, 0.72, 0.99], color: '#6E4A2F' },
    { geo: new THREE.SphereGeometry(0.04, 8, 6), at: [-0.32, 0.72, 1.06], color: '#FFC93C' },
    { geo: new THREE.BoxGeometry(0.72, 0.6, 0.1), at: [0.5, 0.92, 0.98], color: '#FFF6E0' },
    { geo: new THREE.BoxGeometry(0.58, 0.46, 0.12), at: [0.5, 0.92, 0.99], color: '#FFD873' },
    { geo: new THREE.BoxGeometry(0.06, 0.5, 0.14), at: [0.5, 0.92, 0.99], color: '#FFF6E0' },
  );
  return parts;
}

// ---------- 폭포 ----------

const fallShader = (time) => ({
  uniforms: { uTime: time },
  transparent: true,
  side: THREE.DoubleSide,
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    varying vec2 vUv; // x: 왼쪽 0 ~ 오른쪽 1, y: 흘러내린 길이
    float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
    float noise(vec2 p) {
      vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
    }
    void main() {
      float streak = noise(vec2(vUv.x * 13.0, vUv.y * 0.9 - uTime * 2.6)) * 0.6 + noise(vec2(vUv.x * 27.0 + 5.0, vUv.y * 1.7 - uTime * 3.4)) * 0.4;
      vec3 color = mix(vec3(0.16, 0.56, 0.76), vec3(0.78, 0.93, 0.98), smoothstep(0.3, 0.72, streak));
      float rim = min(vUv.x, 1.0 - vUv.x) + (noise(vec2(vUv.x * 3.0, vUv.y * 2.0 - uTime * 2.0)) - 0.5) * 0.12;
      color = mix(vec3(1.0), color, smoothstep(0.03, 0.14, rim));
      gl_FragColor = vec4(color, smoothstep(0.0, 0.04, rim) * 0.96);
      #include <colorspace_fragment>
    }`,
});

// ---------- 산 만들기 ----------

export function buildMountain(map, cells, renderer, { quality = 'high' } = {}) {
  const low = quality === 'low';
  const land = createLand(map);
  const { group, keep, movers, time, anisotropy, natural, cellTopY, placeCells, plant, placeFlag, finish } = createKit(map, cells, renderer, { quality, height: land.height });
  const rand = seeded(20261221);
  const slope = (x, z) => { // 얼마나 평평한가: 1 평지 ~ 0 벽
    const e = 0.2;
    return 1 / Math.hypot((land.height(x + e, z) - land.height(x - e, z)) / (2 * e), (land.height(x, z + e) - land.height(x, z - e)) / (2 * e), 1);
  };

  // 땅: 산은 촘촘하고 멀리 갈수록 성긴 그물
  {
    const [nx, nz] = low ? [150, 130] : [250, 216];
    const spread = (u, near, far) => Math.sign(u) * (near * Math.abs(u) + far * Math.abs(u) ** 5);
    const g = keep(new THREE.PlaneGeometry(2, 2, nx, nz).rotateX(-Math.PI / 2));
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = spread(p.getX(i), 18, 56);
      const z = spread(p.getZ(i), 15, 46) - 1.5;
      p.setXYZ(i, x, land.height(x, z), z);
      uv.setXY(i, x / 4, (z - p.getY(i) * 1.2) / 4); // 절벽에서도 무늬가 늘어지지 않게 높이만큼 더 나아간다
    }
    g.computeVertexNormals();
    const color = new Float32Array(p.count * 3);
    const [a, b, deep, dry, rockA, rockB, rockC, snow, ice, sand, hills] = ['#93CC68', '#B4DE7C', '#78B85A', '#C3CF8A', '#BCAE9A', '#8F857B', '#DCCFB6', '#FFFFFF', '#D3E4F5', '#DCCBA0', '#8FC27C'].map(rgb);
    snow.multiplyScalar(1.14); // 잔디 결 그림이 곱해져도 하얗게
    ice.multiplyScalar(1.08);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i) - GROUND, p.getZ(i)];
      const flat = g.attributes.normal.getY(i);
      c.copy(a).lerp(b, smoothstep(noise(x * 0.33 + 20, z * 0.33), 0.45, 0.8)).lerp(deep, smoothstep(noise(x * 0.5, z * 0.5 + 40), 0.6, 0.9) * 0.8);
      c.lerp(dry, smoothstep(y, 1.6, 4.2) * 0.85);
      // 바위: 가파른 곳. 높이를 따라 옅은 줄무늬가 있다
      const bands = 0.5 + 0.5 * Math.sin(y * 7 + noise(x * 0.7, z * 0.7) * 4);
      const stone = rockA.clone().lerp(rockB, smoothstep(bands, 0.55, 0.9) * 0.75).lerp(rockC, smoothstep(noise(x * 2.3 + 3, y * 2.3 + z), 0.5, 0.85) * 0.75);
      const away = smoothstep(farness(x, z), -3, 1);
      c.lerp(stone, smoothstep(0.86 + (noise(x * 1.2, z * 1.2 + 60) - 0.5) * 0.12 - flat, 0, 0.1) * (1 - away) * smoothstep(y - GROUND, 0.25, 0.8));
      // 눈: 높은 곳의 덜 가파른 자리부터 쌓인다
      const line = y - SNOW + (noise(x * 0.9 + 80, z * 0.9) - 0.5) * 1.1;
      const cover = smoothstep(line, -0.35, 0.35) * smoothstep(flat + clamp(line * 0.05, 0, 0.14), 0.36, 0.52) * (1 - away);
      c.lerp(ice.clone().lerp(snow, smoothstep(flat, 0.5, 0.85)), cover);
      c.lerp(hills, away * 0.75);
      c.lerp(sand, (1 - smoothstep(waterDistance(x, z), 0.02, 0.35)) * (1 - smoothstep(y, 0.3, 0.8)));
      color.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    const tex = keep(grassTexture('118,122,118'));
    tex.anisotropy = anisotropy;
    const mesh = new THREE.Mesh(g, natural({ map: tex }));
    mesh.receiveShadow = mesh.castShadow = true;
    group.add(mesh);
  }

  // 산길: 땅 모양을 그대로 따라 덮는 얇은 그림
  {
    const [w, d, cz] = [24, 18, -1.1];
    const at = { ...land, rects: land.rects.map((r) => ({ ...r, z: r.z - cz })), road: (x, z) => land.road(x, z + cz) };
    const tex = keep(roadTexture(at, w, d, low ? 50 : 90));
    tex.anisotropy = anisotropy;
    const g = keep(new THREE.PlaneGeometry(w, d, low ? 120 : 200, low ? 90 : 150).rotateX(-Math.PI / 2).translate(0, 0, cz));
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, land.height(p.getX(i), p.getZ(i)) + 0.035);
    const index = [];
    for (let i = 0; i < g.index.count; i += 3) { // 길이 아닌 곳은 그리지 않는다
      const t = [0, 1, 2].map((k) => g.index.getX(i + k));
      if (t.some((k) => land.road(p.getX(k), p.getZ(k)) < 0.3)) index.push(...t);
    }
    g.setIndex(index);
    g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, natural({ vertexColors: false, map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  placeCells(0.25);

  // 소나무: 산기슭과 산 옆구리. 카메라 앞(아래쪽)은 비워서 칸과 말을 가리지 않게 한다
  const cabin = { x: -13.4, z: 3.4 };
  const within = (w, d, cx, cz) => () => [(rand() - 0.5) * w + cx, (rand() - 0.5) * d + cz];
  const tints = ['#FFFFFF', '#F3FFD9', '#E2F5E0', '#FFF6D0'];
  const trees = scatter(low ? 90 : 210, within(70, 48, 0, -6), (x, z) => {
    if (land.road(x, z) < 1.5 || waterDistance(x, z) < 1 || slope(x, z) < 0.62) return false;
    if (z > 5.5 && Math.abs(x) < 12.5) return false;
    if (z > 9 && Math.abs(x) < 20) return false;
    if (z < -10.5 && Math.abs(x) < 21) return false; // 구름 바다가 깔리는 곳
    if (Math.hypot(x - CAMP.x, z - CAMP.z) < 2.2 || Math.hypot(x - LEDGE.x, z - LEDGE.z) < 2) return false;
    if (Math.abs(x - LEDGE.x) < 1.5 && z > LEDGE.z - 1.5 && z < POOL.z) return false; // 폭포
    if (GOATS.some(([gx, gz]) => Math.hypot(x - gx, z - gz - 0.8) < 2)) return false;
    return noise(x * 0.18 + 5, z * 0.18) > (land.height(x, z) > 3 ? 0.42 : 0.26);
  }, 1.45, [cabin, { x: cabin.x + 0.6, z: cabin.z + 1.9 }, { x: cabin.x + 1, z: cabin.z + 3.4 }, { x: cabin.x + 2, z: cabin.z + 0.8 }, { x: cabin.x + 2.4, z: cabin.z + 2.4 }]);
  trees.forEach((t, i) => Object.assign(t, { size: (0.8 + hash(t.z, t.x) * 0.55) * (land.height(t.x, t.z) > 3 ? 0.72 : 1), tint: tints[i % 4], sink: 0.15 }));
  const snowy = trees.filter((t) => land.height(t.x, t.z) - GROUND > SNOW - 1.2);
  plant(pineTree(), natural({}, 0.02), trees.filter((t) => !snowy.includes(t)), { shadow: true });
  plant(snowPine(), natural({}, 0.014), snowy, { shadow: true });

  // 바위: 절벽 아래와 물가
  const rocks = [
    ...scatter(low ? 34 : 80, within(24, 19, 0, -1.5), (x, z) => land.road(x, z) > 0.42 && waterDistance(x, z) > 0.4, 0.8).map((r) => ({ ...r, size: 0.35 + rand() * 0.5 })),
    ...scatter(low ? 14 : 30, within(9, 16, 12, 5), (x, z) => Math.abs(waterDistance(x, z) - 0.12) < 0.14).map((r) => ({ ...r, size: 0.35 + rand() * 0.6 })),
    ...scatter(low ? 10 : 24, within(44, 34, 0, -4), (x, z) => land.road(x, z) > 2 && waterDistance(x, z) > 0.6).map((r) => ({ ...r, size: 0.7 + rand() * 1.2 })),
  ];
  const stony = natural({});
  plant(rock(), stony, rocks.map((r) => ({ ...r, sink: 0.05, tint: land.height(r.x, r.z) - GROUND > SNOW ? '#F2F8FF' : '#F0E6D8' })), { shadow: true });
  plant(rock(), stony, scatter(low ? 60 : 190, within(24, 18, 0, -1.1), (x, z) => Math.abs(land.road(x, z) - 0.06) < 0.09).map((r) => ({ ...r, size: 0.1 + rand() * 0.14 })));

  // 풀숲, 풀잎, 꽃: 눈이 없는 낮은 곳
  const onFall = (x, z) => Math.abs(x - LEDGE.x) < 1.5 && z > LEDGE.z - 1.5 && z < POOL.z;
  const green = (x, z, top = 3.4) => !onFall(x, z) && land.road(x, z) > 0.14 && waterDistance(x, z) > 0.3 && land.height(x, z) - GROUND < top && slope(x, z) > 0.68;
  const bushes = scatter(low ? 24 : 50, within(34, 20, 0, 2), (x, z) => green(x, z, 4.4) && land.road(x, z) > 0.5 && !(z > 8.6 && Math.abs(x) < 9), 1.1, [cabin]);
  plant(bush(low ? 1 : 2), natural({}, 0.05), bushes.map((b) => ({ ...b, size: 0.7 + rand() * 0.55, tint: tints[Math.floor(rand() * 4)], sink: 0.04 })), { shadow: true });
  plant(grassTuft(), natural({ side: THREE.DoubleSide }, 0.22, true), scatter(low ? 600 : 3000, within(36, 24, 0, 2), (x, z) => green(x, z) && noise(x * 0.7 + 30, z * 0.7) + rand() * 0.5 > 0.6).map((b) => ({ ...b, size: 0.7 + rand() * 0.65, tint: tints[Math.floor(rand() * 4)] })));
  const FLOWERS = ['#FFFFFF', '#FF9EBB', '#FFE27A', '#C9A8FF', '#FF8F6B'];
  const flowers = scatter(low ? 100 : 380, within(32, 18, 0, 4), (x, z) => green(x, z, 2.6) && land.road(x, z) > 0.22 && noise(x * 0.9 + 70, z * 0.9) > 0.55, 0.16)
    .map((f) => ({ ...f, size: 0.85 + rand() * 0.55, tint: FLOWERS[Math.floor(noise(f.x * 0.55 + 90, f.z * 0.55) * 4.999)] }));
  plant(petals(), natural({}, 0.16), flowers);
  plant(flowerRest(), natural({}, 0.16), flowers.map(({ tint, ...f }) => f));

  // 못과 시냇물
  {
    const [w, d, cx, cz] = [8, 26, 12.4, 12.2];
    const g = keep(new THREE.PlaneGeometry(w, d, w * 6, d * 5).rotateX(-Math.PI / 2).translate(cx, WATER, cz));
    const p = g.attributes.position;
    g.setAttribute('depth', new THREE.BufferAttribute(Float32Array.from({ length: p.count }, (_, i) => WATER - land.height(p.getX(i), p.getZ(i))), 1));
    group.add(new THREE.Mesh(g, keep(new THREE.ShaderMaterial(waterShader(time)))));
  }

  // 폭포: 바위턱에서 못까지 땅을 따라 늘어뜨린 물줄기
  {
    const wide = 0.62;
    const line = []; // 흐르는 길 [z, y]
    for (let z = LEDGE.z - 0.7; z < POOL.z - 0.4; z += 0.04) {
      const y = Math.max(WATER + 0.02, ...[-wide, 0, wide].map((o) => land.height(LEDGE.x + o, z) + 0.07));
      line.push([z + 0.1, Math.min(y, line.at(-1)?.[1] ?? Infinity)]);
      if (y <= WATER + 0.03) break;
    }
    const across = 10;
    const position = [];
    const uv = [];
    const index = [];
    let run = 0;
    line.forEach(([z, y], j) => {
      if (j) run += Math.hypot(z - line[j - 1][0], y - line[j - 1][1]);
      const spreadOut = wide * (0.82 + 0.4 * (j / line.length));
      for (let i = 0; i <= across; i++) {
        const u = i / across;
        position.push(LEDGE.x + (u * 2 - 1) * spreadOut, y, z + 0.1 * Math.sin(u * Math.PI));
        uv.push(u, run);
        if (j && i) index.push((j - 1) * (across + 1) + i - 1, j * (across + 1) + i - 1, j * (across + 1) + i, (j - 1) * (across + 1) + i - 1, j * (across + 1) + i, (j - 1) * (across + 1) + i);
      }
    });
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    group.add(new THREE.Mesh(g, keep(new THREE.ShaderMaterial(fallShader(time)))));
    // 물보라
    const ball = keep(new THREE.IcosahedronGeometry(1, 2));
    const foam = keep(new THREE.MeshLambertMaterial({ color: '#FFFFFF', emissive: '#CFE6F2', emissiveIntensity: 0.4, transparent: true, opacity: 0.85 }));
    const foot = line.at(-1)[0];
    for (let i = 0; i < 9; i++) {
      const m = new THREE.Mesh(ball, foam);
      group.add(m);
      const x = LEDGE.x + (i / 8 - 0.5) * 1.5;
      movers.push((t) => {
        const s = 0.5 + 0.5 * Math.sin(t * (2.2 + (i % 3) * 0.5) + i * 2.1);
        m.position.set(x, WATER, foot + 0.18 + 0.12 * Math.sin(i * 3));
        m.scale.set(0.2 + 0.12 * s, 0.1 + 0.07 * s, 0.17 + 0.1 * s);
      });
    }
  }

  const put = (parts, mat, x, z, { y, turn = 0, size = 1 } = {}) => {
    const mesh = new THREE.Mesh(keep(merge(parts)), mat);
    mesh.position.set(x, y ?? land.height(x, z), z);
    mesh.rotation.y = turn;
    mesh.scale.setScalar(size);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  // 통나무집과 굴뚝 연기
  {
    const house = put(cabinParts(), stony, cabin.x, cabin.z, { turn: 0.5, size: 1.05 });
    const smoke = keep(new THREE.MeshLambertMaterial({ color: '#FFFFFF', emissive: '#DDE8F2', emissiveIntensity: 0.45, transparent: true, opacity: 0.75, depthWrite: false }));
    const ball = keep(new THREE.IcosahedronGeometry(1, 2));
    const top = new THREE.Vector3(-0.65, 3.1, -0.5).applyEuler(house.rotation).multiplyScalar(1.05).add(house.position);
    for (let i = 0; i < 5; i++) {
      const m = new THREE.Mesh(ball, smoke);
      group.add(m);
      movers.push((t) => {
        const k = (t * 0.16 + i / 5) % 1;
        m.position.set(top.x + k * k * 1.5 + 0.1 * Math.sin(t + i), top.y + k * 2.1, top.z + k * 0.5);
        m.scale.setScalar((0.12 + 0.32 * k) * Math.min(1, (1 - k) * 4));
      });
    }
  }

  // 텐트와 모닥불
  {
    const y = GROUND + CAMP.h;
    const side = new THREE.Shape([[-0.75, 0], [0.75, 0], [0, 1.05]].map(([a, b]) => new THREE.Vector2(a, b)));
    const door = new THREE.Shape([[-0.3, 0], [0.3, 0], [0, 0.8]].map(([a, b]) => new THREE.Vector2(a, b)));
    put([
      { geo: new THREE.ExtrudeGeometry(side, { depth: 1.5, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }), at: [0, 0, -0.75], color: shade('#E8702F', '#FFB04A', 0, 1.1) },
      { geo: new THREE.ShapeGeometry(door), at: [0, 0, 0.805], color: '#5B3A2A' },
      { geo: new THREE.CylinderGeometry(0.03, 0.03, 1.75, 6), at: [0, 1.08, 0], turn: [Math.PI / 2, 0, 0], color: '#FFF6E0' },
    ], stony, CAMP.x - 0.25, CAMP.z - 0.25, { y, turn: 0.35, size: 0.92 });
    const fire = { x: CAMP.x + 0.75, z: CAMP.z + 0.85 };
    put([
      ...[0, 1, 2, 3, 4, 5, 6].map((k) => ({ geo: new THREE.IcosahedronGeometry(0.09, 1), at: [Math.cos(k * 0.9) * 0.25, 0.03, Math.sin(k * 0.9) * 0.25], color: '#9A948A' })),
      ...[0, 1, 2].map((k) => ({ geo: new THREE.CylinderGeometry(0.04, 0.04, 0.42, 6), at: [0, 0.08, 0], turn: [Math.PI / 2, k * 1.05, 0], color: '#7A5238' })),
    ], stony, fire.x, fire.z, { y });
    const flame = [['#FF8A2B', 0.15, 0.4], ['#FFD84D', 0.09, 0.27]].map(([color, r, h]) => {
      const m = new THREE.Mesh(keep(new THREE.ConeGeometry(r, h, 10).translate(0, h / 2, 0)), keep(new THREE.MeshBasicMaterial({ color })));
      m.position.set(fire.x, y + 0.08, fire.z);
      group.add(m);
      return m;
    });
    movers.push((t) => flame.forEach((m, i) => {
      m.scale.set(1 + 0.12 * Math.sin(t * 11 + i), 1 + 0.2 * Math.sin(t * 9 + i * 2) + 0.1 * Math.sin(t * 17), 1);
      m.rotation.z = 0.1 * Math.sin(t * 7 + i);
    }));
  }

  // 산양 세 마리: 가끔 고개를 숙여 풀을 뜯는다
  {
    const body = keep(merge(goatParts()));
    const face = keep(merge(goatHeadParts()));
    GOATS.forEach(([x, z, turn, size], i) => {
      const goat = new THREE.Group();
      const head = new THREE.Mesh(face, stony);
      head.position.set(0.5, 0.98, 0);
      const trunk = new THREE.Mesh(body, stony);
      trunk.castShadow = head.castShadow = true;
      goat.add(trunk, head);
      goat.position.set(x, land.height(x, z) - 0.04, z);
      goat.rotation.y = turn;
      goat.scale.setScalar(size * 1.25);
      group.add(goat);
      movers.push((t) => {
        const k = smoothstep(Math.sin(t * 0.5 + i * 2.2), 0.35, 0.8);
        head.position.set(0.5 + 0.1 * k, 0.98 - 0.5 * k, 0);
        head.rotation.z = -0.7 * k + 0.04 * Math.sin(t * 5 + i) * k;
      });
    });
  }

  // 구름 바다: 산 뒤와 옆에 깔려 천천히 흐른다
  {
    const mat = keep(new THREE.MeshLambertMaterial({ vertexColors: true, emissive: '#BFD3E6', emissiveIntensity: 0.28 }));
    const kinds = [
      [[0, 0, 0, 1], [0.95, -0.1, 0.1, 0.72], [-0.95, -0.12, 0, 0.75], [0.4, 0.38, -0.2, 0.66], [-0.45, 0.32, 0.1, 0.62], [1.6, -0.25, 0, 0.42], [-1.6, -0.25, 0.1, 0.45]],
      [[0, 0, 0, 0.9], [0.85, -0.05, 0, 0.8], [-0.8, -0.15, 0.1, 0.62], [0.35, 0.42, 0, 0.6], [1.55, -0.2, 0.05, 0.5]],
    ].map(puff);
    const spots = [
      [-15, 4.2, -9, 1.3], [-12.5, 3.2, -12.5, 1.7], [-7.5, 3.1, -15, 1.9], [-1.5, 2.9, -17, 2.1], [5, 3.2, -15.5, 1.9], [10.5, 3, -13, 1.8], [15.5, 3.6, -9.5, 1.5],
      [-19, 2.6, -15, 2.4], [-12, 2.2, -20, 2.6], [-4, 2, -22.5, 2.8], [4.5, 2.2, -21.5, 2.6], [12.5, 2.2, -19, 2.6], [19.5, 2.8, -14.5, 2.3], [-16.5, 5.6, -3.5, 0.9], [16.8, 5.4, -4.5, 1],
      [-24, 2.6, -21, 3], [24, 2.6, -21, 3], [0.5, 2, -28, 3.2], [-12, 2, -28, 3.2], [13, 2, -28, 3.2],
    ];
    const meshes = kinds.map((g) => {
      const list = spots.length;
      const mesh = new THREE.InstancedMesh(keep(g), mat, Math.ceil(list / 2));
      mesh.frustumCulled = false;
      group.add(mesh);
      keep(mesh);
      return mesh;
    });
    const m = new THREE.Matrix4();
    movers.push((t) => {
      spots.forEach(([x, y, z, s], i) => {
        m.makeScale(s * 1.15, s * 0.8, s);
        m.setPosition(x + Math.sin(t * 0.07 + i * 1.7) * 0.9, y + Math.sin(t * 0.3 + i) * 0.1, z);
        meshes[i % 2].setMatrixAt(i >> 1, m);
      });
      meshes.forEach((mesh) => (mesh.instanceMatrix.needsUpdate = true));
    });
  }

  // 꼭대기에 흩날리는 눈송이
  if (!low) {
    const count = 220;
    const g = keep(new THREE.BufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [(rand() - 0.5) * 15, rand() * 5.5, (rand() - 0.5) * 8 - 6.4]).flat(), 3));
    const flakes = new THREE.Points(g, keep(new THREE.ShaderMaterial({
      uniforms: { uTime: time },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        uniform float uTime;
        varying float vFade;
        void main() {
          float fall = fract((position.y - uTime * (0.32 + 0.12 * sin(position.x * 9.0))) / 5.5);
          vec3 at = vec3(position.x + 0.35 * sin(uTime * 0.8 + position.z * 4.0), ${(GROUND + 5.4).toFixed(2)} + fall * 5.5, position.z);
          vFade = smoothstep(0.0, 0.12, fall) * smoothstep(1.0, 0.85, fall);
          vec4 mv = viewMatrix * vec4(at, 1.0);
          gl_PointSize = 95.0 / -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying float vFade;
        void main() {
          float r = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(1.0, 1.0, 1.0, smoothstep(0.5, 0.25, r) * 0.9 * vFade);
        }`,
    })));
    flakes.frustumCulled = false;
    group.add(flakes);
  }

  placeFlag();

  // 깃대에서 양옆 말뚝까지 늘어뜨린 알록달록한 가랜드
  {
    const goal = map.cells.at(-1);
    const from = new THREE.Vector3(goal.x - 0.93, cellTopY(map.cells.length - 1) + 2.75, goal.z - 0.58);
    const colors = ['#FF6B5E', '#FFD84D', '#FFFFFF', '#5BB8F0', '#7BCB6B'];
    const tri = new THREE.Shape([[-0.13, 0], [0.13, 0], [0, -0.3]].map(([a, b]) => new THREE.Vector2(a, b)));
    const parts = [];
    for (const [x, z] of [[goal.x - 4.3, goal.z + 0.1], [goal.x + 2.7, goal.z - 1.1]]) {
      const foot = land.height(x, z);
      parts.push({ geo: new THREE.CylinderGeometry(0.05, 0.06, 1.6, 8), at: [x, foot + 0.7, z], color: '#9A6B45' });
      const to = new THREE.Vector3(x, foot + 1.45, z);
      const turn = -Math.atan2(to.z - from.z, to.x - from.x);
      const at = (t) => from.clone().lerp(to, t).add(new THREE.Vector3(0, -0.55 * 4 * t * (1 - t), 0));
      const n = 10;
      for (let k = 0; k < n; k++) {
        const [a, b] = [at(k / n), at((k + 1) / n)];
        const mid = a.clone().lerp(b, 0.5);
        const tilt = Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z));
        parts.push({ geo: new THREE.CylinderGeometry(0.012, 0.012, a.distanceTo(b), 4).rotateZ(Math.PI / 2).rotateZ(tilt).rotateY(turn), at: mid.toArray(), color: '#8A7A66' });
        if (k) parts.push({ geo: new THREE.ShapeGeometry(tri).rotateY(Math.cos(turn) < 0 ? turn + Math.PI : turn), at: mid.toArray(), color: colors[k % 5] });
      }
    }
    const mesh = new THREE.Mesh(keep(merge(parts)), keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide })));
    mesh.castShadow = true;
    group.add(mesh);
  }

  const [cw, cd] = map.cellSize;
  const points = map.cells.flatMap((c, i) => [-1, 1].flatMap((sx) => [-1, 1].map((sz) => new THREE.Vector3(c.x + (sx * cw) / 2, cellTopY(i) + (sz < 0 ? 1.7 : 0), c.z + (sz * cd) / 2))));
  return finish(new THREE.Box3().setFromPoints(points), { points, look: new THREE.Vector3(0, 2.6, -3.5) });
}
