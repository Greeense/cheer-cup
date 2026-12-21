// 게임 기록 테스트. 실행: node --test (프로젝트 폴더에서)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { startGame, beginGame, rollDice, applyCell, dealCards, pickCard, startMission, pauseMission, resumeMission, resetMission, missionReady, missionPaused, redrawCard, nextTurn } from '../src/game/game.js';
import { createRoom } from '../src/game/storage.js';
import { addLog, clearLog, describe, dropRoomLog, loadLog, logFileName, logRoom, logText, MAX_LINES } from '../src/game/log.js';

const load = (name) => JSON.parse(readFileSync(new URL('../src/data/' + name, import.meta.url), 'utf8'));
const board = load('board.json').cells;
const missions = load('missions.json').cards;
const NAMES = ['현우', '서연', '도윤'];
// 카드마다 시간을 다르게: 홀수 번호는 시간 없음, 짝수 번호는 1분
const cards = missions.map((c) => ({ ...c, seconds: c.id % 2 ? undefined : 60 }));
const make = () => createRoom({ title: '토요일 밤', password: '1234', players: NAMES.map((name) => ({ name, photo: 'data:사진' })), board, missions: cards });
const face = (n) => () => (n - 1) / 6 + 0.01; // 주사위 숫자 정하기
// 순서를 현우 → 서연 → 도윤으로, 지명 번호를 2번으로 맞춘 시작한 방
function ready() {
  const room = make();
  const fix = (cards) => cards.map((c) => ({ ...c, target: c.target && 2 }));
  return beginGame({ ...room, order: room.players.map((p) => p.id), missionCards: fix(room.missionCards) });
}
const place = (room, i, position) => ({ ...room, players: room.players.map((p, k) => (k === i ? { ...p, position } : p)) });

function fakeStore(limit = Infinity) {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      if (v.length > limit) throw new Error('QuotaExceededError');
      map.set(k, v);
    },
    removeItem: (k) => map.delete(k),
  };
}

test('방 만들기, 다시 섞기, 시작, 한 판 더', () => {
  const room = make();
  assert.deepEqual(describe(null, room)[0], ['방', '"토요일 밤" 만듦 (3명, 맵 들판 길)']);
  assert.match(describe(null, room)[1][1], /^\S+ → \S+ → \S+$/);
  assert.match(describe(room, startGame(room))[0][1], /^다시 섞음\. \S+ → /);
  const on = ready();
  assert.deepEqual(describe({ ...on, started: false }, on), [['시작', '게임 시작. 첫 차례: 현우']]);
  assert.match(describe({ ...on, phase: 'finished' }, startGame(on))[0][1], /^한 판 더\. \S+ → /);
});

test('주사위 → 미션칸 → 카드 펼침 → 지명 미션 → 다음 차례', () => {
  const a = ready();
  const b = rollDice(a, face(2)).room;
  assert.deepEqual(describe(a, b), [['주사위', '현우 2 (출발 → 2번 칸)']]);
  const c = applyCell(b);
  assert.deepEqual(describe(b, c), [['칸', '현우 미션칸 도착']]);
  const d = { ...dealCards(c), cardChoices: [30, 1, 2] };
  assert.deepEqual(describe(c, d), [['카드', '미션카드 3장 펼침 (30번, 1번, 2번). 남은 카드 50장']]);
  const e = pickCard(d, 0);
  assert.deepEqual(describe(d, e), [['카드', '현우 미션카드 30번 뽑음: 나만 아는 맛집 하나 소개하기 (1분) → 2번 참가자 서연']]);
  const again = { ...redrawCard(e), cardChoices: [3, 4, 5] };
  assert.deepEqual(describe(e, again), [['카드', '현우 다시 뽑기'], ['카드', '미션카드 3장 펼침 (3번, 4번, 5번). 남은 카드 49장']]);
  const f = startMission(e, 0);
  assert.deepEqual(describe(e, f), [['미션', '서연 시작 (1분)']]);
  const g = pauseMission(f, 17500);
  assert.deepEqual(describe(f, g), [['미션', '서연 멈춤 (43초 남음)']]);
  assert.deepEqual(describe(g, resumeMission(g, 99000)), [['미션', '서연 이어서 (43초 남음)']]);
  assert.deepEqual(describe(f, resetMission(f)), [['미션', '서연 초기화 (1분)']]);
  assert.deepEqual(describe(g, resetMission(g)), [['미션', '서연 초기화 (1분)']]);
  assert.deepEqual(describe(f, nextTurn(f)), [['미션', '서연 종료'], ['차례', '서연']]);
  assert.deepEqual(describe(g, nextTurn(g))[0], ['미션', '서연 완료 (43초 남음)'], '시간이 남았을 때 끝냄');
  const free = pickCard(d, 1); // 1번 카드: 시간 없음
  assert.deepEqual(describe(d, free), [['카드', '현우 미션카드 1번 뽑음: ' + cards[0].text]]);
  assert.deepEqual(describe(free, nextTurn(free)), [['미션', '현우 완료'], ['차례', '서연']]);
});

