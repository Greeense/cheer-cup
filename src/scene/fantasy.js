// 판타지 지도 맵. 칸 자리는 src/data/maps/fantasy.json에서 가져온다. 나무 탁자에 펼친 낡은 종이 지도 위에서
// 왼쪽 마을을 떠나 강, 숲, 바위산, 들판을 지나 오른쪽 성에 도착한다. 바다에는 배와 바다뱀, 바위산에는 작은 용이 있다.
import * as THREE from 'three';
import {
  GROUND, clamp, lerp, smoothstep, rgb, seeded, hash, noise, roadRects, roadDistance, merge, shade,
  roundTree, pineTree, bush, rock, grassTuft, petals, flowerRest, paintTexture, waterShader, createKit, scatter,
} from './mapkit.js';

const PAPER = { x: 16.6, top: -11.2, bottom: 9.4 }; // 종이의 크기 (가운데에서 좌우, 위, 아래)
const FRAME = 0.95; // 종이 가장자리에서 그림 테두리까지
const TABLE = GROUND - 0.32;
const CASTLE = { x: 10.85, z: -4.5 };

// ---------- 땅과 바다 ----------

function createLand(map) {
  const rects = roadRects(map);
  const road = roadDistance(rects);
  const extra = [[-13, 1.2, 1.5, 3.4], [CASTLE.x, CASTLE.z, 2.5, 1.9], [8.1, -1.5, 2, 2.5], [11.4, 2, 2, 2], [-2.7, 0, 1.6, 2.6], [2.7, 0, 1.6, 2.6], [8.1, 0, 1.6, 2.6]]; // 길에서 떨어진 땅: x, z, 가로, 세로
  // 강: 첫째 줄과 둘째 줄 사이를 위에서 아래로
  const river = (x, z) => Math.abs(x + 8.1 - 0.45 * Math.sin(z * 0.55) * (1 - smoothstep(3 - Math.abs(z + 5.4), 0, 3))) - (0.62 + 0.3 * smoothstep(Math.abs(z), 5, 8));
  // 바닷가까지의 거리: 0보다 크면 땅, 작으면 물
  const shore = (x, z) => {
    let away = road(x, z);
    for (const [cx, cz, w, d] of extra) away = Math.min(away, (Math.hypot((x - cx) / w, (z - cz) / d) - 1) * Math.min(w, d));
    const coast = 1.25 + (noise(x * 0.55 + 31, z * 0.55) - 0.5) * 1.3 + (noise(x * 1.7, z * 1.7 + 12) - 0.5) * 0.4 - away;
    const sea = Math.min(PAPER.x - Math.abs(x), z - PAPER.top, PAPER.bottom - z) - FRAME - 0.4; // 테두리 둘레는 늘 바다
    return Math.min(coast, sea + (noise(x * 0.9, z * 0.9 + 50) - 0.5) * 0.4, river(x, z) + (noise(x * 1.1 + 3, z * 1.1) - 0.5) * 0.14);
  };
  // 종이의 잔물결. 길 위는 평평하다
  const height = (x, z) => GROUND + 0.14 * smoothstep(road(x, z), 0.3, 2.2) * (noise(x * 0.35, z * 0.35 + 5) - 0.35);
  return { rects, road, river, shore, height };
}

// 값이 level인 곳을 잇는 선 조각들 (지도의 바닷가 선을 펜으로 그릴 때)
function outline(field, level, [x0, z0, x1, z1], step) {
  const nx = Math.round((x1 - x0) / step);
  const nz = Math.round((z1 - z0) / step);
  const v = new Float32Array((nx + 1) * (nz + 1));
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) v[j * (nx + 1) + i] = field(x0 + i * step, z0 + j * step) - level;
  const lines = [];
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const q = [[0, 0], [1, 0], [1, 1], [0, 1]].map(([a, b]) => ({ x: i + a, z: j + b, v: v[(j + b) * (nx + 1) + i + a] }));
      const cut = [];
      for (let k = 0; k < 4; k++) {
        const [a, b] = [q[k], q[(k + 1) % 4]];
        if (a.v > 0 === b.v > 0) continue;
        const t = a.v / (a.v - b.v);
        cut.push([x0 + lerp(a.x, b.x, t) * step, z0 + lerp(a.z, b.z, t) * step]);
      }
      for (let k = 0; k + 1 < cut.length; k += 2) lines.push([cut[k], cut[k + 1]]);
    }
  }
  return lines;
}

// ---------- 종이에 그린 그림 ----------

