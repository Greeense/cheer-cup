// 맵들이 같이 쓰는 도구: 나무·풀·꽃·바위 모양, 땅과 길 그림, 물, 칸 놓기, 골 깃발, 햇빛.
// 맵마다 다른 것(땅 모양, 무엇을 어디에 둘지)은 meadow.js(들판 길), mountain.js(산 오르기), fantasy.js(판타지 지도)에 있다.
// 그림 파일이나 3D 파일 없이 모두 코드로 만든다.
import * as THREE from 'three';
import { CELL_LOOK } from './looks.js';
import { cellTexture } from './textures.js';

export const GROUND = 0.6; // 길이 시작하는 높이 (칸 높이 h가 0인 곳)
const WIND = new THREE.Vector2(0.9, 0.35); // 바람이 부는 쪽 (구름 그림자도 이쪽으로 간다)

export const { clamp, lerp, smoothstep } = THREE.MathUtils;
export const rgb = (c) => new THREE.Color(c);

// 같은 결과가 나오는 난수 (새로고침해도 나무 자리가 그대로이게)
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 부드럽게 이어지는 울퉁불퉁함 (0~1). period를 주면 그 크기마다 되풀이된다
export function hash(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}
export function noise(x, z, period = 0) {
  const wrap = (n) => (period ? ((n % period) + period) % period : n);
  const xi = Math.floor(x);
  const zi = Math.floor(z);
  const u = smoothstep(x - xi, 0, 1);
  const v = smoothstep(z - zi, 0, 1);
  const at = (i, k) => hash(wrap(xi + i), wrap(zi + k));
  return lerp(lerp(at(0, 0), at(1, 0), u), lerp(at(0, 1), at(1, 1), u), v);
}
// 길을 이루는 네모들: 칸마다 하나, 이웃한 칸을 잇는 띠 하나
export function roadRects(map) {
  const [cw, cd] = map.cellSize;
  const m = map.roadMargin;
  const rects = [];
  map.cells.forEach((c, i) => {
    rects.push({ x: c.x, z: c.z, w: cw + 2 * m, d: cd + 2 * m });
    const n = map.cells[i + 1];
    if (!n) return;
    const along = Math.abs(n.x - c.x) >= Math.abs(n.z - c.z);
    const len = Math.hypot(n.x - c.x, n.z - c.z);
    rects.push({ x: (c.x + n.x) / 2, z: (c.z + n.z) / 2, w: along ? len : cw + 2 * m, d: along ? cd + 2 * m : len });
  });
  return rects;
}

// 길 가장자리까지의 거리 (길 위면 음수)
export const roadDistance = (rects) => (x, z) => {
  let best = Infinity;
  for (const r of rects) {
    const dx = Math.abs(x - r.x) - r.w / 2;
    const dz = Math.abs(z - r.z) - r.d / 2;
    best = Math.min(best, Math.hypot(Math.max(dx, 0), Math.max(dz, 0)) + Math.min(Math.max(dx, dz), 0));
  }
  return best;
};

// ---------- 여러 모양을 한 덩어리로 ----------

// parts: [{ geo, color(색 또는 (x, y, z) → 색), at, size, turn }] → 점마다 색이 있는 모양 하나
export function merge(parts) {
  const position = [];
  const normal = [];
  const color = [];
  const m = new THREE.Matrix4();
  const v = new THREE.Vector3();
  const n3 = new THREE.Matrix3();
  for (const { geo, color: paint, at = [0, 0, 0], size = 1, turn = [0, 0, 0] } of parts) {
    const g = geo.index ? geo.toNonIndexed() : geo;
    const s = Array.isArray(size) ? size : [size, size, size];
    m.compose(new THREE.Vector3(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...turn)), new THREE.Vector3(...s));
    n3.getNormalMatrix(m);
    const flat = typeof paint === 'function' ? null : rgb(paint);
    for (let i = 0; i < g.attributes.position.count; i++) {
      v.fromBufferAttribute(g.attributes.position, i).applyMatrix4(m);
      position.push(v.x, v.y, v.z);
      const c = flat ?? paint(v.x, v.y, v.z);
      color.push(c.r, c.g, c.b);
      v.fromBufferAttribute(g.attributes.normal, i).applyMatrix3(n3).normalize();
      normal.push(v.x, v.y, v.z);
    }
    if (g !== geo) g.dispose();
    geo.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  return out;
}

