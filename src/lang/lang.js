// 화면 글씨의 언어: 한국어(ko)와 영어(en). 고른 언어는 이 기기의 localStorage board-talk:lang에 남는다.
//
// 쓰는 법: 화면 코드에는 한국어 글을 그대로 쓰고 t('…')로 감싼다. 영어로 볼 때는 en.js에서 같은 한국어 글을 찾아 바꾼다.
//   t('설정')                        → 한국어: 설정, 영어: Settings
//   t('{name}님 차례', { name })      → {name} 자리에 값이 들어간다
// en.js에 없는 글은 한국어 그대로 나온다 (tests/lang.test.js가 빠진 글을 찾아 준다).
// React도 3D도 모른다. 언어가 바뀌면 onLang으로 알려 주고, 화면(main.js)과 칸 그림(scene/textures.js)이 다시 그린다.
import { EN } from './en.js';

const KEY = 'board-talk:lang';
export const LANGS = [
  { id: 'ko', name: '한국어' },
  { id: 'en', name: 'English' },
];

function saved() {
  try {
    return localStorage.getItem(KEY) === 'en' ? 'en' : 'ko'; // 처음에는 한국어
  } catch {
    return 'ko';
  }
}

let current = saved();
const listeners = new Set();
const missing = new Set();
if (typeof document !== 'undefined') document.documentElement.lang = current;

export const lang = () => current;

export function setLang(id) {
  if (id !== 'ko' && id !== 'en') return;
  try {
    localStorage.setItem(KEY, id);
  } catch {
    // 저장을 막아 둔 브라우저: 이번에만 바꾼다
  }
  if (id === current) return;
  current = id;
  if (typeof document !== 'undefined') document.documentElement.lang = id;
  listeners.forEach((fn) => fn(id));
}

// 언어가 바뀔 때 부를 함수를 건다. 돌려준 함수를 부르면 뗀다.
export const onLang = (fn) => {
  listeners.add(fn);
  return () => listeners.delete(fn);
};

const fill = (text, vals) => (vals ? text.replace(/\{(\w+)\}/g, (m, k) => (vals[k] ?? m)) : text);

export function t(ko, vals) {
  if (current !== 'en') return fill(ko, vals);
  const en = EN[ko];
  if (en === undefined) {
    if (!missing.has(ko)) console.warn('영어 글이 없어요:', ko);
    missing.add(ko);
    return fill(ko, vals);
  }
  return typeof en === 'function' ? en(vals ?? {}) : fill(en, vals);
}

// 참가자 이름. 방 만들기에서 이름을 비우면 "3번"으로 저장되는데, 영어로 볼 때는 "Player 3"으로 보여 준다.
export const isNumberName = (p) => !p.name || p.name === p.num + '번';
export const who = (p) => (isNumberName(p) ? t('{n}번', { n: p.num }) : p.name);

// 시간: 30 → "30초" / "30 sec", 90 → "1분 30초" / "1 min 30 sec"
export const timeWords = (s) =>
  [s >= 60 && t('{n}분', { n: Math.floor(s / 60) }), (s % 60 || s < 60) && t('{n}초', { n: s % 60 })].filter(Boolean).join(' ');

// 방 제목을 비웠을 때: "12월 21일 모임" / "Dec 21 Party"
export const defaultTitle = (date = new Date()) => t('{m}월 {d}일 모임', { m: date.getMonth() + 1, d: date.getDate() });

// 미션카드 글. 방에는 원래 글(한국어)이 저장되어 있으므로, 영어로 볼 때 원래 글이면 missions.json의 en으로 바꾼다.
// 방 만들기에서 고쳐 쓴 글은 쓴 그대로 보여 준다.
const cardEn = new Map();
export const learnCards = (cards) => cards.forEach((c) => c.en && cardEn.set(c.text, c.en));
export const cardWords = (text) => (current === 'en' ? (cardEn.get(text) ?? text) : text);

// 글의 너비를 한글 글자 수로 센다. 영어·숫자는 한글보다 좁아서 반 글자 조금 넘게 친다.
// 글씨를 줄일지 정할 때 쓴다 (한국어 28글자와 영어 50글자 남짓이 비슷한 너비).
export const textSize = (text) => [...(text ?? '')].reduce((n, ch) => n + (ch.charCodeAt(0) < 128 ? 0.55 : 1), 0);
