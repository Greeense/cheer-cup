// 효과음 틀기와 끄기. 소리를 만드는 법은 recipes.js에 있다.
// 브라우저는 사람이 화면을 한 번 누르기 전에는 소리를 못 내게 한다. 그래서 처음 누를 때 소리를 켠다 (mountSound).
// 소리가 안 나는 기기여도 게임은 그대로 돼야 하므로, 여기서 난 오류는 밖으로 내보내지 않는다.
import { instruments, RECIPES } from './recipes.js';

const KEY = 'board-talk:sound'; // 이 기기에서 소리를 껐으면 'off'
const VOLUME = 1; // 효과음 전체의 크기

let box = null; // { ctx, out, hall, hiss }: 소리 내는 기계. 처음 누를 때 만든다
let on = true;
try {
  on = localStorage.getItem(KEY) !== 'off';
} catch {} // 저장을 막아 둔 브라우저: 켜진 채로 둔다

export const played = []; // 확인용(#debug): 최근에 낸 소리 이름

// 소리 내는 기계 하나. ctx는 화면에서는 AudioContext, 시험할 때는 OfflineAudioContext
export function soundBox(ctx) {
  const out = ctx.createGain();
  out.gain.value = VOLUME;
  // 여러 소리가 겹쳐도 찢어지지 않게 큰 소리를 눌러 준다
  const squeeze = ctx.createDynamicsCompressor();
  squeeze.threshold.value = -14;
  squeeze.ratio.value = 6;
  squeeze.attack.value = 0.002;
  squeeze.release.value = 0.15;
  out.connect(squeeze).connect(ctx.destination);

  const fill = (seconds, channels, shape) => {
    const b = ctx.createBuffer(channels, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    for (let c = 0; c < channels; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * shape(i / d.length);
    }
    return b;
  };
  const hiss = fill(2, 1, () => 1);
  // 작은 방에서 나는 것 같은 울림
  const hall = ctx.createConvolver();
  hall.buffer = fill(0.9, 2, (t) => (1 - t) ** 3);
  hall.connect(out);
  return { ctx, out, hall, hiss };
}

export function playIn({ ctx, out, hall, hiss }, name, values, at = ctx.currentTime + 0.005) {
  const { play: make, loud } = RECIPES[name];
  make(instruments(ctx, out, hall, hiss, at, loud), values);
}

// 소리 내기. 꺼 두었거나 아직 화면을 누른 적이 없으면 아무 일도 하지 않는다 (나중에 몰아서 나지 않게)
export function play(name, values) {
  if (!on || box?.ctx.state !== 'running') return;
  try {
    playIn(box, name, values);
    played.push(name);
    if (played.length > 200) played.shift();
  } catch (e) {
    console.warn('효과음을 내지 못했어요:', name, e);
  }
}

export const soundOn = () => on;

export function setSound(next) {
  on = next;
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off');
  } catch {} // 저장하지 못해도 지금은 켜지거나 꺼진다
}

// 소리를 낼 수 있게 켠다. 다 켜지면 끝나는 Promise.
async function wake() {
  try {
    if (!box) {
      const Maker = window.AudioContext ?? window.webkitAudioContext;
      if (!Maker) return;
      box = soundBox(new Maker({ latencyHint: 'interactive' }));
    }
    if (box.ctx.state !== 'running') await box.ctx.resume();
  } catch {} // 소리를 못 내는 기기
}

// 화면을 누를 때마다: 소리를 켜고(전화가 오거나 화면을 껐다 켜면 멈추기도 한다), 버튼이면 "톡"
// 주사위와 카드는 저마다 다른 소리가 있고, 소리 버튼은 꺼질 때 조용해야 해서 뺀다.
export function mountSound() {
  for (const type of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(type, wake, true);
  window.addEventListener('click', async (e) => {
    const button = e.target.closest?.('button');
    if (!button || button.matches('.dice-button, .card, .sound-btn')) return;
    if (box?.ctx.state === 'running') return play('tap');
    // 맨 처음 누른 것이면 소리가 켜질 때까지 잠깐 기다린다
    const pressed = performance.now();
    await wake();
    if (performance.now() - pressed < 400) play('tap');
  }, true);
}
