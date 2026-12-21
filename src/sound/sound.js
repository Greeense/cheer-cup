// 효과음과 배경음악을 틀고, 크기를 바꾼다. 효과음 만드는 법은 recipes.js, 배경음악 음표는 music.js에 있다.
// 브라우저는 사람이 화면을 한 번 누르기 전에는 소리를 못 내게 한다. 그래서 처음 누를 때 소리를 켠다 (mountSound).
// 소리가 안 나는 기기여도 게임은 그대로 돼야 하므로, 여기서 난 오류는 밖으로 내보내지 않는다.
import { instruments, RECIPES, room } from './recipes.js';
import { renderTune } from './music.js';

const KEY = 'board-talk:sound'; // 이 기기에서 고른 크기: {"effects":4,"music":3}
export const MAX_LEVEL = 5; // 0이면 끔
const USUAL = { effects: 4, music: 3 };
// 고른 크기(0~5) → 실제 크기
const GAIN = { effects: [0, 0.3, 0.5, 0.75, 1, 1.4], music: [0, 0.2, 0.4, 0.65, 1, 1.5] };
const MUSIC = 0.5; // 효과음과 견준 배경음악의 크기
const HUSH = 0.45; // 미션을 하는 동안에는 말소리가 잘 들리게 배경음악을 줄인다

function readLevels() {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'off') return { effects: 0, music: 0 }; // 켜고 끄기만 있던 때 꺼 둔 기기
    const { effects, music } = JSON.parse(saved);
    const ok = (n, usual) => (Number.isInteger(n) && n >= 0 && n <= MAX_LEVEL ? n : usual);
    return { effects: ok(effects, USUAL.effects), music: ok(music, USUAL.music) };
  } catch {
    return { ...USUAL }; // 고른 적이 없거나, 저장을 막아 둔 브라우저
  }
}

let levels = readLevels();
let box = null; // { ctx, out, music, hall, hiss }: 소리 내는 기계. 처음 누를 때 만든다

export const played = []; // 확인용(#debug): 최근에 낸 소리 이름

// 소리 내는 기계 하나. ctx는 화면에서는 AudioContext, 시험할 때는 OfflineAudioContext
// out은 효과음이, music은 배경음악이 나가는 곳
export function soundBox(ctx) {
  const out = ctx.createGain();
  const music = ctx.createGain();
  // 여러 소리가 겹쳐도 찢어지지 않게 큰 소리를 눌러 준다
  const squeeze = ctx.createDynamicsCompressor();
  squeeze.threshold.value = -14;
  squeeze.ratio.value = 6;
  squeeze.attack.value = 0.002;
  squeeze.release.value = 0.15;
  out.connect(squeeze);
  music.connect(squeeze);
  squeeze.connect(ctx.destination);
  return { ctx, out, music, ...room(ctx, out) };
}

// ---- 효과음 ----

export function playIn({ ctx, out, hall, hiss }, name, values, at = ctx.currentTime + 0.005) {
  const { play: make, loud } = RECIPES[name];
  make(instruments(ctx, out, hall, hiss, at, loud), values);
}

// 소리 내기. 꺼 두었거나 아직 화면을 누른 적이 없으면 아무 일도 하지 않는다 (나중에 몰아서 나지 않게)
export function play(name, values) {
  if (!levels.effects || box?.ctx.state !== 'running') return;
  try {
    playIn(box, name, values);
    played.push(name);
    if (played.length > 200) played.shift();
  } catch (e) {
    console.warn('효과음을 내지 못했어요:', name, e);
  }
}

// ---- 배경음악 ----

const made = {}; // 만들어 둔 곡: { home: Promise<AudioBuffer> }
let want = null; // 지금 화면에 맞는 곡 ('home' | 'game' | null)
let hushed = false;
let now = null; // 나오고 있는 곡: { name, source, fade }

export const musicNow = () => now && { name: now.name, hushed }; // 확인용(#debug)

// 화면이 바뀔 때 부른다. 같은 곡이면 끊지 않고 이어진다. null이면 서서히 멈춘다.
export function playMusic(name) {
  want = name;
  if (!name) return stopMusic(0.5);
  readyMusic(name); // 화면을 누르기 전이라 아직 못 틀어도 만들어는 둔다
  startMusic();
}

