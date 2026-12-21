// 언어 시험: 화면에 쓰는 한국어 글마다 영어 글이 있는지, 바꾸는 규칙이 맞는지 본다. 실행: node --test tests/*.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { EN } from '../src/lang/en.js';
import { cardWords, defaultTitle, lang, learnCards, setLang, t, timeWords, who } from '../src/lang/lang.js';
import { MAPS } from '../src/data/maps.js';
import { DRINKS } from '../src/data/drinks.js';
import { FACES } from '../src/data/faces.js';
import { CUP_COLORS } from '../src/data/players.js';
import { KINDS } from '../src/components/kinds.js';

const KO = /[\uAC00-\uD7A3]/;
const filesIn = (dir) =>
  readdirSync(new URL('../src/' + dir, import.meta.url), { recursive: true })
    .filter((f) => f.endsWith('.js'))
    .map((f) => dir + '/' + f.replaceAll('\\', '/'));
const source = (f) =>
  readFileSync(new URL('../src/' + f, import.meta.url), 'utf8')
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '')
    .replace(/ \/\/ .*$/gm, '');

// t( … ) 안에 쓴 한국어 글
function keysIn(text) {
  const keys = [];
  for (const m of text.matchAll(/(?<![\w.])t\(/g)) {
    let depth = 1;
    let j = m.index + m[0].length;
    const from = j;
    while (depth && j < text.length) {
      if (text[j] === '(') depth++;
      else if (text[j] === ')') depth--;
      j++;
    }
    for (const [, lit] of text.slice(from, j - 1).matchAll(/'((?:[^'\\]|\\.)*)'/g)) if (KO.test(lit)) keys.push(lit.replace(/\\'/g, "'"));
  }
  return keys;
}
const holes = (text) => [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

const ALL = ['components', 'pages', 'scene', 'data', 'game', 'lang', 'sound'].flatMap(filesIn).concat(['main.js', 'photo.js']);

test('t()로 감싼 한국어 글은 모두 영어 글이 있다', () => {
  const missing = [];
  for (const f of ALL) for (const k of keysIn(source(f))) if (!(k in EN)) missing.push(f + ': ' + k);
  assert.deepEqual(missing, []);
});

test('화면과 팝업 코드의 한국어 글은 모두 영어 글이 있다 (목록에 넣어 두고 t(이름)으로 쓰는 것까지)', () => {
  const ok = new Set(['가', '이', '번']); // 주사위 숫자 뒤의 조사, 이름을 비웠을 때 붙는 "번"
  const missing = [];
  for (const f of [...filesIn('components'), ...filesIn('pages')]) {
    for (const [, lit] of source(f).matchAll(/'((?:[^'\\\n]|\\.)*)'/g)) {
      if (KO.test(lit) && !ok.has(lit) && !(lit in EN)) missing.push(f + ': ' + lit);
    }
  }
  assert.deepEqual(missing, []);
});

test('맵, 컵 색, 내용물, 표정, 팝업 이름표도 영어 글이 있다', () => {
  for (const name of [...MAPS, ...DRINKS, ...FACES, ...CUP_COLORS, ...Object.values(KINDS)].map((x) => x.name)) assert.ok(name in EN, name);
});

test('영어 글의 {} 자리는 한국어 글과 같다', () => {
  for (const [ko, en] of Object.entries(EN)) {
    if (typeof en === 'string') assert.deepEqual(holes(en), holes(ko), ko);
    else {
      const out = [1, 2, 3].map((n) => en({ n, m: n, d: n, count: n, name: 'Mia', range: '2~5', time: '1 min' }));
      out.forEach((o) => assert.ok(typeof o === 'string' && o && !/undefined|NaN|\{/.test(o), ko + ' → ' + o));
    }
  }
});

test('미션카드 50장은 모두 영어 글이 있고, 원래 글일 때만 영어로 바꾼다', () => {
  const { cards } = JSON.parse(readFileSync(new URL('../src/data/missions.json', import.meta.url), 'utf8'));
  assert.equal(cards.length, 50);
  for (const c of cards) assert.ok(c.en?.trim() && !KO.test(c.en), c.id + '번');
  learnCards(cards);
  setLang('en');
  assert.equal(cardWords(cards[0].text), cards[0].en);
  assert.equal(cardWords('우리 팀 자랑하기'), '우리 팀 자랑하기'); // 고쳐 쓴 글은 그대로
  setLang('ko');
  assert.equal(cardWords(cards[0].text), cards[0].text);
});

test('언어를 바꾸면 글, 이름, 시간, 방 제목이 바뀐다', () => {
  assert.equal(lang(), 'ko'); // 처음에는 한국어
  const named = { num: 2, name: '현우' };
  const empty = { num: 3, name: '3번' };
  assert.equal(t('{name}님 차례', { name: who(named) }), '현우님 차례');
  assert.equal(who(empty), '3번');
  assert.equal(timeWords(90), '1분 30초');
  assert.equal(defaultTitle(new Date(2026, 11, 21)), '12월 21일 모임');

  setLang('en');
  assert.equal(lang(), 'en');
  assert.equal(t('{name}님 차례', { name: who(named) }), "현우's Turn");
  assert.equal(who(empty), 'Player 3');
  assert.equal(timeWords(90), '1 min 30 sec');
  assert.equal(timeWords(30), '30 sec');
  assert.equal(defaultTitle(new Date(2026, 11, 21)), 'Dec 21 Party');
  assert.equal(t('{n}칸 앞으로!', { n: 1 }), 'Forward 1 space!');
  assert.equal(t('{n}칸 앞으로!', { n: 4 }), 'Forward 4 spaces!');
  assert.deepEqual([1, 2, 3, 4, 11].map((n) => t('{n}등', { n })), ['1st', '2nd', '3rd', '4th', '11th']);
  assert.equal(t('영어 글이 없는 글'), '영어 글이 없는 글'); // 없으면 한국어 그대로
  setLang('ko');
  assert.equal(t('설정'), '설정');
});
