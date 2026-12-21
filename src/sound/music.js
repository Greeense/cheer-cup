// 배경음악. 효과음처럼 소리 파일 없이 음표를 적어 두고 브라우저가 연주한다. 두 곡 모두 이 게임을 위해 새로 지은 것이다.
// 연주하면서 3D까지 그리면 느린 기기가 버벅일 수 있어서, 한 바퀴를 미리 만들어 두고(renderTune) 되풀이해서 튼다 (sound.js의 playMusic).
// 이야기하는 데 방해되지 않게 작고 부드럽게, 가운데에 가락이 쉬는 자리를 둔다. 들어 보기: preview/sounds.html
import { instruments, note, room } from './recipes.js';

// 가락 적는 법: 한 줄이 한 마디이고, 한 마디는 8칸이다. 'C5/2'는 도를 2칸 동안, 'C5'는 1칸, '-'는 쉼표.
// 화음: 한 마디에 하나, 또는 'Dm G'처럼 반 마디씩 둘.
const CHORDS = {
  C: ['C', 'E', 'G'], G: ['G', 'B', 'D'], F: ['F', 'A', 'C'], Am: ['A', 'C', 'E'], Dm: ['D', 'F', 'A'], Em: ['E', 'G', 'B'],
  Bb: ['Bb', 'D', 'F'], Gm: ['G', 'Bb', 'D'], C7: ['C', 'E', 'Bb'],
};

export const TUNES = {
  // 홈, 방 만들기, 대기실, 결과: 느긋하게 흔들리는 곡
  home: {
    name: '홈 (느긋하게)',
    beat: 60 / 92, // 한 박의 길이(초)
    swing: 0.63, // 박의 뒤쪽 음을 조금 늦춰서 흔들흔들하게 (0.5면 똑바로)
    parts: [
      {
        lead: 'glock',
        bars: [
          ['F', 'A4/2 C5 F5/2 C5 A4/2'],
          ['Dm', 'D5/3 C5 A4/4'],
          ['Bb', 'Bb4/2 D5 F5/2 D5 Bb4/2'],
          ['C7', 'G4/3 E4 G4/2 C5/2'],
          ['F', 'A4/2 C5 F5/2 G5 A5/2'],
          ['Dm', 'F5/3 D5 A4/4'],
          ['Bb C7', 'Bb4/2 D5/2 C5/2 E5/2'],
          ['F', 'F5/5 -/3'],
        ],
      },
      {
        lead: 'marimba',
        bars: [
          ['Bb', 'D5/2 F5/2 Bb5/3 A5'],
          ['C', 'G5/2 E5/2 C5/4'],
          ['Am', 'C5/2 E5/2 A5/3 G5'],
          ['Dm', 'F5/2 D5/2 A4/4'],
          ['Gm', 'Bb4/2 D5/2 G5/3 F5'],
          ['C7', 'E5/2 C5/2 Bb4/4'],
          ['F', 'A4/2 C5 F5/2 C5 A4/2'],
          ['C7', 'G4/3 Bb4 C5/4'],
        ],
      },
    ],
  },
  // 게임: 통통 튀는 곡. 가락이 세 도막이고, 넷째 도막은 반주만 남는다
  game: {
    name: '게임 (통통 튀게)',
    beat: 60 / 110,
    swing: 0.54,
    parts: [
      {
        lead: 'marimba',
        bars: [
          ['C', 'G4 C5 E5/2 G5 E5/2 C5'],
          ['C', 'D5 E5/2 C5 G4/2 -/2'],
          ['F', 'A4 C5 F5/2 A5 F5/2 C5'],
          ['G', 'D5/2 B4/2 G4/2 -/2'],
          ['Am', 'A4 C5 E5/2 A5 E5/2 C5'],
          ['F', 'F5/2 E5 D5 C5/2 A4/2'],
          ['Dm G', 'D5 F5/2 A5 G5 F5/2 D5'],
          ['C', 'E5/2 C5/2 -/4'],
        ],
      },
      {
        lead: 'glock',
        bars: [
          ['C', 'G4 C5 E5/2 G5 E5/2 C5'],
          ['C', 'D5 E5/2 C5 G4/2 -/2'],
          ['F', 'A4 C5 F5/2 A5 F5/2 C5'],
          ['G', 'D5/2 B4/2 G4/2 -/2'],
          ['Am', 'A4 C5 E5/2 A5 E5/2 C5'],
          ['F', 'F5/2 E5 D5 C5/2 A4/2'],
          ['Dm G', 'D5 F5/2 A5 G5 B5/2 D6'],
          ['C', 'C6/2 G5/2 E5/2 C5/2'],
        ],
      },
      {
        lead: 'marimba',
        bars: [
          ['F', 'A5/3 G5 F5/2 C5/2'],
          ['G', 'B4/2 D5/2 G5/4'],
          ['Em', 'G5/3 E5 B4/2 G4/2'],
          ['Am', 'A4/2 C5/2 E5/4'],
          ['F', 'A5/3 G5 F5/2 C5/2'],
          ['G', 'D5/2 G5/2 B5/4'],
          ['C', 'C6/2 G5/2 E5/2 C5/2'],
          ['G', 'D5 E5 D5 B4 G4/2 -/2'],
        ],
      },
      { lead: null, bars: [['C', ''], ['Am', ''], ['F', ''], ['G', ''], ['C', ''], ['Am', ''], ['F', 'A4/4 C5/4'], ['G', 'B4/4 D5/4']] },
    ],
  },
};