function mapTexture(land, map, px) {
  const rand = seeded(77);
  const [left, top, right, bottom] = [-PAPER.x, PAPER.top, PAPER.x, PAPER.bottom];
  const X = (x) => (x - left) * px;
  const Z = (z) => (z - top) * px;
  const box = [left + FRAME, top + FRAME, right - FRAME, bottom - FRAME];
  return paintTexture(Math.round((right - left) * px), Math.round((bottom - top) * px), (ctx) => {
    const { width: W, height: H } = ctx.canvas;
    // 땅과 바다 색: 작은 그림에 점마다 칠하고 부드럽게 늘린다 (물감이 번진 느낌)
    const k = 14;
    const small = document.createElement('canvas');
    small.width = Math.round((right - left) * k);
    small.height = Math.round((bottom - top) * k);
    const sc = small.getContext('2d');
    const image = sc.createImageData(small.width, small.height);
    const [paper, stain, sea, seaDeep, meadow, lush, forest, ochre, sand] = ['#F3E4BC', '#DDBF85', '#A9D5D3', '#86C0C6', '#D2E2A2', '#BBD68A', '#9DC07A', '#E0C696', '#F0DDAA'].map((h) => new THREE.Color().setStyle(h, THREE.LinearSRGBColorSpace));
    const c = new THREE.Color();
    for (let j = 0; j < small.height; j++) {
      for (let i = 0; i < small.width; i++) {
        const x = left + (i + 0.5) / k;
        const z = top + (j + 0.5) / k;
        const edge = Math.min(x - left, right - x, z - top, bottom - z);
        c.copy(paper).lerp(stain, smoothstep(noise(x * 0.4 + 9, z * 0.4), 0.5, 0.95) * 0.45);
        if (edge > FRAME) {
          const s = land.shore(x, z);
          if (s < 0) c.lerp(sea, 0.9).lerp(seaDeep, smoothstep(-s, 0.2, 2.4) * 0.7);
          else {
            const n = (noise(x * 0.5 + 60, z * 0.5) - 0.5) * 1.6;
            const green = meadow.clone().lerp(lush, smoothstep(noise(x * 0.7, z * 0.7 + 33), 0.4, 0.8));
            green.lerp(forest, smoothstep(1.9 - Math.abs(x + 2.7 + n), 0, 0.9));
            green.lerp(ochre, smoothstep(2 - Math.abs(x - 2.7 + n), 0, 0.9));
            c.lerp(green, 0.88).lerp(sand, (1 - smoothstep(s, 0.05, 0.4)) * 0.85);
          }
        }
        c.lerp(stain, (1 - smoothstep(edge, 0, 0.6)) * 0.75); // 가장자리는 바랜 색
        image.data.set([c.r * 255, c.g * 255, c.b * 255, 255], (j * small.width + i) * 4);
      }
    }
    sc.putImageData(image, 0, 0);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(small, 0, 0, W, H);

    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.strokeStyle = '#8A6238';
    ctx.lineWidth = 0.075 * px;
    ctx.beginPath();
    for (const [[ax, az], [bx, bz]] of outline(land.shore, 0, box, 0.1)) {
      ctx.moveTo(X(ax), Z(az));
      ctx.lineTo(X(bx), Z(bz));
    }
    ctx.stroke();

    // 길: 크림색 띠와 점선
    const corners = [5, 11, 17, 23].map((i) => ({ x: map.cells[i].x, z: (map.cells[i].z + map.cells[i + 1].z) / 2, w: 1.8, d: map.cellSize[1] + 2 * map.roadMargin })); // 꺾이는 곳의 파인 자리를 메운다
    for (const [grow, color] of [[0.1, '#B98A52'], [0.03, '#F8ECC9']]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      for (const r of [...land.rects, ...corners]) ctx.roundRect(X(r.x - r.w / 2 - grow), Z(r.z - r.d / 2 - grow), (r.w + 2 * grow) * px, (r.d + 2 * grow) * px, 0.5 * px);
      ctx.fill();
    }
    ctx.strokeStyle = '#C0563A';
    ctx.lineWidth = 0.15 * px;
    ctx.setLineDash([0.2 * px, 0.3 * px]);
    ctx.beginPath();
    map.cells.forEach((cell, i) => ctx[i ? 'lineTo' : 'moveTo'](X(cell.x), Z(cell.z)));
    ctx.stroke();
    ctx.setLineDash([]);

    // 그림 테두리: 두 줄과 모서리 장식
    ctx.strokeStyle = '#8A6238';
    for (const [inset, width] of [[FRAME, 0.07], [FRAME - 0.22, 0.16]]) {
      ctx.lineWidth = width * px;
      ctx.strokeRect(inset * px, inset * px, W - 2 * inset * px, H - 2 * inset * px);
    }
    for (const x of [FRAME - 0.11, right - left - FRAME + 0.11]) {
      for (const z of [FRAME - 0.11, bottom - top - FRAME + 0.11]) {
        for (const [r, color] of [[0.3, '#8A6238'], [0.17, '#E9B949']]) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(x * px, z * px, r * px, 0, 7);
          ctx.fill();
        }
      }
    }

    // 종이의 얼룩과 접었던 자국
    for (let i = 0; i < 5200; i++) {
      ctx.fillStyle = rand() < 0.5 ? 'rgba(138,98,56,0.13)' : 'rgba(255,250,232,0.3)';
      ctx.beginPath();
      ctx.arc(rand() * W, rand() * H, (0.008 + rand() * 0.022) * px, 0, 7);
      ctx.fill();
    }
    for (const x of [-PAPER.x / 2, 0, PAPER.x / 2]) {
      const fold = ctx.createLinearGradient(X(x) - 0.14 * px, 0, X(x) + 0.14 * px, 0);
      fold.addColorStop(0, 'rgba(120,84,44,0)');
      fold.addColorStop(0.48, 'rgba(120,84,44,0.16)');
      fold.addColorStop(0.52, 'rgba(255,250,232,0.3)');
      fold.addColorStop(1, 'rgba(255,250,232,0)');
      ctx.fillStyle = fold;
      ctx.fillRect(X(x) - 0.14 * px, 0, 0.28 * px, H);
    }

    // 종이 위아래 끝을 조금 찢어 낸다
    ctx.globalCompositeOperation = 'destination-out';
    for (const [edge, dir] of [[0, 1], [H, -1]]) {
      ctx.beginPath();
      ctx.moveTo(0, edge - dir * 2);
      for (let x = 0; x <= W; x += 0.08 * px) ctx.lineTo(x, edge + dir * px * (0.02 + 0.16 * noise((x / px) * 2.2, dir) ** 2 + 0.05 * rand()));
      ctx.lineTo(W, edge - dir * 2);
      ctx.fill();
    }
  });
}

// 나침반: 바다 위에 놓는 동그란 그림
const compassTexture = () =>
  paintTexture(512, 512, (ctx) => {
    ctx.translate(256, 256);
    ctx.scale(236, 236);
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#8A6238';
    for (const [r, color, width] of [[0.8, '#F6E8C4', 0.05], [0.6, '#EAD3A0', 0.025]]) {
      ctx.fillStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, 7);
      ctx.fill();
      ctx.stroke();
    }
    ctx.lineWidth = 0.025;
    for (const i of [1, 3, 5, 7, 0, 2, 4, 6]) {
      const long = i % 2 === 0;
      ctx.save();
      ctx.rotate((i * Math.PI) / 4);
      for (const s of [-1, 1]) {
        ctx.fillStyle = s > 0 ? '#FFF8E4' : i === 0 ? '#D9411E' : long ? '#8A6238' : '#C79A5E';
        ctx.beginPath();
        ctx.moveTo(0, long ? -1 : -0.66);
        ctx.lineTo(s * 0.18, -0.18);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  });

// 나무 탁자: 널빤지와 나뭇결
function tableTexture() {
  const S = 1024;
  const rand = seeded(3);
  const t = paintTexture(S, S, (ctx) => {
    const tall = S / 4;
    for (let k = 0; k < 4; k++) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, k * tall, S, tall);
      ctx.clip();
      ctx.fillStyle = ['#B57C4B', '#AE7445', '#BC8452', '#A96F42'][k];
      ctx.fillRect(0, k * tall, S, tall);
      for (let i = 0; i < 70; i++) {
        const y = (k + rand()) * tall;
        const [a, f, p] = [2 + rand() * 7, 1 + Math.floor(rand() * 2), rand() * 7];
        ctx.strokeStyle = rand() < 0.6 ? `rgba(104,62,30,${0.06 + rand() * 0.13})` : 'rgba(232,184,132,0.14)';
        ctx.lineWidth = 1 + rand() * 4;
        ctx.beginPath();
        for (let x = 0; x <= S; x += 32) ctx[x ? 'lineTo' : 'moveTo'](x, y + a * Math.sin((x / S) * Math.PI * 2 * f + p));
        ctx.stroke();
      }
      ctx.restore();
      ctx.fillStyle = 'rgba(66,36,16,0.6)';
      ctx.fillRect(0, k * tall, S, 5);
      ctx.fillStyle = 'rgba(238,196,146,0.35)';
      ctx.fillRect(0, k * tall + 5, S, 3);
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- 모양 ----------

const flat = (points) => new THREE.ShapeGeometry(new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b))));

