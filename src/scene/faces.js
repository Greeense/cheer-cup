// 컵 말의 얼굴 그림 (눈, 입, 볼). 캔버스에 그려서 컵 벽에 인쇄한 것처럼 붙인다 (cup.js의 faceGeometry).
// 2026-12-21: 전에는 눈을 하얀 공으로 만들어 벽에 붙였는데 떡을 얹어 놓은 것처럼 튀어나와 보여서 (승은 의견) 그림으로 바꾸고,
//   표정 8가지를 고를 수 있게 했다 (src/data/faces.js).
// 그림 한 장을 위에서부터 칸으로 나눈다: 0 평소, 1 눈 깜빡임, 2 깜짝 놀람(뒤로 갈 때). cup.js가 칸을 바꿔 가며 보여 준다.
// 좌표: x는 컵 정면 가운데에서 옆으로 벽을 따라 잰 거리, y는 컵 바닥부터의 높이 (cup.js와 같은 단위). y는 위가 +다.
import * as THREE from 'three';

const FW = 512; // 한 칸 너비 (px)
const FH = 256; // 한 칸 높이 (px)
const SCALE = 440; // 컵 크기 1이 몇 px인지
const FRAMES = 4; // 그림 한 장의 칸 수 (넷째 칸은 비워 둔다. 크기를 2의 거듭제곱으로 맞추려고)
export const FACE_SIZE = { w: FW / SCALE, h: FH / SCALE, bottom: 0.15 }; // 컵 벽에 붙이는 판의 크기와 아래 끝 높이
const TOP = FACE_SIZE.bottom + FACE_SIZE.h;

// 칸 번호 → 그림을 얼마나 올려서 보여 줄지 (texture.offset.y)
export const faceFrame = (k) => 1 - (k + 1) / FRAMES;

const PUPIL = '#15171D';
const LINE = '#2A1A1E'; // 감은 눈, 고양이 입 같은 선
const MOUTH = '#4A1620';
const TONGUE = '#FF8FA0';
const HEART = '#FF4D6D';
const SHADES = '#1B1E27';
const EYE = { x: 0.2, y: 0.5 }; // 눈 가운데 (왼쪽 눈은 x가 -)
const MOUTH_Y = 0.29;

// 표정마다 눈(왼쪽, 오른쪽)과 입. 왼쪽·오른쪽은 화면에서 본 쪽이다.
const LOOKS = {
  smile: { eyes: ['round', 'round'], mouth: 'open' },
  happy: { eyes: ['happy', 'happy'], mouth: 'grin' },
  cat: { eyes: ['round', 'round'], mouth: 'cat' },
  kiss: { eyes: ['closed', 'closed'], mouth: 'kiss' },
  wink: { eyes: ['round', 'happy'], mouth: 'open' },
  tongue: { eyes: ['squeeze', 'squeeze'], mouth: 'tongue' },
  love: { eyes: ['heart', 'heart'], mouth: 'open' },
  cool: { eyes: ['shades', 'shades'], mouth: 'smirk' },
};
const OPEN = ['round', 'heart']; // 깜빡일 때 감는 눈

const ellipse = (ctx, x, y, rx, ry) => {
  ctx.beginPath();
  ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
};
const fill = (ctx, color) => {
  ctx.fillStyle = color;
  ctx.fill();
};
const stroke = (ctx, width, color = LINE) => {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();
};
const arc = (ctx, x, y, r, from, to) => {
  ctx.beginPath();
  ctx.arc(x, y, r, (from * Math.PI) / 180, (to * Math.PI) / 180);
};
function heart(ctx, x, y, size) {
  ctx.beginPath();
  ctx.moveTo(x, y - size);
  ctx.bezierCurveTo(x - size * 0.35, y - size * 0.62, x - size * 1.05, y - size * 0.15, x - size * 0.95, y + size * 0.38);
  ctx.bezierCurveTo(x - size * 0.86, y + size * 0.86, x - size * 0.22, y + size * 0.98, x, y + size * 0.52);
  ctx.bezierCurveTo(x + size * 0.22, y + size * 0.98, x + size * 0.86, y + size * 0.86, x + size * 0.95, y + size * 0.38);
  ctx.bezierCurveTo(x + size * 1.05, y - size * 0.15, x + size * 0.35, y - size * 0.62, x, y - size);
  ctx.closePath();
}