// 아래는 어둡고 위는 밝은 색 (햇빛을 받은 잎처럼)
export function shade(low, high, from, to) {
  const a = rgb(low);
  const b = rgb(high);
  return (x, y, z) => a.clone().lerp(b, clamp((y - from) / (to - from) + (noise(x * 5, z * 5 + y * 4) - 0.5) * 0.35, 0, 1));
}

// 몽글몽글한 잎 덩어리들: [x, y, z, 크기]
export const leaves = (blobs, paint, detail) =>
  blobs.map(([x, y, z, r]) => ({ geo: new THREE.IcosahedronGeometry(1, detail), at: [x, y, z], size: [r, r * 0.9, r], color: paint }));

export const roundTree = (detail) =>
  merge([
    { geo: new THREE.CylinderGeometry(0.13, 0.2, 1.3, 8), at: [0, 0.6, 0], color: '#8A6246' },
    ...leaves([[0, 1.95, 0, 0.95], [0.6, 1.6, 0.25, 0.66], [-0.62, 1.66, 0.1, 0.68], [0.05, 1.5, 0.6, 0.6], [0.1, 1.7, -0.6, 0.66], [-0.15, 2.6, 0.05, 0.66]], shade('#4B9048', '#A5DB6C', 1.0, 2.9), detail),
  ]);
export const pineTree = () =>
  merge([
    { geo: new THREE.CylinderGeometry(0.12, 0.17, 0.9, 8), at: [0, 0.4, 0], color: '#7C583F' },
    ...[[1.25, 0.98, 1.3], [2.05, 0.78, 1.15], [2.8, 0.55, 1.05]].map(([y, r, h]) => ({ geo: new THREE.ConeGeometry(r, h, 14), at: [0, y, 0], color: shade('#2F7350', '#6DBA6A', 0.6, 3.3) })),
  ]);
export const bush = (detail) => merge(leaves([[0, 0.2, 0, 0.36], [0.3, 0.15, 0.08, 0.26], [-0.28, 0.14, 0.06, 0.25]], shade('#4F9648', '#9AD468', 0, 0.5), detail));
export const rock = () => merge([{ geo: new THREE.IcosahedronGeometry(0.4, 1), size: [1, 0.65, 0.85], color: shade('#8F938C', '#D3D5CB', -0.15, 0.3) }]);

