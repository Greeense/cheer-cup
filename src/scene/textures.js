// 칸 윗면, 말 메달, 주사위 면에 붙일 그림을 캔버스로 그린다.
import * as THREE from 'three';
import { FONT, CELL_LOOK, cellLabel } from './looks.js';
import { onLang } from '../lang/lang.js';
import { inkOn } from '../data/players.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function toTexture(c, renderer) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1;
  return t;
}

// 칸 윗면: 바탕색, 테두리, 왼쪽 위 번호, 가운데 이름. 크기 비율은 칸(가로:세로)과 같게.
// 언어를 바꾸면 지금 쓰고 있는 칸 그림의 이름을 다시 그린다 (그림을 버리면 목록에서도 뺀다).
const liveCells = new Set();
onLang(() =>
  liveCells.forEach(({ cell, ctx, tex }) => {
    paintCell(ctx, cell);
    tex.needsUpdate = true;
  }),
);

export function cellTexture(cell, [w, h], renderer) {
  const W = 512;
  const c = canvas(W, Math.round((W * h) / w));
  const ctx = c.getContext('2d');
  paintCell(ctx, cell);
  const tex = toTexture(c, renderer);
  const live = { cell, ctx, tex };
  liveCells.add(live);
  tex.addEventListener('dispose', () => liveCells.delete(live));
  return tex;
}

function paintCell(ctx, cell) {
  const lk = CELL_LOOK[cell.type];
  const { width: W, height: H } = ctx.canvas;
  ctx.clearRect(0, 0, W, H);
  const r = 64;
  roundRect(ctx, 6, 6, W - 12, H - 12, r);
  ctx.fillStyle = lk.bg;
  ctx.fill();
  ctx.lineWidth = 12;
  ctx.strokeStyle = lk.bd;
  ctx.stroke();
  ctx.fillStyle = lk.num;
  ctx.font = 'bold 64px ' + FONT;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillText(String(cell.index ?? ''), 34, 22);
  const label = cellLabel(cell);
  ctx.fillStyle = lk.fg;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  let size = label.length > 3 ? 104 : 128;
  ctx.font = 'bold ' + size + 'px ' + FONT;
  while (ctx.measureText(label).width > W - 90 && size > 60) {
    size -= 6;
    ctx.font = 'bold ' + size + 'px ' + FONT;
  }
  ctx.fillText(label, W / 2, H / 2 + 18);
}

// 말 머리 메달 앞면: 사진이 있으면 사진, 없으면 말 색 + 이름 첫 글자.
export function medalTexture(player, renderer, onUpdate) {
  const S = 256;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  const draw = (img) => {
    ctx.clearRect(0, 0, S, S);
    ctx.save();
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S / 2 - 2, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = player.color;
    ctx.fillRect(0, 0, S, S);
    if (img) {
      ctx.drawImage(img, 0, 0, S, S);
    } else {
      ctx.fillStyle = inkOn(player.color); // 노랑·분홍 말은 진한 글자
      ctx.font = 'bold 150px ' + FONT;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText([...player.name][0], S / 2, S / 2 + 10);
    }
    ctx.restore();
    ctx.beginPath();
    ctx.arc(S / 2, S / 2, S / 2 - 9, 0, Math.PI * 2);
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.stroke();
  };
  draw(null);
  const tex = toTexture(c, renderer);
  if (player.photo) {
    const img = new Image();
    img.onload = () => {
      draw(img);
      tex.needsUpdate = true;
      onUpdate?.();
    };
    img.src = player.photo;
  }
  return tex;
}

// 주사위 한 면: 흰 바탕에 점. 1은 빨간 점 (시안과 같음).
const PIP_LAYOUT = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
export function diceFaceTexture(n, renderer) {
  const S = 256;
  const c = canvas(S, S);
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = n === 1 ? '#D9411E' : '#1F2430';
  const step = S / 4;
  const rad = n === 1 ? 34 : 25;
  for (const k of PIP_LAYOUT[n]) {
    const x = step * (1 + (k % 3));
    const y = step * (1 + Math.floor(k / 3));
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }
  return toTexture(c, renderer);
}
