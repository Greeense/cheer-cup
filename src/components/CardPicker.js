// 카드 섞기 → 3장 펼치기 → 고른 카드 뒤집기.
// 어떤 3장이 나올지는 game.js(dealCards)가 정한다. 여기서는 그 카드를 보여 주기만 한다.
import { html, useState, useEffect } from '../lib.js';
import { CardFace } from './CardFace.js';
import { Flow } from './Flow.js';
import { chipStyle } from './kinds.js';
import { t, who } from '../lang/lang.js';

const DECK = 30; // 화면에 그리는 카드 수 (진짜 카드 수와 상관없다). 맨 위 3장이 펼쳐진다.
const STEPS = 6; // 섞는 동작 횟수
const STEP_MS = 260;
export const SHUFFLE_MS = STEP_MS * (STEPS + 1) + 80;
export const FLIP_MS = 1100; // 뒤집히는 시간. 카드는 그 뒤에도 미션 화면(MissionPopup)에 계속 남아 있다.
const SPREAD = 400; // 펼친 카드 사이 간격
const OPEN_SCALE = 520 / 270; // 뒤집은 카드를 키우는 배율: 폭 270 → 앞면을 그린 크기 520 (cards.css의 .card-face)

// k번째 카드의 자리
function place(k, slot, step, beat, picked) {
  const at = { x: 0, y: -k * 0.8, r: (((k * 37) % 9) - 4) * 0.7, s: 1, op: 1, z: k, dur: 0.26 };
  if (step === 'shuffle') {
    if (beat % 2 === 1) {
      const side = (k + beat) % 4 < 2 ? -1 : 1;
      return { ...at, x: side * 200, y: at.y + side * 10, r: side * 9 };
    }
    return beat > 0 ? { ...at, z: (k * 7 + beat * 11) % DECK } : at;
  }
  if (slot < 0) return { ...at, y: 150, s: 0.7, op: 0, dur: 0.45 };
  if (step === 'flip') {
    if (slot === picked) return { ...at, x: 0, y: 80, r: 0, s: OPEN_SCALE, z: 200, dur: 0.45 };
    return { ...at, x: (slot - 1) * SPREAD, y: 60, r: 0, op: 0, z: 100 + slot, dur: 0.45 };
  }
  return { ...at, x: (slot - 1) * SPREAD, y: 0, r: 0, z: 100 + slot, dur: 0.45 };
}

// step: 'shuffle' | 'pick' | 'flip', cards: 펼칠 3장, left: 남은 카드 수
export function CardPicker({ step, cards, picked, left, person, people, onPick }) {
  const [beat, setBeat] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => setBeat((b) => Math.min(STEPS, b + 1)), STEP_MS);
    return () => clearInterval(timer);
  }, []);

  const title = step === 'shuffle' ? t('카드를 섞고 있어요') : t(step === 'pick' ? '{name}님, 한 장을 골라요' : '{name}님이 뽑은 카드', { name: who(person) });

  const deck = Array.from({ length: DECK }, (_, i) => {
    const slot = i - (DECK - cards.length);
    const p = place(i, slot, step, beat, picked);
    const style = {
      transform: 'translate(' + p.x + 'px, ' + p.y + 'px) rotate(' + p.r + 'deg) scale(' + p.s + ')',
      zIndex: p.z,
      opacity: p.op,
      transition: 'transform ' + p.dur + 's ease, opacity 0.35s',
    };
    if (slot < 0) {
      return html`<div key=${i} className="card" style=${style} aria-hidden="true"><div className="card-inner"><span className="card-back">?</span></div></div>`;
    }
    const card = cards[slot];
    const open = step === 'flip' && slot === picked;
    const canPick = step === 'pick';
    return html`
      <button
        key=${i}
        type="button"
        className=${'card' + (canPick ? ' can-pick' : '')}
        style=${style}
        disabled=${!canPick}
        aria-label=${t('{n}번 카드', { n: slot + 1 })}
        onClick=${() => onPick(slot)}
      >
        <span className=${'card-inner' + (open ? ' is-flipped' : '')}>
          <span className="card-back">?</span>
          <${CardFace} card=${card} people=${people} show=${open} />
        </span>
        <span className="card-badge" style=${{ opacity: canPick ? 1 : 0 }}>${slot + 1}</span>
      </button>
    `;
  });

  return html`
    <div className="overlay card-pick" role="dialog" aria-label=${t('미션 카드 뽑기')}>
      <${Flow} />
      <span className="chip" style=${chipStyle('mission')}>${t('미션 카드 뽑기')}</span>
      <h2 className="cards-title">${title}</h2>
      <div className="card-area">${deck}</div>
      <p className="cards-hint">${step === 'pick' ? t('카드 한 장을 눌러 주세요 · 남은 카드 {n}장', { n: left }) : ''}</p>
    </div>
  `;
}