// 박공지붕 집. 앞(+z)에 문이 있다
function houseParts(roof, { w = 1, d = 0.85, h = 0.62 } = {}) {
  const gable = new THREE.Shape([[-d / 2, 0], [d / 2, 0], [0, d * 0.62]].map(([a, b]) => new THREE.Vector2(a, b)));
  const beam = '#8A5F3C';
  const slope = Math.atan2(d * 0.62, d / 2);
  const long = Math.hypot(d * 0.62, d / 2) + 0.16;
  return [
    { geo: new THREE.BoxGeometry(w, h, d), at: [0, h / 2, 0], color: shade('#F1DFBF', '#FFF8E8', 0, h) },
    ...[-w / 2 - 0.005, w / 2 - 0.035].map((x) => ({ geo: new THREE.ExtrudeGeometry(gable, { depth: 0.04, bevelEnabled: false }).rotateY(Math.PI / 2), at: [x, h, 0], color: '#FFF4DC' })),
    ...[-1, 1].map((s) => ({ geo: new THREE.BoxGeometry(w + 0.22, 0.08, long), at: [0, h + d * 0.31 + 0.03, s * (d / 4 + 0.03)], turn: [s * slope, 0, 0], color: roof })),
    ...[[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]].map(([x, z]) => ({ geo: new THREE.BoxGeometry(0.07, h, 0.07), at: [x, h / 2, z], color: beam })),
    { geo: new THREE.BoxGeometry(w + 0.04, 0.06, d + 0.04), at: [0, h - 0.02, 0], color: beam },
    { geo: new THREE.BoxGeometry(0.24, 0.4, 0.05), at: [-w * 0.2, 0.2, d / 2], color: '#7A4B2C' },
    { geo: new THREE.BoxGeometry(0.22, 0.2, 0.05), at: [w * 0.22, h * 0.55, d / 2], color: '#FFD873' },
    { geo: new THREE.BoxGeometry(0.05, 0.2, 0.22), at: [w / 2, h * 0.55, 0], color: '#FFD873' },
    { geo: new THREE.BoxGeometry(0.16, 0.42, 0.16), at: [w * 0.28, h + d * 0.55, -d * 0.18], color: '#A7A196' },
  ];
}

// 뾰족한 바위산: 면마다 각이 지고, 꼭대기에는 눈이 있다
function peakPart(seed, r, h, at) {
  const rand = seeded(seed);
  const g = new THREE.ConeGeometry(r, h, 9, 5, true).toNonIndexed();
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
    const tip = y > h / 2 - 0.01;
    const a = Math.atan2(z, x);
    const id = Math.round(((a + Math.PI) / (Math.PI * 2)) * 9) % 9; // 이음매의 점도 같은 만큼 움직이게
    const bump = tip ? 1 : 1 + 0.34 * (hash(id + seed * 7, Math.round(y * 20)) - 0.5) + 0.14 * Math.sin(a * 3 + seed);
    const lift = tip || y < -h / 2 + 0.01 ? 0 : 0.12 * h * (hash(id * 3 + seed, Math.round(y * 20) + 5) - 0.5);
    p.setXYZ(i, x * bump, y + h / 2 + lift, z * bump);
  }
  g.computeVertexNormals();
  const [low, high, snow] = ['#A98A68', '#D3BC98', '#FFFFFF'].map(rgb);
  const line = h * (0.44 + rand() * 0.08);
  return { geo: g, at, color: (x, y, z) => (y - at[1] > line + 0.12 * h * Math.sin(Math.atan2(z - at[2], x - at[0]) * 4) ? snow : low.clone().lerp(high, clamp((y - at[1]) / line, 0, 1))) };
}

const mushroom = () =>
  merge([
    { geo: new THREE.CylinderGeometry(0.06, 0.085, 0.24, 10), at: [0, 0.1, 0], color: '#FFF6E4' },
    { geo: new THREE.SphereGeometry(0.21, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), at: [0, 0.2, 0], size: [1, 0.85, 1], color: '#E2453C' },
    { geo: new THREE.CircleGeometry(0.21, 16).rotateX(Math.PI / 2), at: [0, 0.2, 0], color: '#FFE9D0' },
    ...[[0, 0.385, 0, 0.05], [0.12, 0.32, 0.06, 0.038], [-0.1, 0.33, 0.09, 0.042], [-0.05, 0.33, -0.12, 0.04], [0.08, 0.32, -0.1, 0.034]].map(([x, y, z, r]) => ({ geo: new THREE.SphereGeometry(r, 8, 6), at: [x, y, z], size: [1, 0.6, 1], color: '#FFFFFF' })),
  ]);

const sheep = () =>
  merge([
    ...[[0, 0.36, 0, 0.23], [0.16, 0.38, 0.06, 0.17], [-0.17, 0.37, 0.05, 0.18], [0.05, 0.45, -0.08, 0.17], [-0.08, 0.44, 0.09, 0.16], [0.02, 0.34, 0.14, 0.16]].map(([x, y, z, r]) => ({ geo: new THREE.IcosahedronGeometry(r, 2), at: [x, y, z], color: shade('#E6DFD2', '#FFFFFF', 0.2, 0.55) })),
    { geo: new THREE.SphereGeometry(1, 12, 10), at: [0.36, 0.44, 0], size: [0.14, 0.12, 0.1], color: '#5A4A44' },
    { geo: new THREE.SphereGeometry(0.1, 10, 8), at: [0.29, 0.54, 0], color: '#FFFFFF' },
    ...[-1, 1].flatMap((s) => [
      { geo: new THREE.SphereGeometry(1, 8, 6), at: [0.3, 0.46, s * 0.12], size: [0.04, 0.03, 0.07], color: '#5A4A44' },
      { geo: new THREE.SphereGeometry(0.02, 6, 5), at: [0.45, 0.48, s * 0.05], color: '#FFFFFF' },
      ...[0.14, -0.14].map((x) => ({ geo: new THREE.CylinderGeometry(0.035, 0.03, 0.24, 6), at: [x, 0.1, s * 0.09], color: '#5A4A44' })),
    ]),
  ]);

