// 효과음 만드는 법. 소리 파일은 쓰지 않는다: 브라우저가 직접 소리를 내는 기능(Web Audio)으로 그때그때 만든다.
// 그래서 인터넷이 없어도 나고, 남의 소리를 가져다 쓸 일도 없다.
// 소리마다 (s, 넘겨준 값) => { ... } 하나다. s는 아래의 악기들(tone, noise, mallet, bell, horn)을 갖고 있다.
//   at: 몇 초 뒤에 · len: 몇 초 동안 · vol: 크기(0~1) · wet: 울림
// 언제 어떤 소리가 나는지는 Game.js에, 켜고 끄는 것은 sound.js에, 배경음악은 music.js에 있다. 들어 보기: preview/sounds.html

// 음 이름을 1초에 떨리는 횟수로: note('C5') → 523 (#은 반음 위, b는 반음 아래)
const STEPS = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export const note = (name) => 440 * 2 ** ((STEPS[name[0]] + (name.includes('#') ? 1 : 0) - (name.includes('b') ? 1 : 0) + (Number(name.slice(-1)) + 1) * 12 - 69) / 12);
const rand = (a, b) => a + Math.random() * (b - a);

// 칸을 하나 지날 때마다 한 음씩 올라간다 (뒤로 갈 때는 내려간다)
const UP = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6'];
const DOWN = ['A4', 'G4', 'E4', 'D4', 'C4', 'A3'];

// 악기들이 같이 쓰는 것: 작은 방에서 나는 것 같은 울림(hall)과 쉭 하는 소리의 재료(hiss)
export function room(ctx, out) {
  const fill = (seconds, channels, shape) => {
    const b = ctx.createBuffer(channels, Math.ceil(ctx.sampleRate * seconds), ctx.sampleRate);
    for (let c = 0; c < channels; c++) {
      const d = b.getChannelData(c);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * shape(i / d.length);
    }
    return b;
  };
  const hiss = fill(2, 1, () => 1);
  const hall = ctx.createConvolver();
  hall.buffer = fill(0.9, 2, (t) => (1 - t) ** 3);
  hall.connect(out);
  return { hall, hiss };
}