// 풀 한 포기: 휘어진 잎 5장. 법선을 위로 세워서 땅과 같은 빛을 받게 한다
export function grassTuft() {
  const rand = seeded(7);
  const position = [];
  const color = [];
  const low = rgb('#6BB052');
  const high = rgb('#C3E583');
  for (let b = 0; b < 5; b++) {
    const a = (b / 5) * Math.PI * 2 + rand();
    const lean = 0.1 + rand() * 0.12;
    const tall = 0.26 + rand() * 0.16;
    const [dx, dz] = [Math.cos(a), Math.sin(a)];
    const p = (t, side) => {
      const w = 0.03 * (1 - t * 0.85) * side;
      return [dx * (0.04 + lean * t * t) - dz * w, tall * t, dz * (0.04 + lean * t * t) + dx * w];
    };
    const tris = [[0, -1], [0, 1], [0.55, 1], [0, -1], [0.55, 1], [0.55, -1], [0.55, -1], [0.55, 1], [1, 0]];
    for (const [t, side] of tris) {
      position.push(...p(t, side));
      const c = low.clone().lerp(high, t);
      color.push(c.r, c.g, c.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  return g;
}

// 꽃: 줄기는 초록, 꽃잎은 흰색으로 두고 심을 때 색을 곱한다
export const petals = () =>
  merge(Array.from({ length: 5 }, (_, i) => {
    const a = (i / 5) * Math.PI * 2;
    return { geo: new THREE.SphereGeometry(1, 6, 3), at: [Math.cos(a) * 0.075, 0.25, Math.sin(a) * 0.075], size: [0.062, 0.025, 0.062], color: '#FFFFFF' };
  }));
export const flowerRest = () =>
  merge([
    { geo: new THREE.CylinderGeometry(0.011, 0.014, 0.25, 4), at: [0, 0.125, 0], color: '#5BA149' },
    { geo: new THREE.SphereGeometry(0.042, 6, 4), at: [0, 0.265, 0], color: '#FFC93C' },
  ]);

// ---------- 캔버스로 그리는 무늬 ----------

export function paintTexture(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// 잔디 결: 거의 흰 바탕에 짧은 풀잎 자국. 땅 색에 곱해진다
export function grassTexture(mark = '120,150,90') {
  const S = 512;
  const rand = seeded(11);
  const t = paintTexture(S, S, (ctx) => {
    ctx.fillStyle = '#F2F2F2';
    ctx.fillRect(0, 0, S, S);
    ctx.lineCap = 'round';
    for (let i = 0; i < 2600; i++) {
      const [x, y, len] = [rand() * S, rand() * S, 5 + rand() * 11];
      ctx.strokeStyle = rand() < 0.5 ? 'rgba(255,255,255,0.55)' : `rgba(${mark},0.16)`;
      ctx.lineWidth = 1.5 + rand() * 1.5;
      for (const ox of [0, S]) for (const oy of [0, S]) { // 가장자리가 이어지게
        ctx.beginPath();
        ctx.moveTo(x - ox, y - oy);
        ctx.lineTo(x - ox + (rand() - 0.5) * 4, y - oy - len);
        ctx.stroke();
      }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// 흙길: 칸 둘레를 따라 가장자리가 삐뚤빼뚤한 모래색 길
export function roadTexture(land, width, depth, px) {
  const rand = seeded(5);
  const X = (x) => (x + width / 2) * px;
  const Z = (z) => (z + depth / 2) * px;
  return paintTexture(Math.round(width * px), Math.round(depth * px), (ctx) => {
    const { width: W, height: H } = ctx.canvas;
    const spots = []; // 길 가장자리를 따라 찍는 자리
    for (let x = -width / 2; x < width / 2; x += 0.07) for (let z = -depth / 2; z < depth / 2; z += 0.07) if (Math.abs(land.road(x, z)) < 0.05) spots.push([x, z, rand()]);
    const layer = (grow, color, dot) => {
      ctx.fillStyle = color;
      for (const r of land.rects) {
        ctx.beginPath();
        ctx.roundRect(X(r.x - r.w / 2 - grow), Z(r.z - r.d / 2 - grow), (r.w + 2 * grow) * px, (r.d + 2 * grow) * px, 0.45 * px);
        ctx.fill();
      }
      ctx.beginPath();
      for (const [x, z, k] of spots) {
        const R = Math.max(0.01, dot * (0.4 + k * 1.2) + grow) * px;
        ctx.moveTo(X(x) + R, Z(z));
        ctx.arc(X(x), Z(z), R, 0, 7);
      }
      ctx.fill();
    };
    layer(0.04, '#C9AE78', 0.11); // 테두리 (조금 진한 흙)
    layer(-0.06, '#EEDCAE', 0.09);
    ctx.globalCompositeOperation = 'source-atop'; // 여기부터는 길 위에만
    for (let i = 0; i < 700; i++) {
      ctx.fillStyle = rand() < 0.5 ? 'rgba(255,246,215,0.35)' : 'rgba(190,155,95,0.16)';
      ctx.beginPath();
      ctx.ellipse(rand() * W, rand() * H, (0.12 + rand() * 0.35) * px, (0.05 + rand() * 0.12) * px, 0, 0, 7);
      ctx.fill();
    }
    for (let i = 0; i < 5200; i++) {
      ctx.fillStyle = rand() < 0.6 ? 'rgba(160,125,75,0.4)' : 'rgba(255,250,230,0.8)';
      ctx.beginPath();
      ctx.arc(rand() * W, rand() * H, (0.008 + rand() * 0.02) * px, 0, 7);
      ctx.fill();
    }
  });
}

// 구름 그림자 무늬: 상하좌우로 이어지는 뿌연 얼룩
export function cloudTexture() {
  const S = 128;
  const data = new Uint8Array(S * S * 4);
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const n = noise((x / S) * 4, (y / S) * 4, 4) * 0.65 + noise((x / S) * 8, (y / S) * 8, 8) * 0.35;
      data.fill(Math.round(smoothstep(n, 0.5, 0.68) * 255), (y * S + x) * 4, (y * S + x) * 4 + 4);
    }
  }
  const t = new THREE.DataTexture(data, S, S);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}

// ---------- 물 ----------

// near, deep: 얕은 물과 깊은 물 색, clear: 얼마나 비치지 않는가
export const waterShader = (time, { near = [0.36, 0.76, 0.78], deep = [0.06, 0.4, 0.6], clear = 0.93 } = {}) => ({
  uniforms: { uTime: time, uNear: { value: near }, uDeep: { value: deep }, uClear: { value: clear } },
  transparent: true,
  vertexShader: /* glsl */ `
    attribute float depth;
    varying float vDepth;
    varying vec2 vAt;
    void main() {
      vDepth = depth;
      vAt = position.xz;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }`,
  fragmentShader: /* glsl */ `
    uniform float uTime;
    uniform vec3 uNear;
    uniform vec3 uDeep;
    uniform float uClear;
    varying float vDepth;
    varying vec2 vAt;
    // 햇빛이 물에 어른거리는 그물 무늬
    float net(vec2 p) {
      float v = 0.0;
      for (int i = 0; i < 3; i++) {
        p = mat2(0.8, -0.6, 0.6, 0.8) * p * 1.25;
        v += abs(sin(p.x + uTime * 0.55 + sin(p.y * 1.3 + uTime * 0.4)));
      }
      return pow(1.0 - v / 3.0, 2.2);
    }
    void main() {
      vec3 color = mix(uNear, uDeep, smoothstep(0.02, 0.55, vDepth));
      color += net(vAt * 1.9) * 0.55 * smoothstep(0.03, 0.25, vDepth);
      float edge = vDepth + 0.018 * sin(uTime * 1.3 + vAt.x * 3.0 + vAt.y * 4.0);
      float foam = 1.0 - smoothstep(0.02, 0.06, edge);
      float ring = smoothstep(0.015, 0.0, abs(edge - 0.11 - 0.025 * sin(uTime * 0.8))) * 0.5;
      gl_FragColor = vec4(mix(color, vec3(1.0), max(foam, ring) * 0.85), uClear);
      #include <colorspace_fragment>
    }`,
});

// ---------- 맵 하나를 만드는 작업대 ----------

// height(x, z): 그 자리의 땅 높이. 돌려주는 도구로 장면을 채우고, 마지막에 finish()를 부른다
export function createKit(map, cells, renderer, { quality = 'high', height }) {
  const low = quality === 'low';
  const group = new THREE.Group();
  const [cw, cd] = map.cellSize;
  const disposables = [];
  const keep = (x) => (disposables.push(x), x);
  const movers = []; // 매 장면마다 부르는 함수들 (초)
  const time = { value: 0 };
  const cloud = { value: keep(cloudTexture()) };
  const anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  // 바람에 흔들리고 구름 그림자가 지나가는 재질. sway는 1만큼 높은 곳이 흔들리는 폭
  // evenLit는 얇은 풀잎용: 뒤집힌 쪽도 같은 밝기로 칠한다
  const natural = (options, sway = 0, evenLit = false) => {
    const mat = keep(new THREE.MeshLambertMaterial({ vertexColors: true, ...options }));
    const uniforms = { uTime: time, uCloud: cloud, uSway: { value: sway } };
    mat.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nuniform float uTime;\nuniform float uSway;\nvarying vec2 vCloud;')
        .replace('#include <project_vertex>', `
          vec4 onLand = vec4(transformed, 1.0);
          vec4 root = vec4(0.0, 0.0, 0.0, 1.0);
          #ifdef USE_INSTANCING
            onLand = instanceMatrix * onLand;
            root = instanceMatrix * root;
          #endif
          onLand = modelMatrix * onLand;
          root = modelMatrix * root;
          float gust = sin(uTime * 1.5 - root.x * 0.55 - root.z * 0.3) * 0.6 + sin(uTime * 3.1 + root.x * 1.7 + root.z) * 0.25 + 0.35;
          float up = max(0.0, onLand.y - root.y);
          onLand.xz += vec2(${WIND.x}, ${WIND.y}) * gust * uSway * up * step(0.0001, uSway);
          vCloud = onLand.xz * 0.028 - vec2(${WIND.x}, ${WIND.y}) * uTime * 0.016;
          vec4 mvPosition = viewMatrix * onLand;
          gl_Position = projectionMatrix * mvPosition;`);
      if (evenLit) shader.fragmentShader = shader.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);');
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uCloud;\nvarying vec2 vCloud;')
        .replace('#include <opaque_fragment>', 'outgoingLight *= mix(vec3(1.0), vec3(0.70, 0.78, 0.86), texture2D(uCloud, vCloud).r);\n#include <opaque_fragment>');
    };
    mat.customProgramCacheKey = () => 'meadow' + evenLit;
    return mat;
  };

  // 칸: 글씨와 색은 looks.js를 따르고, 옆면 모서리를 둥글린다. foot은 비탈에 놓을 때 아래로 더 내리는 두께
  const cellTopY = (i) => GROUND + 0.06 + (map.cells[i].h || 0) + map.cellThickness;
  const placeCells = (foot = 0) => {
    const bevel = 0.06;
    const s = new THREE.Shape();
    const [x, y, r] = [-cw / 2, -cd / 2, 0.3];
    s.moveTo(x + r, y).lineTo(x + cw - r, y).quadraticCurveTo(x + cw, y, x + cw, y + r).lineTo(x + cw, y + cd - r);
    s.quadraticCurveTo(x + cw, y + cd, x + cw - r, y + cd).lineTo(x + r, y + cd).quadraticCurveTo(x, y + cd, x, y + cd - r);
    s.lineTo(x, y + r).quadraticCurveTo(x, y, x + r, y);
    const body = keep(new THREE.ExtrudeGeometry(s, { depth: map.cellThickness + foot - bevel, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 3, curveSegments: 6 }));
    body.rotateX(-Math.PI / 2);
    const face = keep(new THREE.PlaneGeometry(cw, cd).rotateX(-Math.PI / 2));
    const sides = {};
    cells.forEach((cell, i) => {
      const at = map.cells[i];
      const look = CELL_LOOK[cell.type];
      sides[cell.type] ??= [keep(new THREE.MeshLambertMaterial({ color: look.bg })), keep(new THREE.MeshLambertMaterial({ color: look.side }))];
      const mesh = new THREE.Mesh(body, sides[cell.type]);
      mesh.position.set(at.x, cellTopY(i) - map.cellThickness - foot, at.z);
      mesh.castShadow = mesh.receiveShadow = true;
      const picture = keep(cellTexture(cell, map.cellSize, renderer));
      // 노란 햇빛에도 칸 색과 글씨가 또렷하게, 스스로 조금 밝게 둔다
      const top = new THREE.Mesh(face, keep(new THREE.MeshLambertMaterial({ map: picture, emissiveMap: picture, emissive: '#B9CCE8', emissiveIntensity: 0.08, transparent: true, alphaTest: 0.5 })));
      top.position.set(at.x, cellTopY(i) + 0.004, at.z);
      top.receiveShadow = true;
      group.add(mesh, top);
    });
  };

  // 같은 모양을 여러 곳에 심는다. spots: [{ x, z, size, tint?, sink?, y? }]
  const plant = (geo, mat, spots, { shadow = false } = {}) => {
    const mesh = new THREE.InstancedMesh(keep(geo), mat, spots.length);
    const m = new THREE.Matrix4();
    const q = new THREE.Quaternion();
    const up = new THREE.Vector3(0, 1, 0);
    spots.forEach(({ x, z, size, tint, sink = 0, y, turn }, i) => {
      q.setFromAxisAngle(up, turn ?? hash(x, z) * Math.PI * 2);
      const s = Array.isArray(size) ? size : [size, size, size];
      m.compose(new THREE.Vector3(x, (y ?? height(x, z)) - sink, z), q, new THREE.Vector3(...s));
      mesh.setMatrixAt(i, m);
      if (tint) mesh.setColorAt(i, rgb(tint));
    });
    mesh.castShadow = shadow;
    mesh.receiveShadow = shadow;
    disposables.push(mesh);
    group.add(mesh);
    return mesh;
  };

  // 골 깃발: 바람에 펄럭인다
  const placeFlag = () => {
    const goal = map.cells[map.cells.length - 1];
    const pole = new THREE.Mesh(keep(merge([
      { geo: new THREE.CylinderGeometry(0.06, 0.07, 3, 12), at: [0, 1.5, 0], color: '#F7F3EA' },
      { geo: new THREE.SphereGeometry(0.12, 14, 10), at: [0, 3.05, 0], color: '#FFC93C' },
    ])), keep(new THREE.MeshLambertMaterial({ vertexColors: true })));
    const g = keep(new THREE.PlaneGeometry(1.5, 0.95, 14, 6).translate(0.75, 0, 0));
    const still = g.attributes.position.clone();
    const cloth = new THREE.Mesh(g, keep(new THREE.MeshLambertMaterial({ color: map.goalFlag, side: THREE.DoubleSide })));
    cloth.position.y = 2.46;
    cloth.rotation.y = -0.25;
    pole.castShadow = cloth.castShadow = true;
    const flag = new THREE.Group();
    flag.add(pole, cloth);
    flag.position.set(goal.x - cw / 2 + 0.22, cellTopY(map.cells.length - 1), goal.z - cd / 2 + 0.22);
    group.add(flag);
    movers.push((t) => {
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const [x, y] = [still.getX(i), still.getY(i)];
        const k = x / 1.5; // 깃대에서 멀수록 크게 펄럭인다
        p.setXYZ(i, x - 0.06 * k * k, y * (1 - 0.35 * k) - 0.1 * k * k + 0.05 * k * Math.sin(t * 4.2 - x * 3.2), 0.24 * k * Math.sin(t * 5 - x * 4.2 + y * 0.8));
      }
      p.needsUpdate = true;
      g.computeVertexNormals();
    });
  };

  // bounds: 맵 전체보기에 들어와야 하는 상자. extra로 장면에 더 알려 줄 것을 붙인다
  const finish = (bounds, extra = {}) => {
    const update = (t) => {
      time.value = t;
      movers.forEach((move) => move(t));
    };
    update(0);
    return {
      group,
      cellTop: (i) => new THREE.Vector3(map.cells[i].x, cellTopY(i), map.cells[i].z),
      bounds,
      update,
      dispose: () => disposables.forEach((d) => d.dispose()),
      ...extra,
    };
  };

  return { low, group, keep, movers, time, anisotropy, natural, cellTopY, placeCells, plant, placeFlag, finish };
}

// 조건에 맞는 자리를 count개 고른다. spot()이 후보를 내고, gap만큼 서로 떨어뜨린다
export function scatter(count, spot, ok, gap = 0, near = []) {
  const list = [];
  for (let tries = 0; tries < count * 60 && list.length < count; tries++) {
    const [x, z] = spot();
    if (!ok(x, z)) continue;
    if (gap && [...near, ...list].some((o) => Math.hypot(o.x - x, o.z - z) < gap)) continue;
    list.push({ x, z });
  }
  return list;
}

// 조금 낮게 비추는 따뜻한 햇빛. 홈과 컵 고르기 창의 조명(light.js)보다 그림자가 길고 노랗다
// reach: 그림자를 만드는 넓이 (가운데에서 좌우, 앞뒤)
export function addWarmLights(scene, { quality = 'high', reach = [17, 15] } = {}) {
  const sky = new THREE.HemisphereLight('#F0F6FF', '#A5C07E', 1.7);
  const sun = new THREE.DirectionalLight('#FFEDD0', 2.5);
  sun.position.set(-15, 20, 9);
  sun.castShadow = quality !== 'low';
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -reach[0], right: reach[0], top: reach[1], bottom: -reach[1], near: 1, far: 70 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04;
  sun.shadow.radius = 3;
  scene.add(sky, sun);
}