function castleParts() {
  const stone = shade('#CDBFA8', '#FBF3E2', 0, 2.6);
  const light = '#FBF3E2';
  const parts = [];
  const tower = (x, z, r, h, roof) => {
    parts.push(
      { geo: new THREE.CylinderGeometry(r, r * 1.1, h, 20), at: [x, h / 2, z], color: stone },
      { geo: new THREE.CylinderGeometry(r * 1.2, r, 0.22, 20), at: [x, h, z], color: '#B7A88F' },
      { geo: new THREE.CylinderGeometry(r * 0.9, r * 0.9, 0.36, 20), at: [x, h + 0.25, z], color: light },
      { geo: new THREE.ConeGeometry(r * 1.28, r * 2.7, 20), at: [x, h + 0.4 + r * 1.35, z], color: shade(roof[0], roof[1], h, h + r * 3) },
      { geo: new THREE.SphereGeometry(0.07, 8, 6), at: [x, h + 0.42 + r * 2.7, z], color: '#FFC93C' },
      { geo: new THREE.BoxGeometry(0.15, 0.3, 0.08), at: [x, h * 0.66, z + r * 1.02], color: '#6A4A7A' },
    );
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      parts.push({ geo: new THREE.BoxGeometry(0.16, 0.2, 0.12), at: [x + Math.cos(a) * r * 1.15, h + 0.16, z + Math.sin(a) * r * 1.15], turn: [0, Math.PI / 2 - a, 0], color: light });
    }
  };
  const wall = (x0, z0, x1, z1, h) => {
    const len = Math.hypot(x1 - x0, z1 - z0);
    const turn = -Math.atan2(z1 - z0, x1 - x0);
    parts.push({ geo: new THREE.BoxGeometry(len, h, 0.3), at: [(x0 + x1) / 2, h / 2, (z0 + z1) / 2], turn: [0, turn, 0], color: stone });
    const n = Math.round(len / 0.34);
    for (let k = 0; k < n; k++) parts.push({ geo: new THREE.BoxGeometry(0.17, 0.2, 0.32), at: [lerp(x0, x1, (k + 0.5) / n), h + 0.1, lerp(z0, z1, (k + 0.5) / n)], turn: [0, turn, 0], color: light });
  };
  const [pink, violet] = [['#B93A74', '#F07FB0'], ['#6A3FB5', '#A583EA']];
  wall(-1.5, 1.05, 1.5, 1.05, 1.25);
  wall(-1.5, -1.05, 1.5, -1.05, 1.25);
  wall(-1.5, -1.05, -1.5, 1.05, 1.25);
  wall(1.5, -1.05, 1.5, 1.05, 1.25);
  parts.push({ geo: new THREE.BoxGeometry(1.7, 1.9, 1.2), at: [0, 0.95, -0.35], color: stone });
  tower(-1.5, 1.05, 0.4, 1.75, pink);
  tower(1.5, 1.05, 0.4, 1.75, pink);
  tower(-1.5, -1.05, 0.42, 2.3, pink);
  tower(1.5, -1.05, 0.42, 2.3, pink);
  tower(0, -0.5, 0.62, 2.9, violet);
  const arch = new THREE.Shape(); // 성문
  arch.moveTo(-0.36, 0).lineTo(-0.36, 0.5).absarc(0, 0.5, 0.36, Math.PI, 0, true).lineTo(0.36, 0);
  parts.push(
    { geo: new THREE.BoxGeometry(1.14, 1.45, 0.44), at: [0, 0.72, 1.08], color: stone },
    { geo: new THREE.ShapeGeometry(arch, 12), at: [0, 0.02, 1.305], color: '#6E4527' },
    ...[-0.18, 0, 0.18].map((x) => ({ geo: new THREE.BoxGeometry(0.03, 0.76, 0.02), at: [x, 0.4, 1.31], color: '#4E2F1A' })),
    { geo: new THREE.SphereGeometry(0.035, 8, 6), at: [0.09, 0.42, 1.33], color: '#FFC93C' },
    ...[-0.42, -0.14, 0.14, 0.42].map((x) => ({ geo: new THREE.BoxGeometry(0.17, 0.2, 0.44), at: [x, 1.54, 1.08], color: light })),
    ...[-0.95, 0.95].flatMap((x) => [
      { geo: new THREE.BoxGeometry(0.3, 0.62, 0.03), at: [x, 0.82, 1.22], color: '#D9411E' },
      { geo: new THREE.SphereGeometry(0.07, 8, 6), at: [x, 0.86, 1.23], size: [1, 1, 0.4], color: '#FFC93C' },
    ]),
  );
  return parts;
}

// 돛단배: 앞(+x)으로 간다
function shipParts() {
  const deck = new THREE.Shape();
  deck.moveTo(-0.85, -0.3).lineTo(0.35, -0.34).quadraticCurveTo(0.85, -0.26, 1.15, 0).quadraticCurveTo(0.85, 0.26, 0.35, 0.34).lineTo(-0.85, 0.3).lineTo(-0.85, -0.3);
  const sail = (x, y, w, h) => {
    const g = new THREE.PlaneGeometry(w, h, 8, 12);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setZ(i, 0.2 * (1 - (p.getX(i) / (w / 2)) ** 2 * 0.7) * (1 - (p.getY(i) / (h / 2)) ** 2 * 0.5));
    g.computeVertexNormals();
    return { geo: g.rotateY(Math.PI / 2 - 0.95), at: [x, y, 0.05], color: (a, b) => (Math.abs(((b * 3.1) % 1) - 0.5) < 0.17 ? rgb('#F0705A') : rgb('#FFF9EC')) };
  };
  return [
    { geo: new THREE.ExtrudeGeometry(deck, { depth: 0.34, bevelEnabled: true, bevelSize: 0.07, bevelThickness: 0.09, bevelSegments: 3 }).rotateX(-Math.PI / 2), at: [0, 0.02, 0], color: shade('#7A4B2C', '#B5764A', -0.1, 0.5) },
    { geo: new THREE.BoxGeometry(0.5, 0.3, 0.62), at: [-0.66, 0.56, 0], color: '#A9683E' },
    { geo: new THREE.BoxGeometry(0.56, 0.05, 0.7), at: [-0.66, 0.72, 0], color: '#E9B949' },
    { geo: new THREE.CylinderGeometry(0.035, 0.045, 1.9, 8), at: [0.12, 1.3, 0], color: '#7A5238' },
    { geo: new THREE.CylinderGeometry(0.03, 0.04, 1.4, 8), at: [-0.5, 1.2, 0], color: '#7A5238' },
    { geo: new THREE.CylinderGeometry(0.025, 0.035, 0.7, 8), at: [1.22, 0.56, 0], turn: [0, 0, -1.15], color: '#7A5238' },
    sail(0.15, 1.22, 1.2, 0.82),
    sail(0.15, 1.86, 0.8, 0.4),
    sail(-0.47, 1.36, 0.85, 0.62),
    { geo: flat([[0, 0], [0, 0.26], [-0.42, 0.13]]), at: [0.12, 2.16, 0], color: '#3B6FE0' },
  ];
}

// 작은 용: 앞(+x)을 보고 난다. 날개는 따로 움직인다
function dragonParts() {
  const red = shade('#B83245', '#F2707A', -0.25, 0.3);
  const curve = new THREE.CatmullRomCurve3([[-0.2, 0.02, 0], [-0.55, 0, 0.02], [-0.9, 0.06, 0.16], [-1.2, 0.16, 0.1], [-1.42, 0.3, -0.06]].map((p) => new THREE.Vector3(...p)));
  const tail = [...Array(18)].map((_, k) => ({ geo: new THREE.SphereGeometry(0.2 * (1 - k / 17) ** 0.8 + 0.035, 10, 8), at: curve.getPoint(k / 17).toArray(), color: red }));
  return [
    { geo: new THREE.SphereGeometry(1, 16, 12), size: [0.42, 0.28, 0.29], color: red },
    { geo: new THREE.SphereGeometry(1, 14, 10), at: [0.06, -0.08, 0], size: [0.33, 0.2, 0.2], color: '#FFE3B0' },
    { geo: new THREE.SphereGeometry(1, 12, 8), at: [0.4, 0.14, 0], size: [0.16, 0.2, 0.14], turn: [0, 0, -0.6], color: red },
    { geo: new THREE.SphereGeometry(1, 14, 10), at: [0.58, 0.32, 0], size: [0.25, 0.21, 0.23], color: red },
    { geo: new THREE.SphereGeometry(1, 12, 8), at: [0.8, 0.26, 0], size: [0.17, 0.12, 0.16], color: '#F2707A' },
    ...tail,
    { geo: new THREE.ConeGeometry(0.12, 0.26, 4), at: [-1.49, 0.38, -0.11], turn: [0, 0, 0.75], color: '#FFC93C' },
    ...[0.18, 0, -0.18, -0.36].map((x) => ({ geo: new THREE.ConeGeometry(0.05, 0.15, 6), at: [x, 0.28 - Math.abs(x) * 0.2, 0], color: '#FFC93C' })),
    ...[-1, 1].flatMap((s) => [
      { geo: new THREE.ConeGeometry(0.04, 0.2, 8), at: [0.48, 0.5, s * 0.09], turn: [s * 0.25, 0, 0.5], color: '#FFF1CF' },
      { geo: new THREE.SphereGeometry(0.055, 10, 8), at: [0.68, 0.42, s * 0.14], color: '#FFFFFF' },
      { geo: new THREE.SphereGeometry(0.032, 8, 6), at: [0.72, 0.435, s * 0.16], color: '#1F2430' },
      { geo: new THREE.SphereGeometry(1, 8, 6), at: [0.14, -0.24, s * 0.14], size: [0.09, 0.1, 0.06], color: '#B83245' },
      { geo: new THREE.SphereGeometry(1, 8, 6), at: [-0.2, -0.22, s * 0.14], size: [0.1, 0.1, 0.06], color: '#B83245' },
    ]),
  ];
}

