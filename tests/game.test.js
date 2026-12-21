// game.js 규칙 테스트. 실행: node --test (프로젝트 폴더에서)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createGame, rollDie, rollDice, nextTurn, currentPlayer, goalIndex,
  applyCell, dealCards, pickCard, startMission, pauseMission, resumeMission, resetMission, missionPaused, missionReady, redrawCard, missionLeft, playerById, startGame, rankPlayers, upgradeRoom, timeText, CARD_TEXT_MAX, MAX_CELL_MOVES, MISSION_TIMES,
} from '../src/game/game.js';

const load = (name) => JSON.parse(readFileSync(new URL('../src/data/' + name, import.meta.url), 'utf8'));
const board = load('board.json').cells;
const missions = load('missions.json').cards;
const people = (n) => Array.from({ length: n }, (_, i) => ({ name: '참가자' + (i + 1) }));
const always = (v) => () => (v - 1) / 6 + 0.01; // 늘 v가 나오는 주사위

test('보드는 27칸이고 칸 수가 기획과 같다', () => {
  assert.equal(board.length, 27);
  const count = (t) => board.filter((c) => c.type === t).length;
  assert.deepEqual(['start', 'mission', 'forward', 'back', 'rest', 'blank', 'goal'].map(count), [1, 14, 4, 3, 2, 2, 1]);
  assert.equal(board[0].type, 'start');
  assert.equal(board[26].type, 'goal');
  const values = (t) => board.filter((c) => c.type === t).map((c) => [c.index, c.value]);
  assert.deepEqual(values('forward'), [[3, 3], [9, 2], [15, 4], [22, 5]]);
  assert.deepEqual(values('back'), [[5, 3], [14, 3], [23, 4]]);
  assert.deepEqual(values('rest'), [[11, 1], [20, 1]]);
});

test('새 게임: 모두 출발 칸, 첫 사람 차례', () => {
  const room = createGame({ players: people(4), board });
  assert.equal(room.players.length, 4);
  assert.ok(room.players.every((p) => p.position === 0 && p.skipTurns === 0));
  assert.deepEqual(room.players.map((p) => p.num), [1, 2, 3, 4]);
  assert.equal(currentPlayer(room).id, 'p1');
  assert.equal(room.phase, 'waiting');
  assert.equal(goalIndex(room), 26);
});

test('참가자는 2~8명', () => {
  assert.throws(() => createGame({ players: people(1), board }));
  assert.throws(() => createGame({ players: people(9), board }));
  assert.doesNotThrow(() => createGame({ players: people(8), board }));
});

test('주사위는 1~6만 나온다', () => {
  assert.equal(rollDie(() => 0), 1);
  assert.equal(rollDie(() => 0.9999), 6);
  for (let i = 0; i < 500; i++) {
    const v = rollDie();
    assert.ok(v >= 1 && v <= 6);
  }
});

test('굴리면 그 수만큼 한 칸씩 지나가고, 원래 방은 바뀌지 않는다', () => {
  const room = createGame({ players: people(2), board });
  const r = rollDice(room, always(4));
  assert.equal(r.value, 4);
  assert.deepEqual(r.path, [1, 2, 3, 4]);
  assert.equal(r.room.players[0].position, 4);
  assert.equal(r.room.players[1].position, 0);
  assert.equal(r.room.phase, 'moving');
  assert.deepEqual(r.room.lastRoll, { playerId: 'p1', value: 4, from: 0, to: 4 });
  assert.equal(room.players[0].position, 0, '원래 방은 그대로');
});

test('굴린 뒤에는 차례를 넘겨야 다시 굴릴 수 있다', () => {
  const room = createGame({ players: people(2), board });
  const r = rollDice(room, always(2));
  assert.throws(() => rollDice(r.room));
  const next = nextTurn(r.room);
  assert.equal(currentPlayer(next).id, 'p2');
  assert.equal(next.phase, 'waiting');
});