// ctx에 소리를 내는 악기들. out은 나가는 곳, hall은 울림을 주는 곳, start는 시작하는 시각
// loud는 그 소리 전체의 크기
export function instruments(ctx, out, hall, hiss, start, loud = 1) {
  // 소리 크기: 빠르게 커졌다가 서서히 사라진다
  const volume = ({ at = 0, len, vol, attack = 0.004, hold = 0, wet = 0 }) => {
    const g = ctx.createGain();
    const t = start + at;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol * loud, t + attack);
    if (hold) g.gain.setValueAtTime(vol * loud, t + attack + hold);
    g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    g.connect(out);
    if (wet && hall) {
      const send = ctx.createGain();
      send.gain.value = wet;
      g.connect(send).connect(hall);
    }
    return g;
  };
  // 부드러운 소리 하나. to를 주면 f에서 to로 미끄러진다
  const tone = (f, { type = 'sine', to, wobble = 0, ...v }) => {
    const o = ctx.createOscillator();
    const t = start + (v.at ?? 0);
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + v.len);
    if (wobble) {
      const lfo = ctx.createOscillator();
      const depth = ctx.createGain();
      lfo.frequency.value = 5.5;
      depth.gain.value = f * wobble;
      lfo.connect(depth).connect(o.frequency);
      lfo.start(t);
      lfo.stop(t + v.len);
    }
    o.connect(volume(v));
    o.start(t);
    o.stop(t + v.len + 0.02);
  };
  // 쉭 하는 소리. f 둘레의 높이만 남긴다 (to를 주면 그 높이로 옮겨 간다)
  const noise = ({ f, to, q = 1, type = 'bandpass', ...v }) => {
    const src = ctx.createBufferSource();
    const only = ctx.createBiquadFilter();
    const t = start + (v.at ?? 0);
    src.buffer = hiss;
    only.type = type;
    only.Q.value = q;
    only.frequency.setValueAtTime(f, t);
    if (to) only.frequency.exponentialRampToValueAtTime(to, t + v.len);
    src.connect(only).connect(volume(v));
    src.start(t, Math.random() * 1.2, v.len + 0.05);
  };
  // 실로폰처럼 통통한 소리
  const mallet = (name, { at = 0, vol = 0.3, len = 0.45, wet = 0.25 } = {}) => {
    const f = note(name);
    tone(f, { at, vol, len, wet });
    tone(f * 4, { at, vol: vol * 0.22, len: len * 0.28 });
    noise({ at, f: 2600, vol: vol * 0.2, len: 0.018 });
  };
  // 종소리
  const bell = (f, { at = 0, vol = 0.25, len = 1.1, wet = 0.4 } = {}) => {
    [[1, 1, 1], [2.01, 0.5, 0.7], [2.76, 0.34, 0.5], [5.4, 0.16, 0.25]].forEach(([k, v, l]) => tone(f * k, { at, vol: vol * v, len: len * l, wet }));
  };
  // 나팔
  const horn = (name, { at = 0, vol = 0.12, len = 0.3, to, wet = 0.3 } = {}) => {
    const f = note(name);
    const soft = ctx.createBiquadFilter();
    const t = start + at;
    soft.type = 'lowpass';
    soft.frequency.setValueAtTime(500, t);
    soft.frequency.linearRampToValueAtTime(2600, t + 0.05);
    soft.frequency.linearRampToValueAtTime(1300, t + len);
    soft.connect(volume({ at, vol, len, attack: 0.02, hold: len * 0.55, wet }));
    [0.997, 1.003].forEach((k) => {
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(f * k, t);
      if (to) o.frequency.exponentialRampToValueAtTime(note(to) * k, t + len);
      o.connect(soft);
      o.start(t);
      o.stop(t + len + 0.02);
    });
  };
  return { tone, noise, mallet, bell, horn };
}

