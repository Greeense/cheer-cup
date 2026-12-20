// 들판 길 맵. 칸 자리와 높이는 src/data/maps/field.json에서 가져오고, 둘레를 들판으로 꾸민다:
// 언덕, 연못, 흙길, 나무·풀·꽃, 풍차, 흔들리는 바람, 지나가는 구름 그림자.
import * as THREE from 'three';
import {
  GROUND, clamp, lerp, smoothstep, rgb, seeded, hash, noise, roadRects, roadDistance, merge, shade,
  roundTree, pineTree, bush, rock, grassTuft, petals, flowerRest, grassTexture, roadTexture, waterShader, createKit, scatter,
} from './mapkit.js';

const WATER = GROUND - 0.13;

// ---------- 땅 모양 ----------

// 연못 가장자리까지의 거리 (안쪽이면 음수). 오른쪽 연못에서 길 사이로 시냇물이 들어온다
function pondDistance(x, z) {
  const wob = (noise(x * 0.8 + 9, z * 0.8) - 0.5) * 0.5;
  const px = (x - 12.9) / 3.7;
  const pz = (z - 0.5) / 3.1;
  const pool = (Math.hypot(px, pz) - 1) * 3.1 + wob;
  const t = clamp((x + 1.6) / 12, 0, 1); // 시냇물: 왼쪽 끝으로 갈수록 좁아진다
  const cx = lerp(-1.6, 10.4, t);
  const bend = Math.sin(x * 0.95) * 0.12;
  const stream = Math.hypot(x - cx, z - bend) - lerp(0.26, 0.6, t);
  const k = 0.8;
  const h = clamp(0.5 + (stream - pool) / (2 * k), 0, 1);
  return lerp(stream, pool, h) - k * h * (1 - h);
}

function createLand(map) {
  const rects = roadRects(map);
  const road = roadDistance(rects);
  const height = (x, z) => {
    const away = road(x, z);
    const free = smoothstep(away, 0.15, 1.1);
    let h = free * (noise(x * 0.75, z * 0.75) * 0.34 - 0.04);
    // 보드 밖으로 갈수록 언덕이 높아진다. 카메라가 있는 앞쪽(z가 큰 쪽)은 낮게 둔다
    const out = Math.max(Math.abs(x) - 9.4, -z - 8.2, (z - 8.4) * 0.5);
    const front = 1 - 0.75 * smoothstep(z, 4, 12);
    h += smoothstep(out, 0, 10) * front * (0.9 + 5.2 * smoothstep(noise(x * 0.19 + 3, z * 0.19 + 7), 0.25, 0.85)) + smoothstep(out, 0, 4) * noise(x * 0.4, z * 0.4) * 0.5;
    const pond = pondDistance(x, z);
    h = lerp(h, 0.02, smoothstep(-pond, -2.6, -0.2) * smoothstep(away, 0, 0.3)); // 물가는 평평하게
    h -= smoothstep(-pond, -0.3, 0.7) * 0.8;
    return GROUND + h;
  };
  return { rects, road, height };
}

// ---------- 들판 만들기 ----------