test('앞으로칸, 뒤로칸, 쉬기칸과 건너뛰기, 빈칸', () => {
  const a = rollDice(ready(), face(3)).room;
  assert.deepEqual(describe(a, applyCell(a)), [['이동', '현우 앞으로 3칸 (3번 칸 → 6번 칸)']]);
  const b = rollDice(ready(), face(5)).room;
  assert.deepEqual(describe(b, applyCell(b)), [['이동', '현우 뒤로 3칸 (5번 칸 → 2번 칸)']]);
  // 옮겨 간 칸의 일도 한 줄씩 이어서 남는다
  assert.deepEqual(describe(applyCell(b), applyCell(applyCell(b))), [['칸', '현우 미션칸 도착']]);
  const far = applyCell(rollDice(place(ready(), 0, 8), face(1)).room);
  assert.deepEqual(describe(far, applyCell(far)), [['쉬기', '현우 1턴 쉬기']]);
  const c = rollDice(place(ready(), 0, 10), face(1)).room;
  const rest = applyCell(c);
  assert.deepEqual(describe(c, rest), [['쉬기', '현우 1턴 쉬기']]);
  const before = { ...nextTurn(rest), turnIndex: 2, phase: 'effect' };
  assert.deepEqual(describe(before, nextTurn(before)), [['쉬기', '현우 이번 차례 쉼 (0턴 남음)'], ['차례', '서연']]);
  const d = rollDice(place(ready(), 0, 6), face(1)).room;
  assert.deepEqual(describe(d, nextTurn(d)), [['차례', '서연']]);
});

test('골인: 주사위로도, 앞으로칸으로도 순위까지 적는다', () => {
  const a = place(ready(), 0, 24);
  const won = rollDice(a, face(6)).room;
  assert.deepEqual(describe(a, won), [
    ['주사위', '현우 6 (24번 칸 → 골)'],
    ['골인', '현우 1등. 순위: 1등 현우(0칸 남음), 2등 서연(26칸 남음), 2등 도윤(26칸 남음)'],
  ]);
  const b = rollDice(place(ready(), 0, 21), face(1)).room; // 22번: 앞으로 5칸
  assert.deepEqual(describe(b, applyCell(b)).map((l) => l[0]), ['이동', '골인']);
});

test('끝까지 아무렇게나 해도 일마다 한 줄 이상 남고, 사진과 비밀번호는 적지 않는다', () => {
  for (let n = 0; n < 50; n++) {
    const store = fakeStore();
    let room = make();
    logRoom(null, room, store);
    const go = (next) => {
      const count = loadLog(store).length;
      assert.ok(logRoom(room, next, store));
      assert.ok(loadLog(store).length > count, next.phase);
      room = next;
    };
    go(beginGame(room));
    while (room.phase !== 'finished') {
      if (room.phase === 'waiting') go(rollDice(room).room);
      else if (room.phase === 'moving' || (room.phase === 'effect' && room.effect.path)) go(applyCell(room) === room ? nextTurn(room) : applyCell(room));
      else if (room.phase === 'cardReady') go(dealCards(room));
      else if (room.phase === 'cardPicking') go(pickCard(room, 1));
      else if (missionReady(room)) go(Math.random() < 0.3 ? redrawCard(room) : room.drawnCard.seconds ? startMission(room, 0) : nextTurn(room));
      else if (missionPaused(room)) go(resumeMission(room, 0));
      else if (room.phase === 'mission' && Math.random() < 0.4) go(Math.random() < 0.5 ? resetMission(room) : pauseMission(room, 9000));
      else go(nextTurn(room));
    }
    const text = logText(store);
    assert.ok(!/undefined|null|NaN|data:|1234/.test(text.split('\n').slice(3).join('\n').replace(/^\S+ \S+/gm, '')), text);
    assert.ok(!text.includes(room.passwordHash));
  }
});

test('쌓기: 오래된 것부터 버리고, 방을 지우면 그 방 기록만 지운다', () => {
  const store = fakeStore();
  addLog(null, [['켬', '화면']], store, 1);
  addLog('a', [['차례', '현우'], ['차례', '서연']], store, 2);
  addLog('b', [['차례', '도윤']], store, 3);
  dropRoomLog('a', store);
  assert.deepEqual(loadLog(store), [[1, null, '켬', '화면'], [3, 'b', '차례', '도윤']]);
  addLog('b', Array.from({ length: MAX_LINES }, (_, i) => ['차례', '' + i]), store, 4);
  assert.equal(loadLog(store).length, MAX_LINES);
  assert.equal(loadLog(store)[0][3], '0');
  clearLog(store);
  assert.deepEqual(loadLog(store), []);
});

test('저장할 자리가 없거나 기록이 깨져도 게임을 막지 않는다', () => {
  assert.equal(addLog('a', [['차례', '현우']], fakeStore(5)), false);
  const broken = { getItem: () => '{깨짐', setItem() {}, removeItem() {} };
  assert.deepEqual(loadLog(broken), []);
  assert.equal(logRoom(null, { id: 'x' }, fakeStore()), false); // 망가진 방
});

test('파일 글과 이름', () => {
  const store = fakeStore();
  addLog('a', [['차례', '현우']], store, new Date(2026, 11, 17, 9, 5, 3).getTime());
  const now = new Date(2026, 11, 17, 21, 30, 0);
  assert.equal(logText(store, now), 'Cheer Cup! 게임 기록\n받은 때: 2026-12-17 21:30:00\n\n2026-12-17 09:05:03 [차례] 현우\n');
  assert.equal(logFileName(now), 'play_20261217_213000.txt');
});