test('차례는 순서대로 돌고 마지막 다음은 처음', () => {
  let room = createGame({ players: people(3), board });
  const seen = [];
  for (let i = 0; i < 6; i++) {
    seen.push(currentPlayer(room).id);
    room = nextTurn(rollDice(room, always(1)).room);
  }
  assert.deepEqual(seen, ['p1', 'p2', 'p3', 'p1', 'p2', 'p3']);
});

test('골은 숫자가 남아도 골에서 멈추고 바로 끝난다', () => {
  let room = createGame({ players: people(2), board });
  room = { ...room, players: room.players.map((p, i) => (i === 0 ? { ...p, position: 24 } : p)) };
  const r = rollDice(room, always(6));
  assert.deepEqual(r.path, [25, 26]);
  assert.equal(r.room.players[0].position, 26);
  assert.equal(r.room.phase, 'finished');
  assert.equal(r.room.winnerId, 'p1');
  assert.equal(nextTurn(r.room), r.room, '끝난 뒤에는 차례가 넘어가지 않는다');
  assert.throws(() => rollDice(r.room));
});

test('쉬는 사람은 1턴 줄이고 건너뛴다', () => {
  let room = createGame({ players: people(3), board });
  room = { ...room, players: room.players.map((p) => (p.id === 'p2' ? { ...p, skipTurns: 1 } : p)) };
  room = nextTurn(rollDice(room, always(1)).room);
  assert.equal(currentPlayer(room).id, 'p3');
  assert.equal(room.players.find((p) => p.id === 'p2').skipTurns, 0);
  room = nextTurn(rollDice(room, always(1)).room);
  assert.equal(currentPlayer(room).id, 'p1');
  room = nextTurn(rollDice(room, always(1)).room);
  assert.equal(currentPlayer(room).id, 'p2', '다 쉬었으면 다시 차례가 온다');
});

test('말 2개로 번갈아 굴리면 언젠가 골에 간다', () => {
  let room = createGame({ players: people(2), board });
  let turns = 0;
  while (room.phase !== 'finished' && turns < 200) {
    const r = rollDice(room);
    room = r.room.phase === 'finished' ? r.room : nextTurn(r.room);
    turns++;
  }
  assert.equal(room.phase, 'finished');
  const winner = room.players.find((p) => p.id === room.winnerId);
  assert.equal(winner.position, 26);
});

// ---------- 2단계: 칸 효과와 카드 ----------