// 낮은 곳에서 화음 세 음을 G3~F#4 사이로 모은다
const low = (name) => name + ('GAB'.includes(name[0]) ? 3 : 4);

// 한 바퀴를 연주해서 되풀이할 수 있는 소리(AudioBuffer)로 만든다.
// 도막마다 따로 연주해서 이어 붙인다 (한꺼번에 하는 것보다 몇 배 빠르다). 도막 끝에 남은 울림은 다음 도막에 겹치고,
// 마지막 도막의 울림은 맨 앞에 겹쳐서 되풀이할 때 이음매가 안 들리게 한다.
const RATE = 32000; // 효과음보다 거칠어도 되는 부드러운 소리라서, 자리를 덜 차지하게
const TAIL = 2.5; // 울림이 사라질 때까지(초)
export async function renderTune(id) {
  const { beat, swing, parts } = TUNES[id];
  const count = parts.reduce((n, p) => n + p.bars.length, 0);
  const size = Math.round(count * 4 * beat * RATE);
  const loop = new AudioBuffer({ numberOfChannels: 2, length: size, sampleRate: RATE });
  let bar = 0;
  for (const part of parts) {
    const ctx = new OfflineAudioContext(2, Math.ceil((part.bars.length * 4 * beat + TAIL) * RATE), RATE);
    playPart(ctx, part, beat, swing);
    const sound = await ctx.startRendering();
    const start = Math.round(bar * 4 * beat * RATE);
    for (let c = 0; c < 2; c++) {
      const from = sound.getChannelData(c);
      const to = loop.getChannelData(c);
      for (let i = 0; i < from.length; i++) to[(start + i) % size] += from[i];
    }
    bar += part.bars.length;
  }
  return loop;
}

function playPart(ctx, { lead, bars }, beat, swing) {
  const { hall, hiss } = room(ctx, ctx.destination);
  // 악기마다 왼쪽·오른쪽 자리를 조금씩 다르게
  const seat = (pan) => {
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    p.connect(ctx.destination);
    return instruments(ctx, p, hall, hiss, 0);
  };
  const [melody, uke, bass, drum] = [seat(0.12), seat(-0.3), seat(0), seat(0.3)];
  const when = (bar, step) => (bar * 4 + Math.floor(step / 2) + (step % 2) * swing) * beat; // 마디와 칸 → 몇 초

  bars.forEach(([names, tune], b) => {
    const chords = names.split(' ');
    // 반주: 낮은 음은 1·3박, 기타처럼 뜯는 화음은 2·4박
    for (let half = 0; half < 2; half++) {
      const three = CHORDS[chords[half] ?? chords[0]];
      const root = half && chords.length === 1 ? three[2] : three[0]; // 같은 화음이 이어지면 뒤쪽은 다섯째 음
      const f = note(root + ('CDEF'.includes(root[0]) ? 3 : 2));
      bass.tone(f, { at: when(b, half * 4), type: 'triangle', len: beat * 1.1, vol: 0.2, attack: 0.012 });
      bass.tone(f, { at: when(b, half * 4), len: beat * 1.4, vol: 0.16, attack: 0.012 });
      three.forEach((n, i) => {
        const at = when(b, half * 4 + 2) + i * 0.014;
        uke.tone(note(low(n)), { at, type: 'triangle', len: 0.34, vol: 0.085, wet: 0.15 });
        uke.tone(note(low(n)) * 2, { at, len: 0.16, vol: 0.02 });
      });
      if (!lead) uke.tone(note(low(three[1])) * 2, { at: when(b, half * 4 + 3), type: 'triangle', len: 0.3, vol: 0.05, wet: 0.2 });
    }
    // 박자: 셰이커와 작은 북
    for (let i = 0; i < 8; i++) drum.noise({ at: when(b, i), type: 'highpass', f: 6200, len: i % 2 ? 0.035 : 0.05, vol: i % 4 === 2 ? 0.035 : 0.016, attack: 0.008 });
    for (const i of [0, 4]) bass.tone(105, { at: when(b, i), to: 52, len: 0.14, vol: 0.14 });
    // 가락
    let step = 0;
    for (const word of tune.split(' ').filter(Boolean)) {
      const [name, size = 1] = word.split('/');
      const at = when(b, step);
      const len = Math.min(1.3, 0.35 + size * beat * 0.4);
      step += Number(size);
      if (name === '-') continue;
      if (lead === 'glock') {
        melody.tone(note(name) * 2, { at, len, vol: 0.055, wet: 0.5 });
        melody.tone(note(name), { at, len, vol: 0.085, wet: 0.35 });
        melody.tone(note(name) * 5.4, { at, len: 0.09, vol: 0.012 });
      } else melody.mallet(name, { at, vol: lead ? 0.13 : 0.07, len, wet: 0.3 });
    }
  });
}