// 소리 목록. name은 preview/sounds.html에 나오는 이름, play가 만드는 법.
// loud는 소리끼리 크기를 맞추는 값이다. 어떤 소리만 크거나 작게 하고 싶으면 이것만 바꾼다.
export const RECIPES = {
  // --- 누르기 ---
  tap: {
    name: '버튼 누르기',
    loud: 1.6,
    play: ({ tone, noise }) => {
      tone(620, { to: 340, len: 0.07, vol: 0.2 });
      noise({ f: 1900, len: 0.02, vol: 0.08 });
    },
  },

  // --- 시작과 차례 ---
  cheers: {
    name: '게임 시작 (컵 건배 "짠!")',
    loud: 1.3,
    play: ({ tone, noise, mallet }) => {
      [0, 0.035].forEach((at, i) => [1870, 2790, 4130, 5620].forEach((f, k) => tone(f * (1 + i * 0.013), { at, len: 0.85 - k * 0.16, vol: 0.13 / (k + 1), wet: 0.5 })));
      noise({ f: 4200, len: 0.03, vol: 0.2 });
      ['C5', 'E5', 'G5', 'C6'].forEach((n, i) => mallet(n, { at: 0.3 + i * 0.09, vol: 0.24 }));
    },
  },
  turn: {
    name: '다음 사람 차례',
    loud: 1.3,
    play: ({ mallet }) => {
      mallet('G5', { vol: 0.14 });
      mallet('C6', { at: 0.11, vol: 0.14 });
    },
  },

  // --- 주사위 ---
  grab: {
    name: '주사위 잡기',
    loud: 1.65,
    play: ({ tone }) => tone(330, { to: 560, len: 0.09, vol: 0.2 }),
  },
  dice: {
    name: '주사위가 부딪힐 때',
    loud: 1.9,
    play: ({ tone, noise }, { power = 0.8 } = {}) => {
      noise({ f: rand(1500, 2300), q: 1.4, len: 0.035, vol: 0.55 * power });
      tone(rand(250, 320), { type: 'triangle', to: 150, len: 0.07, vol: 0.5 * power });
    },
  },
  number: {
    name: '주사위 숫자가 나왔을 때',
    loud: 1.1,
    play: ({ mallet, bell }) => {
      mallet('G5', { vol: 0.28 });
      mallet('C6', { at: 0.1, vol: 0.3 });
      bell(note('E6'), { at: 0.2, vol: 0.12, len: 0.8 });
    },
  },

  // --- 컵이 달릴 때 ---
  foot: {
    name: '달리는 발소리',
    loud: 1.75,
    play: ({ tone, noise }) => {
      noise({ type: 'lowpass', f: 700, len: 0.05, vol: 0.2 });
      tone(rand(170, 200), { to: 95, len: 0.06, vol: 0.2 });
    },
  },
  cell: {
    name: '칸을 하나 지날 때',
    loud: 1.25,
    play: ({ mallet }, { k = 0, back = false } = {}) => {
      const notes = back ? DOWN : UP;
      mallet(notes[Math.min(k, notes.length - 1)], { vol: 0.22, len: 0.35 });
    },
  },
  wow: {
    name: '뒤로 가기 전에 깜짝 놀람',
    loud: 1.55,
    play: ({ tone }) => {
      tone(420, { to: 1350, len: 0.24, vol: 0.2, attack: 0.02, wet: 0.2 });
      tone(840, { to: 2700, len: 0.2, vol: 0.05, attack: 0.02 });
    },
  },

  // --- 칸 ---
  mission: {
    name: '미션칸에 도착',
    loud: 0.85,
    play: ({ mallet, bell }) => {
      ['C5', 'E5', 'G5'].forEach((n) => mallet(n, { vol: 0.17 }));
      ['F5', 'A5', 'C6'].forEach((n) => mallet(n, { at: 0.15, vol: 0.19, len: 0.7 }));
      bell(note('C7'), { at: 0.15, vol: 0.05, len: 0.7 });
    },
  },
  forward: {
    name: '앞으로칸',
    loud: 1.1,
    play: ({ mallet, noise }) => {
      noise({ f: 500, to: 3200, len: 0.42, vol: 0.12, attack: 0.2 });
      ['C5', 'E5', 'G5', 'C6', 'E6'].forEach((n, i) => mallet(n, { at: i * 0.075, vol: 0.24 }));
    },
  },
  back: {
    name: '뒤로칸',
    loud: 1.35,
    play: ({ horn }) => {
      horn('F4', { vol: 0.11, len: 0.24 });
      horn('E4', { at: 0.26, vol: 0.11, len: 0.24 });
      horn('D#4', { at: 0.52, to: 'B3', vol: 0.12, len: 0.62 });
    },
  },
  rest: {
    name: '쉬기칸, 쉬는 중',
    loud: 0.9,
    play: ({ tone }) => {
      [['G5', 0, 0.5], ['E5', 0.36, 0.5], ['C5', 0.72, 1]].forEach(([n, at, len]) => {
        tone(note(n), { at, len, vol: 0.2, attack: 0.05, wobble: 0.006, wet: 0.5 });
        tone(note(n) / 2, { at, len, vol: 0.09, attack: 0.05, wet: 0.3 });
      });
    },
  },

  // --- 카드 ---
  shuffle: {
    name: '카드 섞기',
    loud: 2.7,
    play: ({ noise }, { beats = 6, gap = 0.26 } = {}) => {
      for (let b = 0; b < beats; b++) {
        for (let i = 0; i < 8; i++) noise({ at: b * gap + i * 0.017 + rand(0, 0.005), f: rand(2400, 4200), q: 0.8, len: 0.022, vol: 0.13 + i * 0.012 });
      }
    },
  },
  spread: {
    name: '카드 3장 펼치기',
    loud: 2,
    play: ({ noise, mallet }) => {
      ['E5', 'G5', 'C6'].forEach((n, i) => {
        noise({ at: i * 0.1, f: 900, to: 3000, len: 0.15, vol: 0.24, attack: 0.04 });
        mallet(n, { at: i * 0.1 + 0.06, vol: 0.12, len: 0.25 });
      });
    },
  },
  flip: {
    name: '고른 카드 뒤집기',
    loud: 0.9,
    play: ({ noise, mallet, bell }) => {
      noise({ f: 600, to: 3400, len: 0.26, vol: 0.3, attack: 0.09 });
      ['G5', 'B5', 'D6'].forEach((n) => mallet(n, { at: 0.42, vol: 0.15, len: 0.7 }));
      bell(note('G6'), { at: 0.42, vol: 0.07, len: 0.9 });
    },
  },

  // --- 미션 (시작, 남은 5초, 시간 끝은 시간을 넣은 카드에서만) ---
  start: {
    name: '미션 시작 (종 "땡!")',
    loud: 0.9,
    play: ({ bell, noise }) => {
      noise({ f: 3000, len: 0.02, vol: 0.2 });
      bell(880, { vol: 0.3, len: 1.3 });
    },
  },
  tick: {
    name: '남은 5초부터 1초마다',
    loud: 1.7,
    play: ({ tone, noise }, { left = 5 } = {}) => {
      const f = 900 + (5 - left) * 90;
      tone(f, { to: f * 0.8, len: 0.07, vol: 0.32 });
      noise({ f: 2500, len: 0.015, vol: 0.14 });
    },
  },
  over: {
    name: '미션 시간 끝 (종 "땡땡땡!")',
    loud: 1,
    play: ({ bell, noise }) => {
      [0, 0.24, 0.48].forEach((at, i) => {
        noise({ at, f: 3000, len: 0.02, vol: 0.2 });
        bell(880, { at, vol: 0.3, len: i === 2 ? 1.6 : 0.6 });
      });
    },
  },
  done: {
    name: '미션 완료',
    loud: 1.1,
    play: ({ mallet, bell }) => {
      ['C5', 'E5', 'G5', 'C6'].forEach((n, i) => mallet(n, { at: i * 0.07, vol: 0.24 }));
      bell(note('C7'), { at: 0.28, vol: 0.07, len: 0.8 });
    },
  },

  // --- 골인 ---
  goal: {
    name: '골인! (나팔과 박수)',
    loud: 1.5,
    play: ({ horn, bell, noise }) => {
      ['G4', 'G4', 'G4'].forEach((n, i) => horn(n, { at: i * 0.14, vol: 0.12, len: 0.13 }));
      [['C5', 0.1], ['E5', 0.08], ['G5', 0.08], ['C4', 0.08]].forEach(([n, vol]) => horn(n, { at: 0.42, vol, len: 0.42 }));
      [['A4', 0.08], ['C5', 0.08], ['F5', 0.08]].forEach(([n, vol]) => horn(n, { at: 0.88, vol, len: 0.2 }));
      [['C5', 0.1], ['E5', 0.08], ['G5', 0.08], ['C6', 0.07], ['C4', 0.09]].forEach(([n, vol]) => horn(n, { at: 1.1, vol, len: 1.3 }));
      ['C6', 'E6', 'G6', 'C7', 'E7', 'G7'].forEach((n, i) => bell(note(n), { at: 1.15 + i * 0.09, vol: 0.07, len: 0.9 }));
      // 박수: 짧은 손뼉 소리 여러 개를 흩뿌린다. 처음과 끝은 드물고 가운데는 촘촘하다
      for (let i = 0; i < 110; i++) {
        const t = (Math.random() + Math.random()) / 2;
        noise({ at: 0.9 + t * 2.4, f: rand(1000, 2200), q: 1.1, len: rand(0.02, 0.05), vol: rand(0.05, 0.16), wet: 0.2 });
      }
    },
  },
};