// 곧 나올 곡을 미리 만들어 둔다
export function readyMusic(name) {
  if (levels.music) make(name).catch(() => {}); // 못 만들면 틀 때(startMusic) 알린다
}

export function hushMusic(next) {
  hushed = next;
  setGains(0.5);
}

const make = (name) => (made[name] ??= renderTune(name));

async function startMusic() {
  try {
    const name = want;
    const ready = () => name && want === name && levels.music && box?.ctx.state === 'running' && now?.name !== name;
    if (!ready()) return;
    const buffer = await make(name);
    if (!ready()) return; // 만드는 동안 화면이 바뀌었다
    stopMusic(0.6);
    const { ctx, music } = box;
    const source = ctx.createBufferSource();
    const fade = ctx.createGain();
    source.buffer = buffer;
    source.loop = true;
    fade.gain.setValueAtTime(0, ctx.currentTime);
    fade.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.8);
    source.connect(fade).connect(music);
    source.start();
    now = { name, source, fade };
  } catch (e) {
    console.warn('배경음악을 틀지 못했어요:', e);
  }
}

function stopMusic(seconds) {
  if (!now) return;
  const { source, fade } = now;
  const t = box.ctx.currentTime;
  now = null;
  fade.gain.cancelScheduledValues(t);
  fade.gain.setTargetAtTime(0, t, seconds / 4);
  source.stop(t + seconds);
}

// ---- 크기 ----

export const soundLevels = () => ({ ...levels });

// kind: 'effects' 효과음 | 'music' 배경음악
export function setLevel(kind, level) {
  levels = { ...levels, [kind]: Math.max(0, Math.min(MAX_LEVEL, level)) };
  try {
    localStorage.setItem(KEY, JSON.stringify(levels));
  } catch {} // 저장하지 못해도 지금은 바뀐다
  setGains(0.05);
  if (kind !== 'music') return;
  if (levels.music) startMusic();
  else stopMusic(0.2);
}

function setGains(slow) {
  if (!box) return;
  const t = box.ctx.currentTime;
  box.out.gain.setTargetAtTime(GAIN.effects[levels.effects], t, 0.01);
  box.music.gain.setTargetAtTime(GAIN.music[levels.music] * MUSIC * (hushed ? HUSH : 1), t, slow);
}

// ---- 켜기 ----

// 소리를 낼 수 있게 켠다. 다 켜지면 끝나는 Promise.
async function wake() {
  try {
    if (!box) {
      const Maker = window.AudioContext ?? window.webkitAudioContext;
      if (!Maker) return;
      box = soundBox(new Maker({ latencyHint: 'interactive' }));
      box.out.gain.value = GAIN.effects[levels.effects];
      box.music.gain.value = GAIN.music[levels.music] * MUSIC * (hushed ? HUSH : 1);
    }
    if (box.ctx.state !== 'running') await box.ctx.resume();
    startMusic();
  } catch {} // 소리를 못 내는 기기
}

// 화면을 누를 때마다: 소리를 켜고(전화가 오거나 화면을 껐다 켜면 멈추기도 한다), 버튼이면 "톡"
// 주사위와 카드는 저마다 다른 소리가 있고, 효과음 크기 버튼은 바뀐 크기로 들려줘야 해서 뺀다.
export function mountSound() {
  for (const type of ['pointerdown', 'touchend', 'click', 'keydown']) window.addEventListener(type, wake, true);
  // 다른 창을 보는 동안에는 조용히
  document.addEventListener('visibilitychange', () => {
    if (box) (document.hidden ? box.ctx.suspend() : box.ctx.resume()).catch(() => {});
  });
  window.addEventListener('click', async (e) => {
    const button = e.target.closest?.('button');
    if (!button || button.matches('.dice-button, .card, .volume-effects button')) return;
    if (box?.ctx.state === 'running') return play('tap');
    // 맨 처음 누른 것이면 소리가 켜질 때까지 잠깐 기다린다
    const pressed = performance.now();
    await wake();
    if (performance.now() - pressed < 400) play('tap');
  }, true);
}