const game = (n = 4, more = {}) => createGame({ players: people(n), board, missions, ...more });
const withTime = (seconds) => missions.map((c) => ({ ...c, seconds })); // 모든 카드에 시간을 넣은 것
const timed = () => game(4, { missions: withTime(60) });
const put = (room, id, patch) => ({ ...room, players: room.players.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
// 첫 사람이 v를 굴려 도착한 칸의 효과까지
const land = (room, v) => applyCell(rollDice(room, always(v)).room);
// 말이 선 칸의 일을 더 할 것이 없을 때까지 이어서 한다 (화면의 arrive와 같은 흐름)
const settle = (room) => {
  while (room.phase === 'moving' || (room.phase === 'effect' && room.effect.path)) {
    const next = applyCell(room);
    if (next === room) break;
    room = next;
  }
  return room;
};
const road = (...cells) => ({ board: [{ type: 'start' }, ...cells.map(([type, value]) => ({ type, value })), { type: 'goal' }] });

test('카드 파일: 모두 50장. 이야기 30장(지명 10), 행동 20장(지명 7)', () => {
  const count = (act, named) => missions.filter((c) => !!c.act === act && !!c.named === named).length;
  assert.deepEqual([count(false, false), count(false, true), count(true, false), count(true, true)], [20, 10, 13, 7]);
  assert.equal(new Set(missions.map((c) => c.id)).size, 50, 'id가 겹치지 않는다');
  assert.equal(new Set(missions.map((c) => c.text)).size, 50, '글이 겹치지 않는다');
  assert.ok(missions.every((c) => c.text.trim().length > 0 && c.text.length <= CARD_TEXT_MAX));
});

test('지명 번호는 참가자 수 안에서만 정해지고, 지명 카드가 아니면 비어 있다', () => {
  for (const n of [2, 5, 8]) {
    const room = game(n);
    missions.forEach((c, i) => {
      const card = room.missionCards[i];
      if (c.named) assert.ok(card.target >= 1 && card.target <= n);
      else assert.equal(card.target, null);
    });
  }
  assert.ok(game(4, { random: () => 0.999999 }).missionCards.every((c) => c.target === null || c.target === 4));
});

test('미션칸에 서면 카드 뽑기를 기다리고, 뽑기 전에는 차례를 넘길 수 없다', () => {
  const m = land(game(), 1);
  assert.equal(m.phase, 'cardReady');
  assert.throws(() => nextTurn(m));
  assert.throws(() => rollDice(m));
  const dealt = dealCards(m);
  assert.equal(dealt.phase, 'cardPicking');
  assert.throws(() => nextTurn(dealt));
  assert.throws(() => dealCards(dealt));
});

test('앞으로칸: 그만큼 옮기고, 옮겨 간 미션칸에서 카드를 뽑는다', () => {
  const room = land(game(), 3); // 3번 칸: 앞으로 3 → 6번(미션칸)
  assert.equal(room.phase, 'effect');
  assert.deepEqual(room.effect, { kind: 'forward', playerId: 'p1', value: 3, from: 3, to: 6, path: [4, 5, 6], moves: 1 });
  assert.equal(room.players[0].position, 6);
  const there = applyCell(room);
  assert.deepEqual([there.phase, there.effect, currentPlayer(there).id], ['cardReady', null, 'p1']);
  const next = nextTurn(pickCard(dealCards(there), 0));
  assert.equal(currentPlayer(next).id, 'p2');
});

test('옮겨 간 칸의 일도 이어서 한다: 쉬기, 또 앞으로, 빈칸, 골', () => {
  const rest = settle(land(put(game(), 'p1', { position: 8 }), 1)); // 9번 앞으로 2 → 11번 쉬기
  assert.deepEqual(rest.effect, { kind: 'rest', playerId: 'p1', value: 1 });
  assert.deepEqual([rest.players[0].position, rest.players[0].skipTurns], [11, 1]);
  assert.throws(() => applyCell(rest), '쉬기는 한 번만 적는다');
  assert.equal(currentPlayer(nextTurn(rest)).id, 'p2');

  // 뒤로 밀려서 앞으로칸에 서면 또 앞으로 간다 (2026-12-20 이전에 만든 방의 5번 칸)
  const old = game(2, { board: board.map((c) => (c.index === 5 ? { ...c, value: 2 } : c)) });
  const back = land(old, 5);
  assert.deepEqual([back.effect.kind, back.effect.to, back.effect.moves], ['back', 3, 1]);
  const ahead = applyCell(back);
  assert.deepEqual([ahead.effect.kind, ahead.effect.from, ahead.effect.to, ahead.effect.moves], ['forward', 3, 6, 2]);
  assert.equal(applyCell(ahead).phase, 'cardReady');

  const blank = land(game(2, road(['forward', 1], ['blank'], ['mission'])), 1);
  assert.equal(applyCell(blank), blank, '빈칸이면 더 할 일이 없다');
  const won = settle(land(game(2, road(['forward', 1], ['forward', 1])), 1));
  assert.deepEqual([won.phase, won.winnerId], ['finished', 'p1']);
});

test('두 칸 사이를 끝없이 오가지 않는다', () => {
  let room = land(game(2, road(['forward', 1], ['back', 1], ['mission'])), 1);
  for (let k = 1; k < MAX_CELL_MOVES; k++) room = applyCell(room);
  assert.equal(room.effect.moves, MAX_CELL_MOVES);
  assert.equal(applyCell(room), room);
  const next = nextTurn(room);
  assert.deepEqual([currentPlayer(next).id, next.effect], ['p2', null]);
});

test('지금 보드에서는 앞으로·뒤로칸에서 한 번 옮기면 미션칸, 쉬기칸, 골에 선다', () => {
  for (const c of board.filter((x) => x.type === 'forward' || x.type === 'back')) {
    const room = applyCell({ ...put(game(), 'p1', { position: c.index }), phase: 'moving' });
    assert.ok(['mission', 'rest', 'goal'].includes(board[room.players[0].position].type), c.index + '번 칸');
  }
});

test('앞으로 효과로 골에 닿으면 골에서 멈추고 바로 끝난다', () => {
  const room = land(put(game(), 'p1', { position: 21 }), 1); // 22번 칸: 앞으로 5 → 골(26)
  assert.equal(room.phase, 'finished');
  assert.equal(room.winnerId, 'p1');
  assert.deepEqual(room.effect.path, [23, 24, 25, 26]);
});

test('카드는 서로 다른 3장이 펼쳐지고, 한 판 안에서는 뽑은 카드가 다시 나오지 않는다', () => {
  let room = game(2);
  const seen = [];
  for (let i = 0; i < missions.length - 2; i++) {
    room = dealCards({ ...room, phase: 'cardReady' });
    assert.equal(new Set(room.cardChoices).size, 3);
    assert.ok(room.cardChoices.every((id) => !seen.includes(id)), '이미 뽑은 카드가 펼쳐졌다');
    room = pickCard(room, i % 3);
    seen.push(room.drawnCard.id);
  }
  assert.equal(new Set(seen).size, missions.length - 2);
  // 남은 카드가 2장뿐이면 쓴 카드까지 다시 섞는다
  room = dealCards({ ...room, phase: 'cardReady' });
  assert.equal(room.cardChoices.length, 3);
  assert.deepEqual(room.used, []);
});

test('시간이 없는 카드: 타이머 없이, 다 하면 바로 다음 사람으로 넘어간다', () => {
  assert.ok(missions.every((c) => !c.seconds), '처음 카드에는 시간이 없다');
  const room = pickCard(dealCards(land(game(), 1)), 0);
  assert.deepEqual([room.phase, room.drawnCard.seconds, missionLeft(room)], ['mission', null, null]);
  assert.throws(() => startMission(room), '잴 시간이 없다');
  assert.throws(() => resetMission(room));
  assert.throws(() => pauseMission(room));
  assert.equal(redrawCard(room).phase, 'cardPicking', '다시 뽑을 수 있다');
  const next = nextTurn(room);
  assert.deepEqual([currentPlayer(next).id, next.phase, next.drawnCard], ['p2', 'waiting', null]);
});

test('시간은 카드마다 다르게 넣을 수 있다', () => {
  const times = { 1: 180, 2: 30, 3: 0 };
  const room = game(4, { missions: missions.map((c) => ({ ...c, seconds: times[c.id] })) });
  assert.deepEqual(room.missionCards.slice(0, 4).map((c) => c.seconds), [180, 30, null, null]);
  const pick = (id) => pickCard({ ...dealCards(land(room, 1)), cardChoices: [id, 10, 11] }, 0);
  assert.equal(missionLeft(pick(1)), 180);
  assert.equal(startMission(pick(1), 1000).missionEndsAt, 181000);
  assert.equal(startMission(pick(2), 1000).missionEndsAt, 31000);
  assert.equal(missionLeft(pick(3)), null);
  assert.deepEqual([10, 60, 90, 180].map(timeText), ['10초', '1분', '1분 30초', '3분']);
  assert.equal(new Set(MISSION_TIMES.map(timeText)).size, MISSION_TIMES.length);
});

test('시간을 넣은 카드: "미션 시작"을 눌러야 세고, 시작했으면 시간이 남아도 끝낼 수 있다', () => {
  const drawn = pickCard(dealCards(land(timed(), 1)), 0);
  assert.equal(drawn.phase, 'mission');
  assert.equal(drawn.missionEndsAt, null);
  assert.throws(() => nextTurn(drawn), /시작하지 않았어요/);
  const room = startMission(drawn, 1000);
  assert.equal(room.phase, 'mission');
  assert.throws(() => startMission(room, 2000), '두 번 시작하면 시간이 늘어난다');
  assert.equal(room.missionEndsAt, 61000);
  assert.equal(missionLeft(room, 1000), 60);
  assert.equal(missionLeft(room, 60001), 1);
  assert.equal(missionLeft(room, 70000), 0);
  // 세는 중("미션 완료"), 멈춘 때, 시간이 다 된 뒤("미션 종료") 모두 다음 사람으로 넘어간다
  for (const r of [room, pauseMission(room, 5000), startMission(drawn, 0)]) {
    const next = nextTurn(r);
    assert.equal(currentPlayer(next).id, 'p2');
    assert.deepEqual([next.drawnCard, next.missionEndsAt, next.missionPausedMs], [null, null, null]);
  }
});

test('멈춤과 다시: 멈춘 동안에는 시간이 흐르지 않고, 남은 시간부터 이어서 센다', () => {
  const ready = pickCard(dealCards(land(timed(), 1)), 0);
  assert.throws(() => pauseMission(ready), '시작하기 전에는 멈출 것이 없다');
  assert.throws(() => resumeMission(ready));
  const run = startMission(ready, 1000);
  assert.throws(() => resumeMission(run), '세는 중에는 이어서 셀 것이 없다');
  const stop = pauseMission(run, 18500); // 17.5초 지남
  assert.equal(missionPaused(stop), true);
  assert.equal(missionReady(stop), false);
  assert.equal(missionLeft(stop, 18500), 43);
  assert.equal(missionLeft(stop, 9e9), 43, '아무리 기다려도 그대로');
  assert.throws(() => startMission(stop), '시작을 다시 누를 수는 없다');
  assert.throws(() => redrawCard(stop), '멈춰도 카드는 못 바꾼다');
  assert.throws(() => pauseMission(stop));
  const again = resumeMission(stop, 100000);
  assert.equal(missionPaused(again), false);
  assert.equal(again.missionEndsAt, 142500);
  assert.equal(missionLeft(again, 142499), 1);
  assert.equal(missionLeft(again, 142500), 0);
  assert.equal(pauseMission(run, 61000), run, '시간이 다 된 뒤에 눌린 멈춤은 아무 일도 하지 않는다');
});

test('초기화: 처음 시간으로 돌아가 멈춰 있고, 다시를 눌러야 센다', () => {
  const ready = pickCard(dealCards(land(timed(), 1)), 0);
  assert.throws(() => resetMission(ready), /시작하지 않았어요/);
  const run = startMission(ready, 1000);
  // 세는 중, 멈춘 때, 시간이 다 된 뒤 모두 된다
  for (const room of [run, pauseMission(run, 30000)]) {
    const reset = resetMission(room);
    assert.equal(missionPaused(reset), true);
    assert.equal(missionLeft(reset, 9e9), 60);
    assert.throws(() => redrawCard(reset), '이미 시작한 미션은 카드를 못 바꾼다');
    assert.equal(resumeMission(reset, 5000).missionEndsAt, 65000);
    assert.equal(reset.drawnCard, ready.drawnCard, '카드는 그대로');
  }
});

test('모든 미션이 60초이던 때 저장한 방: 재던 미션만 이어서 재고, 다음 카드부터는 시간이 없다', () => {
  // 예전 방: 시간이 방에 하나 있고(missionSeconds) 카드에는 없다. 더 예전 방에는 missionPausedMs도 없다
  const old = (patch) => {
    const { missionPausedMs, ...room } = pickCard(dealCards(land(game(), 1)), 0);
    const bare = ({ seconds, ...card }) => card;
    return { ...room, missionSeconds: 60, missionCards: room.missionCards.map(bare), drawnCard: bare(room.drawnCard), ...patch };
  };
  const ready = upgradeRoom(old(), board);
  assert.ok(!('missionSeconds' in ready));
  assert.equal(missionLeft(ready), null);
  assert.equal(currentPlayer(nextTurn(ready)).id, 'p2', '시작 전이었으면 시간 없이 끝낸다');
  const run = upgradeRoom(old({ missionEndsAt: 61000 }), board);
  assert.equal(missionLeft(run, 21000), 40);
  assert.equal(missionLeft(pauseMission(run, 21000)), 40);
  assert.equal(missionLeft(resetMission(run)), 60);
  assert.equal(missionLeft(upgradeRoom(old({ missionPausedMs: 43000 }), board)), 43);
  const next = nextTurn(run);
  assert.equal(currentPlayer(next).id, 'p2');
  assert.equal(missionLeft(pickCard(dealCards(land(next, 1)), 0)), null);
  assert.equal(upgradeRoom(run, board), run, '한 번 바꾼 방은 그대로');
});

test('다시 뽑기: 시작하기 전에만 되고, 안 하기로 한 카드는 다시 나오지 않는다', () => {
  let room = pickCard(dealCards(land(timed(), 1)), 0);
  const seen = [room.drawnCard.id];
  for (let i = 0; i < missions.length - 3; i++) {
    room = redrawCard(room);
    assert.equal(room.phase, 'cardPicking');
    assert.deepEqual([room.drawnCard, room.doerId, room.missionEndsAt], [null, null, null]);
    assert.ok(room.cardChoices.every((id) => !seen.includes(id)), '안 하기로 한 카드가 또 나왔다');
    room = pickCard(room, 0);
    seen.push(room.drawnCard.id);
  }
  assert.equal(currentPlayer(room).id, 'p1', '다시 뽑아도 차례는 그대로');
  assert.equal(redrawCard(room).cardChoices.length, 3, '카드가 모자라면 다시 섞는다');
  assert.throws(() => redrawCard(startMission(room)), '시작한 뒤에는 못 바꾼다');
});

test('지명 미션은 지명된 번호의 참가자가 한다', () => {
  const r = dealCards(land(game(), 1));
  const named = { ...r, missionCards: r.missionCards.map((c) => (c.id === 21 ? { ...c, target: 3 } : c)), cardChoices: [21, 1, 2] };
  assert.equal(pickCard(named, 0).doerId, 'p3');
  assert.equal(pickCard(named, 1).doerId, 'p1', '지명이 없으면 뽑은 사람');
  assert.throws(() => pickCard(named, 3));
});

test('뒤로칸: 저절로 그만큼 뒤로 가고, 옮겨 간 미션칸에서 카드를 뽑는다', () => {
  const room = land(game(), 5); // 5번 칸: 뒤로 3 → 2번(미션칸)
  assert.equal(room.phase, 'effect');
  assert.deepEqual(room.effect, { kind: 'back', playerId: 'p1', value: 3, from: 5, to: 2, path: [4, 3, 2], moves: 1 });
  assert.equal(room.players[0].position, 2);
  assert.equal(applyCell(room).phase, 'cardReady');
  // 출발보다 뒤로는 가지 않는다
  const short = game(2, { board: [{ type: 'start' }, { type: 'back', value: 3 }, { type: 'goal' }] });
  const home = land(short, 1);
  assert.deepEqual(home.effect.path, [0]);
  assert.equal(applyCell(home), home, '출발 칸에서는 할 일이 없다');
});

test('쉬기칸: 다음 차례를 저절로 건너뛰고, 건너뛴 사람을 알려 준다', () => {
  let room = land(put(game(3), 'p1', { position: 8 }), 3); // 11번 칸: 1턴 쉬기
  assert.equal(room.phase, 'effect');
  assert.deepEqual(room.effect, { kind: 'rest', playerId: 'p1', value: 1 });
  assert.deepEqual(room.players.map((p) => [p.position, p.skipTurns]), [[11, 1], [0, 0], [0, 0]]);
  const turns = [];
  for (let i = 0; i < 5; i++) {
    room = nextTurn(room);
    turns.push([currentPlayer(room).id, room.skipped]);
    room = { ...room, phase: 'moving' };
  }
  assert.deepEqual(turns, [['p2', []], ['p3', []], ['p2', [{ playerId: 'p1', left: 0 }]], ['p3', []], ['p1', []]]);
});

test('빈칸: 아무 일도 없고 바로 다음 사람', () => {
  const there = rollDice(put(game(), 'p1', { position: 5 }), always(2)).room; // 7번 칸
  assert.equal(applyCell(there), there);
  const next = nextTurn(there);
  assert.equal(currentPlayer(next).id, 'p2');
  assert.equal(next.players[0].position, 7);
});

test('벌칙카드가 있던 때 저장한 방도 새 칸으로 이어서 할 수 있다', () => {
  const now = game();
  const old = (patch) => ({
    ...now,
    board: now.board.map((c) => (['back', 'rest', 'blank'].includes(c.type) ? { ...c, type: 'penalty', value: null } : c)),
    penaltyCards: [{ id: 1, text: '2칸 뒤로', effect: 'back', value: 2, target: null }],
    used: { mission: [4, 9], penalty: [1] },
    cardKind: null,
    ...patch,
  });
  const up = (patch) => upgradeRoom(old(patch), board);
  assert.deepEqual(up({}), { ...now, used: [4, 9] });
  assert.equal(upgradeRoom(now, board), now, '새 방은 그대로');
  // 미션을 하던 중이면 그대로
  const card = now.missionCards[0];
  const mission = up({ phase: 'mission', cardKind: 'mission', drawnCard: card, doerId: 'p1' });
  assert.deepEqual([mission.phase, mission.drawnCard, 'cardKind' in mission], ['mission', card, false]);
  // 벌칙카드를 뽑던 중이면 그 칸의 새 효과를 받는다
  const at5 = put(now, 'p1', { position: 5 }).players;
  for (const patch of [{ phase: 'cardReady' }, { phase: 'cardPicking', cardChoices: [1, 2, 3] }, { phase: 'effect', effect: { kind: 'act', playerId: 'p1', value: 0 } }]) {
    const room = up({ ...patch, players: at5, cardKind: 'penalty' });
    assert.deepEqual([room.phase, room.effect, room.cardChoices], ['moving', null, []]);
    assert.equal(applyCell(room).effect.to, 2);
  }
  // 뒤로·쉬기 카드가 이미 적용됐으면 그것을 보여 준 뒤, 옮겨 간 칸의 일을 이어서 한다
  const effect = { kind: 'back', playerId: 'p1', value: 2, from: 5, to: 3, path: [4, 3] };
  const shown = up({ phase: 'effect', cardKind: 'penalty', effect, drawnCard: { id: 1 }, doerId: 'p1' });
  assert.deepEqual([shown.phase, shown.effect, shown.drawnCard], ['effect', effect, null]);
  assert.equal(currentPlayer(nextTurn(shown)).id, 'p2');
  const ahead = applyCell({ ...shown, players: put(now, 'p1', { position: 3 }).players });
  assert.deepEqual([ahead.effect.kind, ahead.effect.to, ahead.effect.moves], ['forward', 6, 2]);
});

test('카드까지 넣어 처음부터 끝까지: 언젠가 누가 골에 간다', () => {
  for (let n = 2; n <= 8; n += 3) {
    let room = game(n, { missions: n === 5 ? withTime(60) : missions });
    let turns = 0;
    while (room.phase !== 'finished' && turns < 2000) {
      room = rollDice(room).room;
      room = settle(room);
      if (room.phase === 'cardReady') room = pickCard(dealCards(room), turns % 3);
      if (room.phase === 'mission' && room.drawnCard.seconds) room = startMission(room, 0);
      if (room.phase !== 'finished') room = nextTurn(room);
      turns++;
    }
    assert.equal(room.phase, 'finished');
    assert.equal(playerById(room, room.winnerId).position, 26);
  }
});

// ---- 3단계: 순서와 순위 ----

test('시작: 순서를 섞어도 모두 한 번씩만 들어 있고, 참가자 번호는 그대로다', () => {
  for (let n = 2; n <= 8; n++) {
    const before = game(n);
    const room = startGame(before);
    assert.deepEqual([...room.order].sort(), before.players.map((p) => p.id).sort());
    assert.deepEqual(room.players.map((p) => p.num), Array.from({ length: n }, (_, i) => i + 1));
    assert.equal(currentPlayer(room).id, room.order[0]);
    assert.deepEqual(before.order, before.players.map((p) => p.id), '원래 방은 그대로');
  }
});

test('순서는 골고루 섞인다 (3명이면 6가지가 비슷하게 나온다)', () => {
  const seen = {};
  const base = game(3);
  for (let i = 0; i < 6000; i++) {
    const key = startGame(base).order.join();
    seen[key] = (seen[key] ?? 0) + 1;
  }
  assert.equal(Object.keys(seen).length, 6);
  for (const c of Object.values(seen)) assert.ok(c > 800 && c < 1200, '한 가지가 ' + c + '번');
});

test('섞인 순서대로 차례가 돈다', () => {
  let room = { ...startGame(game(4)), order: ['p3', 'p1', 'p4', 'p2'] };
  const turns = [];
  for (let i = 0; i < 5; i++) {
    turns.push(currentPlayer(room).id);
    room = nextTurn(rollDice(room, always(1)).room);
  }
  assert.deepEqual(turns, ['p3', 'p1', 'p4', 'p2', 'p3']);
});

test('한 판 더: 모두 출발로 돌아가고 쓴 카드도 비우지만, 지명 번호는 그대로다', () => {
  const base = game(4);
  const ended = {
    ...base,
    players: base.players.map((p, i) => ({ ...p, position: [26, 24, 24, 15][i], skipTurns: i })),
    phase: 'finished',
    winnerId: 'p1',
    used: [1, 2, 3],
    turnIndex: 2,
  };
  const again = startGame(ended);
  assert.ok(again.players.every((p) => p.position === 0 && p.skipTurns === 0));
  assert.deepEqual([again.phase, again.winnerId, again.turnIndex], ['waiting', null, 0]);
  assert.deepEqual(again.used, []);
  assert.deepEqual(again.missionCards, base.missionCards);
  assert.equal(ended.players[0].position, 26, '원래 방은 그대로');
});

test('순위: 남은 칸이 적은 순서, 같은 칸이면 같은 등수이고 그만큼 건너뛴다 (1, 2, 2, 4)', () => {
  const at = (...pos) => {
    const base = game(pos.length);
    return rankPlayers({ ...base, players: base.players.map((p, i) => ({ ...p, position: pos[i] })) });
  };
  assert.deepEqual(at(26, 24, 24, 15), [
    { playerId: 'p1', position: 26, left: 0, rank: 1 },
    { playerId: 'p2', position: 24, left: 2, rank: 2 },
    { playerId: 'p3', position: 24, left: 2, rank: 2 },
    { playerId: 'p4', position: 15, left: 11, rank: 4 },
  ]);
  assert.deepEqual(at(3, 10, 26, 0).map((r) => [r.playerId, r.rank]), [['p3', 1], ['p2', 2], ['p1', 3], ['p4', 4]]);
  assert.deepEqual(at(0, 26, 0, 0, 0).map((r) => r.rank), [1, 2, 2, 2, 2]);
});

test('4명 한 판: 섞고 시작해서 끝까지 가면 골인한 사람만 1등이다', () => {
  let room = startGame(game(4));
  for (let i = 0; i < 2000 && room.phase !== 'finished'; i++) {
    room = rollDice(room).room;
    if (room.phase === 'moving') room = applyCell(room);
    if (room.phase === 'cardReady') room = pickCard(dealCards(room), i % 3);
    if (room.phase !== 'finished') room = nextTurn(room);
  }
  const ranks = rankPlayers(room);
  assert.deepEqual(ranks.filter((r) => r.rank === 1).map((r) => r.playerId), [room.winnerId]);
  assert.equal(ranks.length, 4);
});