// 눈 하나. s: 왼쪽 -1, 오른쪽 1
const EYES = {
  round(ctx, s, rim) {
    const x = s * EYE.x;
    ellipse(ctx, x, EYE.y, 0.145, 0.185);
    fill(ctx, '#FFFFFF');
    stroke(ctx, 0.012, rim);
    ellipse(ctx, x - s * 0.015, EYE.y - 0.015, 0.09, 0.12);
    fill(ctx, PUPIL);
    ellipse(ctx, x - 0.03, EYE.y + 0.04, 0.032, 0.04);
    fill(ctx, '#FFFFFF');
    ellipse(ctx, x + 0.03, EYE.y - 0.06, 0.016, 0.02);
    fill(ctx, '#FFFFFF');
  },
  // 깜짝 놀란 눈: 더 크게 뜨고 눈동자는 작게
  wow(ctx, s, rim) {
    const x = s * EYE.x;
    ellipse(ctx, x, EYE.y + 0.01, 0.158, 0.2);
    fill(ctx, '#FFFFFF');
    stroke(ctx, 0.012, rim);
    ellipse(ctx, x, EYE.y, 0.06, 0.075);
    fill(ctx, PUPIL);
    ellipse(ctx, x - 0.018, EYE.y + 0.025, 0.02, 0.025);
    fill(ctx, '#FFFFFF');
  },
  // 웃으며 감은 눈 ^
  happy(ctx, s) {
    arc(ctx, s * EYE.x, EYE.y - 0.07, 0.105, 25, 155);
    stroke(ctx, 0.036);
  },
  // 살며시 감은 눈 ‿
  closed(ctx, s) {
    arc(ctx, s * EYE.x, EYE.y + 0.04, 0.1, 205, 335);
    stroke(ctx, 0.032);
  },
  // 질끈 감은 눈 > <
  squeeze(ctx, s) {
    const x = s * EYE.x;
    ctx.beginPath();
    ctx.moveTo(x + s * 0.07, EYE.y + 0.07);
    ctx.lineTo(x - s * 0.065, EYE.y);
    ctx.lineTo(x + s * 0.07, EYE.y - 0.07);
    stroke(ctx, 0.036);
  },
  heart(ctx, s) {
    const x = s * EYE.x;
    heart(ctx, x, EYE.y - 0.005, 0.14);
    fill(ctx, HEART);
    stroke(ctx, 0.018, '#FFFFFF'); // 빨간 컵 위에서도 보이게 흰 테두리
    ellipse(ctx, x - 0.06, EYE.y + 0.05, 0.026, 0.034);
    fill(ctx, '#FFFFFF');
  },
  // 선글라스 알 하나 (오른쪽 알을 그릴 때 코걸이도 그린다)
  shades(ctx, s) {
    const x = s * EYE.x;
    const top = EYE.y + 0.085;
    ctx.beginPath();
    ctx.moveTo(x - 0.17, top);
    ctx.lineTo(x + 0.17, top);
    ctx.bezierCurveTo(x + 0.18, EYE.y - 0.06, x + 0.11, EYE.y - 0.135, x, EYE.y - 0.135);
    ctx.bezierCurveTo(x - 0.11, EYE.y - 0.135, x - 0.18, EYE.y - 0.06, x - 0.17, top);
    ctx.closePath();
    fill(ctx, SHADES);
    // 반짝이는 줄
    ctx.save();
    ctx.clip();
    ctx.beginPath();
    ctx.moveTo(x - 0.1, top);
    ctx.lineTo(x - 0.02, top);
    ctx.lineTo(x - 0.13, EYE.y - 0.14);
    ctx.lineTo(x - 0.21, EYE.y - 0.14);
    ctx.closePath();
    fill(ctx, 'rgba(255,255,255,0.32)');
    ctx.restore();
    // 다리
    ctx.beginPath();
    ctx.moveTo(x + s * 0.165, top - 0.012);
    ctx.lineTo(x + s * 0.27, top + 0.02);
    stroke(ctx, 0.026, SHADES);
    if (s > 0) {
      ctx.beginPath();
      ctx.moveTo(-0.04, top - 0.012);
      ctx.lineTo(0.04, top - 0.012);
      stroke(ctx, 0.03, SHADES);
    }
  },
};