// ---------- 지도 만들기 ----------

export function buildFantasy(map, cells, renderer, { quality = 'high' } = {}) {
  const low = quality === 'low';
  const land = createLand(map);
  const kit = createKit(map, cells, renderer, { quality, height: land.height });
  const { group, keep, movers, time, anisotropy, natural, cellTopY, placeCells, plant, placeFlag, finish } = kit;
  const rand = seeded(20261222);
  const solid = keep(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }));
  const put = (parts, x, z, { y, turn = 0, size = 1 } = {}) => {
    const mesh = new THREE.Mesh(Array.isArray(parts) ? keep(merge(parts)) : parts, solid);
    mesh.position.set(x, y ?? land.height(x, z), z);
    mesh.rotation.y = turn;
    mesh.scale.setScalar(size);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };
  const [wide, deep, middle] = [PAPER.x * 2, PAPER.bottom - PAPER.top, (PAPER.bottom + PAPER.top) / 2];

  // 나무 탁자
  {
    const tex = keep(tableTexture());
    tex.repeat.set(11, 13);
    tex.anisotropy = anisotropy;
    const mesh = new THREE.Mesh(keep(new THREE.PlaneGeometry(150, 120).rotateX(-Math.PI / 2)), keep(new THREE.MeshLambertMaterial({ map: tex })));
    mesh.position.set(0, TABLE, -10);
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // 종이 지도와 양쪽에 말린 끝
  {
    const tex = keep(mapTexture(land, map, low ? 46 : 84));
    tex.anisotropy = anisotropy;
    const g = keep(new THREE.PlaneGeometry(wide, deep, 110, 70).rotateX(-Math.PI / 2).translate(0, 0, middle));
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, land.height(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    const sheet = new THREE.Mesh(g, natural({ vertexColors: false, map: tex, alphaTest: 0.5, side: THREE.DoubleSide }));
    sheet.receiveShadow = sheet.castShadow = true;
    group.add(sheet);
    for (const s of [-1, 1]) {
      const at = (k, r) => [Math.cos(-Math.PI / 2 + s * k * 0.28) * r, Math.sin(-Math.PI / 2 + s * k * 0.28) * r];
      const spiral = [];
      for (let k = 0; k <= 46; k++) spiral.push(at(k, 0.58 - k * 0.009));
      for (let k = 46; k >= 0; k--) spiral.push(at(k, 0.53 - k * 0.009));
      const shape = new THREE.Shape(spiral.map(([a, b]) => new THREE.Vector2(a, b)));
      put([{ geo: new THREE.ExtrudeGeometry(shape, { depth: deep - 0.1, bevelEnabled: false }), color: shade('#D9BD88', '#F6E8C4', -0.5, 0.5) }], s * PAPER.x, PAPER.top + 0.05, { y: GROUND + 0.57 });
    }
  }

  // 바다와 강: 종이 위에서 진짜로 일렁인다
  {
    const [w, d] = [wide - 2 * FRAME, deep - 2 * FRAME];
    const fine = low ? 4 : 6;
    const g = keep(new THREE.PlaneGeometry(w, d, Math.round(w * fine), Math.round(d * fine)).rotateX(-Math.PI / 2).translate(0, 0, middle));
    const p = g.attributes.position;
    const depth = new Float32Array(p.count);
    for (let i = 0; i < p.count; i++) {
      const [x, z] = [p.getX(i), p.getZ(i)];
      depth[i] = -land.shore(x, z) * 0.55;
      p.setY(i, land.height(x, z) + 0.03);
    }
    g.setAttribute('depth', new THREE.BufferAttribute(depth, 1));
    const index = [];
    for (let i = 0; i < g.index.count; i += 3) {
      const t = [0, 1, 2].map((k) => g.index.getX(i + k));
      if (t.some((k) => depth[k] > 0)) index.push(...t);
    }
    g.setIndex(index);
    const shader = waterShader(time, { near: [0.42, 0.74, 0.74], deep: [0.2, 0.52, 0.62], clear: 0.82 });
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', 'void main() {\n      if (vDepth < 0.0) discard;');
    group.add(new THREE.Mesh(g, keep(new THREE.ShaderMaterial(shader))));
    const tex = keep(compassTexture());
    tex.anisotropy = anisotropy;
    const compass = new THREE.Mesh(keep(new THREE.PlaneGeometry(3, 3).rotateX(-Math.PI / 2)), keep(new THREE.MeshLambertMaterial({ map: tex, transparent: true, alphaTest: 0.3 })));
    compass.position.set(13.9, GROUND + 0.16, 6.8);
    compass.receiveShadow = true;
    group.add(compass);
  }

  placeCells();

  // 강 위의 나무다리 (5번 칸)
  {
    const at = map.cells[5];
    const arch = (x) => 0.34 * (1 - (x / 2) ** 4);
    const parts = [...Array(15)].map((_, k) => {
      const x = lerp(-2, 2, (k + 0.5) / 15);
      return { geo: new THREE.BoxGeometry(0.25, 0.1, 2.1), at: [x, arch(x) - 0.02, 0], color: ['#B5804E', '#A87243', '#C08C58'][k % 3] };
    });
    const posts = [-1.85, -0.95, 0, 0.95, 1.85];
    for (const z of [-1.02, 1.02]) {
      posts.forEach((x, k) => {
        parts.push({ geo: new THREE.BoxGeometry(0.1, 0.52, 0.1), at: [x, arch(x) + 0.24, z], color: '#8A5F3C' });
        const n = posts[k + 1];
        if (n === undefined) return;
        const [a, b] = [arch(x) + 0.46, arch(n) + 0.46];
        parts.push({ geo: new THREE.BoxGeometry(Math.hypot(n - x, b - a), 0.07, 0.07), at: [(x + n) / 2, (a + b) / 2, z], turn: [0, 0, Math.atan2(b - a, n - x)], color: '#C08C58' });
      });
    }
    put(parts, at.x, at.z, { y: GROUND + 0.02 });
  }

  // 마을
  {
    const roofs = ['#D9603B', '#4E86C6', '#E0A53A', '#5FA872', '#C2407E'].map((c) => shade(rgb(c).multiplyScalar(0.75), c, 0.5, 1.4));
    [
      [-13.35, 4.6, 0.5, 1.1, 0], [-13.7, 2.95, 1.1, 1, 1], [-13.2, 1.35, 0.35, 1.2, 2], [-14, -0.2, 0.9, 0.95, 3], [-13.15, -1.5, 0.4, 1.05, 0], [-13.5, -3, 0.7, 1, 4],
      [-10.6, 6.15, 0.1, 0.95, 2],
    ].forEach(([x, z, turn, size, k], i) => put(houseParts(roofs[k], { w: 0.95 + (i % 3) * 0.14, h: 0.58 + (i % 2) * 0.16 }), x, z, { turn, size: size * 1.12 }));
    put([ // 우물
      { geo: new THREE.CylinderGeometry(0.3, 0.33, 0.34, 16, 1, true), at: [0, 0.17, 0], color: '#B9B0A0' },
      { geo: new THREE.CircleGeometry(0.28, 16).rotateX(-Math.PI / 2), at: [0, 0.22, 0], color: '#4E9DBB' },
      { geo: new THREE.TorusGeometry(0.31, 0.045, 8, 20).rotateX(Math.PI / 2), at: [0, 0.34, 0], color: '#D8CFBE' },
      ...[-0.3, 0.3].map((x) => ({ geo: new THREE.CylinderGeometry(0.035, 0.035, 0.75, 6), at: [x, 0.6, 0], color: '#8A5F3C' })),
      { geo: new THREE.ConeGeometry(0.52, 0.36, 4).rotateY(Math.PI / 4), at: [0, 1.1, 0], color: '#D9603B' },
    ], -12.55, 2.6, { size: 0.95 });
  }

  // 숲: 둘째 줄과 셋째 줄 사이. 버섯이 있다
  const tints = ['#FFFFFF', '#F3FFD9', '#E2F5E0', '#FFF6D0'];
  const open = (x, z) => land.shore(x, z) > 0.35 && land.road(x, z) > 0.4;
  const woods = scatter(low ? 26 : 34, () => [-2.7 + (rand() - 0.5) * 1.25, (rand() - 0.5) * 8.8 - 0.6], (x, z) => open(x, z), 0.66);
  const apart = (x, z) => Math.abs(x + 2.7) > 2 && Math.abs(x - 2.7) > 2 && x > -12 && !(x > 8.4 && z < -1.8) && !(Math.abs(x - 8.1) < 1.6 && Math.abs(z) < 4); // 숲, 바위산, 마을, 성, 들판에서 떨어진 곳
  const wild = [
    ...scatter(low ? 12 : 20, () => [(rand() - 0.5) * 30, (rand() - 0.5) * 17 - 0.5], (x, z) => land.shore(x, z) > 0.3 && land.road(x, z) > 0.75 && apart(x, z) && Math.hypot(x + 10.6, z - 6.15) > 2, 1),
    ...[[-14.9, 5.6], [-14.9, 1.6], [-14.8, -2], [-14.4, -4.2], [-12.5, -4.4], [13.4, -2.1], [13.7, -5.4], [8.3, -5.6], [13.2, 1], [13.1, 3.4]].map(([x, z]) => ({ x, z })),
  ];
  const trees = [...woods, ...wild].map((t, i) => ({ ...t, size: (i < woods.length ? 0.46 : 0.52) + hash(t.z, t.x) * 0.2, tint: tints[i % 4], sink: 0.04 }));
  plant(roundTree(low ? 1 : 2), natural({}, 0.028), trees.filter((_, i) => i % 5 < 3), { shadow: true });
  plant(pineTree(), natural({}, 0.02), trees.filter((_, i) => i % 5 >= 3), { shadow: true });
  const caps = scatter(low ? 8 : 16, () => [-2.7 + (rand() - 0.5) * 2.5, (rand() - 0.5) * 10], open, 0.42, woods);
  plant(mushroom(), solid, caps.map((m) => ({ ...m, size: 0.75 + rand() * 0.7 })), { shadow: true });

  // 바위산: 셋째 줄과 넷째 줄 사이
  {
    put([
      [2.6, -2.9, 0.95, 2.1], [3.15, -1.5, 0.82, 1.7], [2.3, -0.7, 1.0, 2.5], [3.05, 0.7, 0.95, 2.2], [2.25, 1.9, 0.85, 1.7], [3.1, 2.8, 0.9, 1.9], [2.45, 3.9, 0.75, 1.3],
    ].map(([x, z, r, h], i) => peakPart(i + 1, r, h, [x, GROUND - 0.05, z])), 0, 0, { y: 0 });
    const stones = scatter(low ? 12 : 26, () => [2.7 + (rand() - 0.5) * 2.5, (rand() - 0.5) * 10], open).map((r) => ({ ...r, size: 0.2 + rand() * 0.3, tint: '#F1DFC2' }));
    plant(rock(), natural({}), stones, { shadow: true });
  }

  // 들판: 넷째 줄과 다섯째 줄 사이. 양과 줄무늬 천막
  {
    const stripe = (x, y, z) => rgb(Math.floor(((Math.atan2(z, x) + Math.PI) / (Math.PI * 2)) * 16 + 0.01) % 2 ? '#FFF9EC' : '#E8574A');
    put([
      { geo: new THREE.CylinderGeometry(0.62, 0.7, 0.72, 16, 1, true), at: [0, 0.36, 0], color: stripe },
      { geo: new THREE.ConeGeometry(0.86, 0.72, 16, 1, true), at: [0, 1.06, 0], color: stripe },
      { geo: new THREE.CylinderGeometry(0.02, 0.02, 0.5, 6), at: [0, 1.62, 0], color: '#8A5F3C' },
      { geo: flat([[0, 0], [0, 0.22], [0.38, 0.11]]), at: [0, 1.64, 0], color: '#FFC93C' },
      { geo: new THREE.PlaneGeometry(0.36, 0.5), at: [0, 0.25, 0.71], color: '#7A3A34' },
    ], 8.1, -2.6, { size: 1.05 });
    const wool = keep(sheep());
    [[7.7, 0.2, 0.4], [8.6, 1, 2.6], [7.8, 2.2, -0.5], [8.5, 3.1, 3.4]].forEach(([x, z, turn], i) => {
      const s = put(wool, x, z, { turn, size: 0.95 });
      movers.push((t) => {
        const k = Math.max(0, Math.sin(t * 0.9 + i * 1.9) - 0.86) / 0.14; // 가끔 폴짝
        s.position.y = land.height(x, z) + 0.16 * Math.abs(Math.sin(k * Math.PI));
        s.rotation.y = turn + 0.25 * Math.sin(t * 0.3 + i * 2);
      });
    });
  }

  // 풀, 꽃, 덤불
  {
    const green = (x, z) => land.shore(x, z) > 0.3 && land.road(x, z) > 0.2 && Math.abs(x - 2.7) > 1.5 && !(Math.abs(x - CASTLE.x) < 2.2 && Math.abs(z - CASTLE.z) < 1.8);
    const spot = () => [(rand() - 0.5) * 31, (rand() - 0.5) * 18 - 0.5];
    const grass = scatter(low ? 260 : 1100, spot, (x, z) => green(x, z) && noise(x * 0.8 + 30, z * 0.8) + rand() * 0.5 > 0.55);
    plant(grassTuft(), natural({ side: THREE.DoubleSide }, 0.22, true), grass.map((b) => ({ ...b, size: 0.55 + rand() * 0.5, tint: tints[Math.floor(rand() * 4)] })));
    const FLOWERS = ['#FFFFFF', '#FF9EBB', '#FFE27A', '#C9A8FF', '#FF8F6B'];
    const flowers = scatter(low ? 70 : 240, spot, (x, z) => green(x, z) && noise(x * 0.9 + 70, z * 0.9) > 0.5, 0.16)
      .map((f) => ({ ...f, size: 0.75 + rand() * 0.5, tint: FLOWERS[Math.floor(noise(f.x * 0.55 + 90, f.z * 0.55) * 4.999)] }));
    plant(petals(), natural({}, 0.16), flowers);
    plant(flowerRest(), natural({}, 0.16), flowers.map(({ tint, ...f }) => f));
    const bushes = scatter(low ? 12 : 24, spot, (x, z) => green(x, z) && land.road(x, z) > 0.5 && !(Math.abs(x - 8.1) < 1.2 && Math.abs(z) < 4), 1.2, trees);
    plant(bush(low ? 1 : 2), natural({}, 0.05), bushes.map((b) => ({ ...b, size: 0.55 + rand() * 0.4, tint: tints[Math.floor(rand() * 4)], sink: 0.03 })), { shadow: true });
  }

  // 성
  {
    const big = 1.16;
    put(castleParts(), CASTLE.x, CASTLE.z, { y: GROUND, size: big });
    const cloth = keep(flat([[0, 0], [0, 0.34], [0.6, 0.17]]));
    const pole = keep(new THREE.CylinderGeometry(0.022, 0.022, 0.6, 6).translate(0, 0.3, 0));
    const wood = keep(new THREE.MeshLambertMaterial({ color: '#8A5F3C' }));
    [[0, -0.5, 4.9, '#FFC93C'], [-1.5, 1.05, 3.2, '#5BB8F0'], [1.5, 1.05, 3.2, '#5BB8F0'], [-1.5, -1.05, 3.8, '#5BB8F0'], [1.5, -1.05, 3.8, '#5BB8F0']].forEach(([x, z, y, color], i) => {
      const c = new THREE.Mesh(cloth, keep(new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide })));
      c.position.y = 0.24;
      const flag = new THREE.Group();
      flag.add(new THREE.Mesh(pole, wood), c);
      flag.position.set(CASTLE.x + x * big, GROUND + y * big, CASTLE.z + z * big);
      flag.scale.setScalar(i ? 0.85 : 1.15);
      group.add(flag);
      movers.push((t) => (c.rotation.y = 0.35 * Math.sin(t * 3 + i * 1.3) - 0.2));
    });
  }

  placeFlag();

  // 위쪽 바다를 오가는 돛단배
  {
    const ship = put(shipParts(), 0, 0, { size: 1.12 });
    movers.push((t) => {
      const a = t * 0.09;
      ship.position.set(-3.2 + Math.sin(a) * 3.4, GROUND + 0.02 + 0.03 * Math.sin(t * 1.7), -9.2 + 0.2 * Math.sin(a * 2));
      ship.rotation.set(0.05 * Math.sin(t * 1.3), (Math.PI / 2) * (1 - clamp(Math.cos(a) * 4, -1, 1)), 0.05 * Math.sin(t * 1.7 + 1));
    });
  }

  // 바다뱀: 등이 물 위로 오르내린다
  {
    const skin = shade('#3E9A78', '#8FE0A8', 0, 0.6);
    const humps = [0.5, 0.42, 0.33].map((r, i) => {
      const thick = 0.17 - i * 0.025;
      return put([
        { geo: new THREE.TorusGeometry(r, thick, 12, 22, Math.PI), color: skin },
        ...[0.28, 0.5, 0.72].map((k) => ({ geo: new THREE.ConeGeometry(0.07, 0.17, 6), at: [Math.cos(k * Math.PI) * (r + thick + 0.03), Math.sin(k * Math.PI) * (r + thick + 0.03), 0], turn: [0, 0, k * Math.PI - Math.PI / 2], color: '#FFC93C' })),
      ], 0, 0);
    });
    const head = put([
      { geo: new THREE.CylinderGeometry(0.15, 0.19, 0.85, 12), at: [0, 0.35, 0], turn: [0, 0, -0.18], color: skin },
      { geo: new THREE.SphereGeometry(1, 14, 10), at: [0.16, 0.85, 0], size: [0.28, 0.2, 0.21], color: '#8FE0A8' },
      { geo: new THREE.SphereGeometry(1, 12, 8), at: [0.38, 0.8, 0], size: [0.16, 0.11, 0.15], color: '#A9ECBB' },
      ...[-1, 1].flatMap((s) => [
        { geo: new THREE.SphereGeometry(0.07, 10, 8), at: [0.22, 0.97, s * 0.13], color: '#FFFFFF' },
        { geo: new THREE.SphereGeometry(0.04, 8, 6), at: [0.26, 0.98, s * 0.165], color: '#1F2430' },
        { geo: new THREE.ConeGeometry(0.08, 0.26, 6), at: [0.02, 1.04, s * 0.15], turn: [s * 0.6, 0, 0.4], color: '#FFC93C' },
      ]),
    ], 0, 0);
    movers.push((t) => {
      const x = 5.6 + Math.sin(t * 0.12) * 1.1;
      const bob = (k) => -0.12 + 0.16 * Math.sin(t * 1.6 - k * 1.1);
      head.position.set(x + 1.15, GROUND + bob(0) - 0.05, -9.15);
      head.rotation.y = -0.5 + 0.3 * Math.sin(t * 0.5);
      humps.forEach((h, i) => h.position.set(x + [0.25, -0.85, -1.81][i], GROUND + bob(i + 1) - 0.03, -9.2));
    });
  }

  // 바위산 위를 도는 작은 용
  {
    const dragon = new THREE.Group();
    const body = new THREE.Mesh(keep(merge(dragonParts())), solid);
    body.castShadow = true;
    dragon.add(body);
    const shape = new THREE.Shape();
    shape.moveTo(0.16, 0).quadraticCurveTo(0.34, 0.55, 0.12, 1.02).quadraticCurveTo(-0.02, 0.78, -0.2, 0.82).quadraticCurveTo(-0.18, 0.56, -0.36, 0.46).quadraticCurveTo(-0.24, 0.24, -0.3, 0);
    const wingShape = keep(new THREE.ShapeGeometry(shape, 8).rotateX(Math.PI / 2));
    const skin = keep(new THREE.MeshLambertMaterial({ color: '#FFB35C', side: THREE.DoubleSide }));
    const wings = [1, -1].map((s) => {
      const wing = new THREE.Mesh(wingShape, skin);
      wing.scale.z = s;
      wing.position.set(0.02, 0.16, s * 0.12);
      wing.castShadow = true;
      dragon.add(wing);
      return wing;
    });
    dragon.scale.setScalar(1);
    group.add(dragon);
    movers.push((t) => {
      const a = t * 0.42;
      dragon.position.set(2.7 + Math.cos(a) * 0.9, GROUND + 3.1 + 0.2 * Math.sin(t * 1.4), 0.3 + Math.sin(a) * 3.1);
      dragon.rotation.set(0.16, -Math.atan2(Math.cos(a) * 3.1, -Math.sin(a) * 0.9), 0, 'YXZ');
      const flap = 0.15 + 0.65 * Math.sin(t * 5.5);
      wings[0].rotation.x = -flap;
      wings[1].rotation.x = flap;
    });
  }

  // 탁자 위의 촛불, 잉크병과 깃펜, 금화
  {
    const candle = { x: -18.9, z: -8.6 };
    put([
      { geo: new THREE.CylinderGeometry(1.15, 0.9, 0.22, 28), at: [0, 0.11, 0], color: '#D9A441' },
      { geo: new THREE.TorusGeometry(1.12, 0.07, 8, 32).rotateX(Math.PI / 2), at: [0, 0.23, 0], color: '#F0C264' },
      { geo: new THREE.CylinderGeometry(0.46, 0.52, 1.9, 22), at: [0, 1.15, 0], color: shade('#F2E1BC', '#FFFBEF', 0.2, 2) },
      ...[[0.42, 1.62, 0.2, 0.5], [-0.3, 1.5, 0.36, 0.7], [0.1, 1.75, 0.46, 0.35]].map(([x, y, z, h]) => ({ geo: new THREE.SphereGeometry(1, 10, 8), at: [x, y, z], size: [0.1, h * 0.6, 0.1], color: '#FFFBEF' })),
      { geo: new THREE.CylinderGeometry(0.03, 0.03, 0.24, 6), at: [0, 2.2, 0], color: '#4A3B34' },
    ], candle.x, candle.z, { y: TABLE });
    const fire = [['#FF9A2E', 0.2, 0.66], ['#FFE27A', 0.12, 0.42]].map(([color, r, h]) => {
      const pts = [...Array(13)].map((_, k) => new THREE.Vector2(r * Math.sin(Math.PI * (k / 12) ** 0.7) * (1 - (k / 12) * 0.35), (k / 12) * h));
      const m = new THREE.Mesh(keep(new THREE.LatheGeometry(pts, 14)), keep(new THREE.MeshBasicMaterial({ color })));
      m.position.set(candle.x, TABLE + 2.22, candle.z + (r < 0.15 ? 0.12 : 0));
      group.add(m);
      return m;
    });
    const glow = new THREE.Mesh(
      keep(new THREE.PlaneGeometry(13, 13).rotateX(-Math.PI / 2)),
      keep(new THREE.ShaderMaterial({
        uniforms: { uTime: time },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'uniform float uTime; varying vec2 vUv; void main() { float r = length(vUv - 0.5) * 2.0; float k = pow(max(0.0, 1.0 - r), 2.0) * (0.34 + 0.04 * sin(uTime * 7.0) + 0.03 * sin(uTime * 11.3)); gl_FragColor = vec4(vec3(1.0, 0.72, 0.32) * k, 1.0); }',
      })),
    );
    glow.position.set(candle.x, TABLE + 0.03, candle.z);
    group.add(glow);
    movers.push((t) => fire.forEach((m, i) => {
      m.scale.y = 1 + 0.12 * Math.sin(t * 7 + i * 2) + 0.06 * Math.sin(t * 13);
      m.rotation.z = 0.07 * Math.sin(t * 4 + i);
    }));

    const ink = { x: 18.9, z: -8.4 };
    put([
      { geo: new THREE.CylinderGeometry(0.72, 0.85, 0.95, 24), at: [0, 0.48, 0], color: shade('#1E3C66', '#3F6BA6', 0, 1) },
      { geo: new THREE.CylinderGeometry(0.4, 0.62, 0.22, 24), at: [0, 1.05, 0], color: '#3F6BA6' },
      { geo: new THREE.TorusGeometry(0.4, 0.08, 10, 26).rotateX(Math.PI / 2), at: [0, 1.18, 0], color: '#D9A441' },
      { geo: new THREE.CircleGeometry(0.38, 24).rotateX(-Math.PI / 2), at: [0, 1.17, 0], color: '#14202F' },
    ], ink.x, ink.z, { y: TABLE });
    const feather = new THREE.Shape();
    feather.moveTo(0, 0).quadraticCurveTo(0.62, 0.9, 0.26, 2.5).quadraticCurveTo(0.1, 3.1, -0.1, 3.3).quadraticCurveTo(-0.46, 2.2, -0.36, 1.2).quadraticCurveTo(-0.26, 0.5, 0, 0);
    const quill = put([
      { geo: new THREE.ShapeGeometry(feather, 14), at: [0, 0.75, 0], color: shade('#F0705A', '#FFE3D6', 0.8, 3.6) },
      { geo: new THREE.CylinderGeometry(0.03, 0.035, 3.7, 6), at: [0, 1.7, 0.01], color: '#FFF6E0' },
    ], ink.x, ink.z, { y: TABLE + 0.5, turn: -0.3 });
    quill.rotation.z = -0.42;

    put([[0, 0, 0], [0.03, 1, 0.02], [-0.04, 2, 0], [0.02, 3, -0.03], [1.02, 0, 0.35], [1.0, 1, 0.38], [0.45, 0, 1.0], [-0.75, 0, 0.75]].flatMap(([x, k, z]) => [
      { geo: new THREE.CylinderGeometry(0.46, 0.46, 0.13, 24), at: [x, 0.07 + k * 0.14, z], color: k % 2 ? '#F6C544' : '#EDB52F' },
      { geo: new THREE.TorusGeometry(0.36, 0.025, 6, 24).rotateX(Math.PI / 2), at: [x, 0.135 + k * 0.14, z], color: '#FFE08A' },
    ]), 12.6, 11.2, { y: TABLE });
  }

  const [cw, cd] = map.cellSize;
  const points = map.cells.flatMap((c, i) => [-1, 1].flatMap((sx) => [-1, 1].map((sz) => new THREE.Vector3(c.x + (sx * cw) / 2, cellTopY(i) + (sz < 0 ? 1.7 : 0), c.z + (sz * cd) / 2))));
  points.push(new THREE.Vector3(CASTLE.x, GROUND + 6, CASTLE.z - 0.5), new THREE.Vector3(-14.5, GROUND + 0.5, 5), new THREE.Vector3(14.5, GROUND, 6)); // 성, 마을, 나침반도 보이게
  return finish(new THREE.Box3().setFromPoints(points), { points, look: new THREE.Vector3(0, 0.6, -0.9) });
}