export function buildMeadow(map, cells, renderer, { quality = 'high' } = {}) {
  const low = quality === 'low';
  const land = createLand(map);
  const { group, keep, movers, time, anisotropy, natural, placeCells, plant, placeFlag, finish } = createKit(map, cells, renderer, { quality, height: land.height });

  // 땅: 가운데는 촘촘하고 멀리 갈수록 성긴 그물
  {
    const [nx, nz] = low ? [110, 84] : [170, 132];
    const spread = (u, near, far) => Math.sign(u) * (near * Math.abs(u) + far * Math.abs(u) ** 4);
    const g = keep(new THREE.PlaneGeometry(2, 2, nx, nz).rotateX(-Math.PI / 2));
    const p = g.attributes.position;
    const uv = g.attributes.uv;
    const color = new Float32Array(p.count * 3);
    const [a, b, deep, sand, far] = ['#93CC68', '#B4DE7C', '#78B85A', '#E8D6A2', '#A9D486'].map(rgb);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = spread(p.getX(i), 20, 60);
      const z = spread(p.getZ(i), 15, 50);
      const y = land.height(x, z);
      p.setXYZ(i, x, y, z);
      uv.setXY(i, x / 4, z / 4);
      const n = noise(x * 0.33 + 20, z * 0.33);
      c.copy(a).lerp(b, smoothstep(n, 0.45, 0.8)).lerp(deep, smoothstep(noise(x * 0.5, z * 0.5 + 40), 0.6, 0.9) * 0.8);
      c.lerp(deep, 0.5 * (1 - smoothstep(land.road(x, z), 0.1, 0.8))); // 길가는 조금 짙게
      c.lerp(far, smoothstep(y, 2, 5) * 0.6);
      c.lerp(sand, 1 - smoothstep(pondDistance(x, z), 0.05, 0.42)); // 물가 모래
      color.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(color, 3));
    g.computeVertexNormals();
    const tex = keep(grassTexture());
    tex.anisotropy = anisotropy;
    const mesh = new THREE.Mesh(g, natural({ map: tex }));
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  // 흙길: 땅 위에 덮는 얇은 그림 한 장
  {
    const [w, d] = [map.board.width + 1, map.board.depth + 1];
    const tex = keep(roadTexture(land, w, d, low ? 60 : 110));
    tex.anisotropy = anisotropy;
    const g = keep(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2));
    const mat = natural({ vertexColors: false, map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    const mesh = new THREE.Mesh(g, mat);
    mesh.position.y = GROUND + 0.03;
    mesh.receiveShadow = true;
    group.add(mesh);
  }

  placeCells();

  const rand = seeded(20261220);
  const within = (w, d, cz = 0) => () => [(rand() - 0.5) * w, (rand() - 0.5) * d + cz];
  const inBoard = (x, z, pad = 0) => Math.abs(x) < map.board.width / 2 + pad && Math.abs(z) < map.board.depth / 2 + pad;

  // 나무: 보드 밖에만. 카메라 앞(아래쪽)은 비워서 칸과 말을 가리지 않게 한다
  const mill = { x: -11.1, z: -1.3 }; // "나가기" 버튼에 가리지 않는 자리
  const trees = scatter(low ? 60 : 130, within(74, 52, -8), (x, z) => {
    if (inBoard(x, z, 1.9) || pondDistance(x, z) < 1.2) return false;
    if (z > 7 && Math.abs(x) < 15) return false;
    return noise(x * 0.16 + 5, z * 0.16) > (Math.abs(x) < 16 && z > -14 ? 0.38 : 0.3);
  }, 1.75, [{ ...mill }, { x: mill.x + 1.2, z: mill.z + 2.2 }]);
  const tints = ['#FFFFFF', '#F3FFD9', '#E2F5E0', '#FFF6D0'];
  trees.forEach((t, i) => Object.assign(t, { size: 0.85 + hash(t.z, t.x) * 0.55, tint: tints[i % 4], sink: 0.08 }));
  const pines = trees.filter((t) => noise(t.x * 0.12 + 50, t.z * 0.12) > 0.52);
  const rounds = trees.filter((t) => !pines.includes(t));
  plant(roundTree(low ? 1 : 2), natural({}, 0.028), rounds, { shadow: true });
  plant(pineTree(), natural({}, 0.02), pines, { shadow: true });

  // 풀숲: 길 사이와 보드 둘레
  const bushes = scatter(low ? 26 : 46, within(26, 22, -1), (x, z) => land.road(x, z) > 0.5 && pondDistance(x, z) > 0.7 && z < 8.4, 1.15, [{ ...mill }]);
  bushes.forEach((b) => Object.assign(b, { size: 0.75 + rand() * 0.6, tint: tints[Math.floor(rand() * 4)], sink: 0.03 }));
  plant(bush(low ? 1 : 2), natural({}, 0.05), bushes, { shadow: true });

  // 바위: 물가와 들판
  const rocks = [
    ...scatter(low ? 10 : 20, within(16, 9, 0.5), (x, z) => Math.abs(pondDistance(x, z) - 0.12) < 0.12 && land.road(x, z) > 0.3).map((r) => ({ ...r, size: 0.3 + rand() * 0.45 })),
    ...scatter(low ? 8 : 16, within(34, 26, -2), (x, z) => !inBoard(x, z, 0.8) && pondDistance(x, z) > 1).map((r) => ({ ...r, size: 0.6 + rand() * 0.9 })),
  ];
  plant(rock(), natural({}), rocks, { shadow: true });
  // 길가의 조약돌
  const pebbles = scatter(low ? 60 : 170, within(18, 16), (x, z) => Math.abs(land.road(x, z) - 0.1) < 0.1 && pondDistance(x, z) > 0.2);
  plant(rock(), natural({}), pebbles.map((r) => ({ ...r, size: 0.1 + rand() * 0.14 })), { shadow: false });

  // 풀잎: 몰려 나게 하고, 길 위와 물속에는 심지 않는다. 물가에는 키 큰 풀
  const meadow = (x, z) => land.road(x, z) > 0.12 && pondDistance(x, z) > 0.35;
  const blades = scatter(low ? 700 : 3600, within(34, 27, -1.5), (x, z) => meadow(x, z) && noise(x * 0.7 + 30, z * 0.7) + rand() * 0.5 > 0.62);
  const reeds = scatter(low ? 30 : 90, within(18, 10, 0.5), (x, z) => Math.abs(pondDistance(x, z) - 0.2) < 0.15 && land.road(x, z) > 0.3 && noise(x * 1.3, z * 1.3 + 8) > 0.5);
  const grassMat = natural({ side: THREE.DoubleSide }, 0.22, true);
  plant(grassTuft(), grassMat, [
    ...blades.map((b) => ({ ...b, size: 0.7 + rand() * 0.65, tint: tints[Math.floor(rand() * 4)] })),
    ...reeds.map((b) => ({ ...b, size: [1.2, 2 + rand() * 1.1, 1.2], tint: '#DDF0C4' })),
  ]);

  // 꽃: 한곳에 같은 색끼리 모여 핀다
  const FLOWERS = ['#FFFFFF', '#FF9EBB', '#FFE27A', '#C9A8FF', '#FF8F6B'];
  const flowers = scatter(low ? 110 : 420, within(28, 22, -1), (x, z) => meadow(x, z) && land.road(x, z) > 0.25 && noise(x * 0.9 + 70, z * 0.9) > 0.6, 0.16)
    .map((f) => ({ ...f, size: 0.85 + rand() * 0.55, tint: FLOWERS[Math.floor(noise(f.x * 0.55 + 90, f.z * 0.55) * 4.999)] }));
  plant(petals(), natural({}, 0.16), flowers);
  plant(flowerRest(), natural({}, 0.16), flowers.map(({ tint, ...f }) => f));

  // 연못
  {
    const [w, d, cx, cz] = [21, 9, 7.2, 0.5];
    const g = keep(new THREE.PlaneGeometry(w, d, w * 6, d * 6).rotateX(-Math.PI / 2).translate(cx, WATER, cz));
    const p = g.attributes.position;
    g.setAttribute('depth', new THREE.BufferAttribute(Float32Array.from({ length: p.count }, (_, i) => WATER - land.height(p.getX(i), p.getZ(i))), 1));
    group.add(new THREE.Mesh(g, keep(new THREE.ShaderMaterial(waterShader(time)))));

    const pad = new THREE.CircleGeometry(0.3, 18, 0.25, Math.PI * 2 - 0.5).rotateX(-Math.PI / 2);
    const pads = scatter(low ? 6 : 13, within(9, 7, 0.5), () => true, 0.75).map(({ x, z }) => ({ x: x + 12.9, z })).filter(({ x, z }) => pondDistance(x, z) < -0.45);
    plant(merge([{ geo: pad, color: '#5FB05A' }]), natural({}), pads.map((l) => ({ ...l, y: WATER + 0.02, size: 0.75 + rand() * 0.6 })));
    plant(petals(), natural({}), pads.filter((_, i) => i % 3 === 0).map((l) => ({ ...l, y: WATER - 0.32, size: 1.6, tint: '#FFC4DA' })));
  }

  // 오리 두 마리가 연못을 천천히 돈다
  {
    const duck = keep(merge([
      { geo: new THREE.SphereGeometry(1, 16, 12), at: [0, 0.1, 0], size: [0.3, 0.17, 0.2], color: '#FFFDF4' },
      { geo: new THREE.ConeGeometry(0.1, 0.22, 10), at: [-0.3, 0.2, 0], turn: [0, 0, 1.0], color: '#FFFDF4' },
      { geo: new THREE.SphereGeometry(0.125, 14, 10), at: [0.22, 0.34, 0], color: '#FFFDF4' },
      { geo: new THREE.ConeGeometry(0.05, 0.14, 8), at: [0.38, 0.32, 0], turn: [0, 0, -Math.PI / 2], size: [1, 1, 1.3], color: '#FF9B2E' },
      ...[-1, 1].map((s) => ({ geo: new THREE.SphereGeometry(0.02, 6, 5), at: [0.3, 0.37, s * 0.07], color: '#2A2320' })),
    ]));
    const mat = natural({});
    [[0, 1], [2.6, 0.72]].forEach(([phase, r]) => {
      const mesh = new THREE.Mesh(duck, mat);
      mesh.scale.setScalar(1.25 * (r < 1 ? 0.85 : 1));
      mesh.castShadow = true;
      group.add(mesh);
      movers.push((t) => {
        const a = t * 0.13 + phase;
        mesh.position.set(12.6 + Math.cos(a) * 2.1 * r, WATER + 0.02 * Math.sin(t * 2 + phase), 0.5 + Math.sin(a) * 1.6 * r);
        mesh.rotation.set(0.04 * Math.sin(t * 2.3 + phase), -Math.atan2(Math.cos(a) * 1.6, -Math.sin(a) * 2.1), 0);
      });
    });
  }

  // 풍차
  {
    const tower = merge([
      { geo: new THREE.CylinderGeometry(1.02, 1.12, 0.5, 20), at: [0, 0.2, 0], color: '#B9B3A3' },
      { geo: new THREE.CylinderGeometry(0.66, 0.98, 2.5, 20), at: [0, 1.65, 0], color: shade('#EBDCBD', '#FFF8E6', 0.4, 2.6) },
      { geo: new THREE.CylinderGeometry(0.8, 0.8, 0.1, 20), at: [0, 2.93, 0], color: '#A9472F' },
      { geo: new THREE.ConeGeometry(0.82, 0.95, 20), at: [0, 3.44, 0], color: shade('#C9492C', '#EE7B50', 2.9, 3.9) },
      { geo: new THREE.BoxGeometry(0.5, 0.85, 0.12), at: [0, 0.82, 0.95], turn: [-0.12, 0, 0], color: '#8A5A3C' },
      { geo: new THREE.CylinderGeometry(0.17, 0.17, 0.1, 14), at: [0, 1.85, 0.82], turn: [Math.PI / 2 - 0.12, 0, 0], color: '#7FB6D6' },
      { geo: new THREE.CylinderGeometry(0.09, 0.09, 0.55, 10), at: [0, 2.6, 0.85], turn: [Math.PI / 2, 0, 0], color: '#7A5238' },
    ]);
    const sails = merge([0, 1, 2, 3].flatMap((k) => {
      const a = (k * Math.PI) / 2;
      const at = (r, side) => [Math.cos(a) * r - Math.sin(a) * side, Math.sin(a) * r + Math.cos(a) * side, 0];
      return [
        { geo: new THREE.BoxGeometry(1.95, 0.09, 0.08), at: at(0.97, 0), turn: [0, 0, a], color: '#8A5A3C' },
        { geo: new THREE.BoxGeometry(1.4, 0.46, 0.04), at: at(1.2, 0.25), turn: [0, 0, a], color: '#FFF6E0' },
        ...[0.75, 1.2, 1.65].map((r) => ({ geo: new THREE.BoxGeometry(0.05, 0.46, 0.07), at: at(r, 0.25), turn: [0, 0, a], color: '#B98A5E' })),
      ];
    }));
    const house = new THREE.Group();
    const mat = natural({});
    const body = new THREE.Mesh(keep(tower), mat);
    const wheel = new THREE.Mesh(keep(sails), mat);
    wheel.position.set(0, 2.6, 1.12);
    body.castShadow = wheel.castShadow = true;
    body.receiveShadow = true;
    house.add(body, wheel);
    house.position.set(mill.x, land.height(mill.x, mill.z) - 0.1, mill.z);
    house.rotation.y = 0.45;
    group.add(house);
    movers.push((t) => (wheel.rotation.z = -t * 0.55));
  }

  placeFlag();

  // 나비: 꽃 위를 날아다닌다
  if (!low) {
    const wing = new THREE.Shape();
    wing.moveTo(0, 0.02).bezierCurveTo(0.06, 0.26, 0.3, 0.26, 0.24, 0.06).quadraticCurveTo(0.2, 0, 0.1, 0);
    wing.bezierCurveTo(0.24, -0.03, 0.2, -0.22, 0.09, -0.17).quadraticCurveTo(0.02, -0.12, 0, -0.03);
    const trunk = keep(new THREE.SphereGeometry(0.03, 8, 6).scale(0.7, 0.7, 3.6));
    const dark = keep(new THREE.MeshLambertMaterial({ color: '#4A3B34' }));
    const g = keep(new THREE.ShapeGeometry(wing, 5).rotateX(-Math.PI / 2));
    ['#FFFFFF', '#FFD84D', '#FF9EBB', '#A8D8FF', '#FFFFFF'].forEach((color, i) => {
      const mat = keep(new THREE.MeshLambertMaterial({ color, side: THREE.DoubleSide }));
      const fly = new THREE.Group();
      fly.add(new THREE.Mesh(trunk, dark));
      const wings = [1, -1].map((s) => {
        const w = new THREE.Mesh(g, mat);
        w.scale.x = s;
        fly.add(w);
        return w;
      });
      group.add(fly);
      const home = [[-2.4, -3.8], [2.2, 3.8], [-3.4, 3.8], [-9.4, 3.2], [3.4, -8.6]][i];
      movers.push((t) => {
        const a = t * (0.35 + i * 0.04) + i * 2;
        fly.position.set(home[0] + Math.sin(a) * 1.6 + Math.sin(a * 2.7) * 0.4, GROUND + 0.95 + Math.sin(t * 1.7 + i) * 0.22, home[1] + Math.cos(a * 1.3) * 0.6);
        fly.rotation.y = a * 1.2 + Math.sin(t + i);
        const flap = 0.1 + 0.8 * Math.abs(Math.sin(t * 7 + i));
        wings[0].rotation.z = flap;
        wings[1].rotation.z = -flap;
      });
    });
  }

  return finish(new THREE.Box3(
    new THREE.Vector3(-map.board.width / 2, 0, -map.board.depth / 2),
    new THREE.Vector3(map.board.width / 2, GROUND + 2.2, map.board.depth / 2),
  ));
}