// 입
const MOUTHS = {
  // 벌린 입 (D) 과 혀
  open: (ctx) => openMouth(ctx, 0.085, 0.085),
  grin: (ctx) => openMouth(ctx, 0.12, 0.105),
  // 고양이 입 ω (:3)
  cat(ctx) {
    ctx.beginPath();
    ctx.arc(-0.042, MOUTH_Y + 0.02, 0.042, Math.PI, Math.PI * 2);
    ctx.arc(0.042, MOUTH_Y + 0.02, 0.042, Math.PI, Math.PI * 2);
    stroke(ctx, 0.026);
  },
  // 뽀뽀하는 입 '3'과 작은 하트
  kiss(ctx) {
    const y = MOUTH_Y + 0.01;
    ctx.beginPath();
    ctx.moveTo(-0.03, y + 0.065);
    ctx.bezierCurveTo(0.055, y + 0.085, 0.06, y + 0.005, 0, y);
    ctx.bezierCurveTo(0.06, y - 0.005, 0.055, y - 0.085, -0.03, y - 0.065);
    stroke(ctx, 0.028, MOUTH);
    heart(ctx, 0.15, y + 0.075, 0.05);
    fill(ctx, HEART);
  },
  // 메롱: 웃는 입 밖으로 혀
  tongue(ctx) {
    ellipse(ctx, 0.035, MOUTH_Y - 0.065, 0.048, 0.055);
    fill(ctx, TONGUE);
    ctx.beginPath();
    ctx.moveTo(0.035, MOUTH_Y - 0.035);
    ctx.lineTo(0.035, MOUTH_Y - 0.08);
    stroke(ctx, 0.01, '#E0607A');
    arc(ctx, 0, MOUTH_Y + 0.075, 0.105, 212, 328);
    stroke(ctx, 0.028, MOUTH);
  },
  // 씩 웃는 입
  smirk(ctx) {
    arc(ctx, 0.02, MOUTH_Y + 0.085, 0.11, 238, 322);
    stroke(ctx, 0.028, MOUTH);
  },
  // 놀라서 동그랗게 벌린 입
  o(ctx) {
    ellipse(ctx, 0, MOUTH_Y - 0.005, 0.045, 0.056);
    fill(ctx, MOUTH);
  },
};
function openMouth(ctx, rx, ry) {
  ctx.beginPath();
  ctx.ellipse(0, MOUTH_Y, rx, ry, 0, Math.PI, Math.PI * 2);
  ctx.closePath();
  fill(ctx, MOUTH);
  ctx.save();
  ctx.clip();
  ellipse(ctx, 0, MOUTH_Y - ry * 0.95, rx * 0.56, ry * 0.5);
  fill(ctx, TONGUE);
  ctx.restore();
}

// 얼굴 하나를 그린다. kind: 0 평소, 1 깜빡임, 2 깜짝
function drawFace(ctx, faceId, kind, color, cheeks = true) {
  const look = LOOKS[faceId] ?? LOOKS.smile;
  const tone = new THREE.Color(color);
  const rim = '#' + tone.clone().lerp(new THREE.Color('#1C2B4A'), 0.35).getHexString();
  if (cheeks) {
    const blush = '#' + tone.clone().lerp(new THREE.Color('#FFB3C0'), 0.75).getHexString();
    for (const s of [-1, 1]) {
      ellipse(ctx, s * 0.44, 0.33, 0.075, 0.05);
      fill(ctx, blush);
    }
  }
  look.eyes.forEach((eye, i) => {
    const s = i ? 1 : -1;
    const name = kind === 2 ? 'wow' : kind === 1 && OPEN.includes(eye) ? 'closed' : eye;
    EYES[name](ctx, s, rim);
  });
  MOUTHS[kind === 2 ? 'o' : look.mouth](ctx);
}

// 컵 말 하나의 얼굴 그림. renderer는 비스듬히 볼 때 또렷하게 하려고 받는다.
export function faceTexture(faceId, color, renderer) {
  const canvas = document.createElement('canvas');
  canvas.width = FW;
  canvas.height = FH * FRAMES;
  const ctx = canvas.getContext('2d');
  for (const kind of [0, 1, 2]) {
    ctx.setTransform(SCALE, 0, 0, -SCALE, FW / 2, kind * FH + TOP * SCALE);
    drawFace(ctx, faceId, kind, color);
  }
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.repeat.set(1, 1 / FRAMES);
  map.offset.y = faceFrame(0);
  map.anisotropy = Math.min(8, renderer?.capabilities?.getMaxAnisotropy?.() ?? 1);
  return map;
}

// 컵 고르기 창의 표정 단추에 넣는 작은 그림 (컵 색 바탕). 한 번 그린 것은 다시 그리지 않는다.
const icons = new Map();
export function faceIcon(faceId, color) {
  const key = faceId + color;
  if (!icons.has(key)) {
    const size = 200;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, size, size);
    const scale = size / 0.9;
    ctx.setTransform(scale, 0, 0, -scale, size / 2, size / 2 + 0.425 * scale);
    drawFace(ctx, faceId, 0, color, false);
    icons.set(key, canvas.toDataURL());
  }
  return icons.get(key);
}
