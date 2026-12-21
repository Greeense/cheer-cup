// 방 만들기·저장·비밀번호·지명 번호 테스트. 실행: node --test (프로젝트 폴더에서)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  cardTarget, cardText, drawTargets, refitTargets, startGame, beginGame, roomStatus, rollDice, applyCell, dealCards, pickCard, startMission, pauseMission, resumeMission, missionReady, nextTurn, missionLeft,
} from '../src/game/game.js';
import { createRoom, loadRooms, saveRoom, deleteRoom, rememberOpen, openRoomId, defaultTitle } from '../src/game/storage.js';
import { sha256, checkPassword } from '../src/game/password.js';

const load = (name) => JSON.parse(readFileSync(new URL('../src/data/' + name, import.meta.url), 'utf8'));
const board = load('board.json').cells;
const missions = load('missions.json').cards;
const people = (n) => Array.from({ length: n }, (_, i) => ({ name: '참가자' + (i + 1), color: '#' + i, base: '#b' + i, drink: 'latte' }));
const make = (extra = {}) => createRoom({ title: '토요일 밤', password: '1234', players: people(4), board, missions, ...extra });

// 브라우저 저장소 흉내. limit를 넘으면 진짜처럼 오류를 낸다.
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

test('SHA-256 값이 node의 값과 같다 (짧은 글, 긴 글, 한글, 64바이트 근처)', () => {
  const list = ['', 'abc', '비밀번호 1234', '가'.repeat(500), ...Array.from({ length: 140 }, (_, n) => 'x'.repeat(n))];
  for (const t of list) assert.equal(sha256(t), createHash('sha256').update(t, 'utf8').digest('hex'));
});

test('비밀번호: 맞을 때만 열리고, 방에 그대로 적혀 있지 않다', () => {
  const room = make({ password: '우리집 1234' });
  assert.ok(checkPassword(room, '우리집 1234'));
  assert.ok(!checkPassword(room, '우리집 1235'));
  assert.ok(!checkPassword(room, ''));
  assert.ok(!JSON.stringify(room).includes('우리집'));
  assert.notEqual(room.passwordHash, make({ password: '우리집 1234' }).passwordHash); // 방마다 값이 다르다
});

test('비밀번호를 비우면 잠그지 않는다', () => {
  const room = make({ password: '' });
  assert.equal(room.passwordHash, null);
  assert.ok(checkPassword(room, ''));
});

test('새 방: 이름·색·컵은 그대로, 이름을 비우면 번호, 제목을 비우면 날짜', () => {
  const list = people(3);
  list[1].name = '  ';
  const room = make({ title: ' ', players: list });
  assert.deepEqual(room.players.map((p) => p.name), ['참가자1', '2번', '참가자3']);
  assert.deepEqual(room.players.map((p) => [p.num, p.color, p.base, p.drink]), list.map((p, i) => [i + 1, p.color, p.base, p.drink]));
  assert.equal(room.title, defaultTitle());
  assert.equal(defaultTitle(new Date(2026, 11, 17)), '12월 17일 모임');
  assert.deepEqual([...room.order].sort(), ['p1', 'p2', 'p3']);
  assert.equal(roomStatus(room), 'ready');
});

test('방 만들기에서 본 지명 번호가 방에서도 그대로다', () => {
  const m = drawTargets(missions, 4);
  const room = make({ missions: m });
  assert.deepEqual(room.missionCards.map((c) => c.target), m.map((c) => c.target));
  assert.ok(m.every((c) => (c.named ? c.target >= 1 && c.target <= 4 : c.target === null)));
});

test('고친 미션카드는 그 방에만 들어가고, 비우면 원래 글이 나온다', () => {
  const store = fakeStore();
  const draft = drawTargets(missions, 4).map((c) => (c.id === 1 ? { ...c, custom: '  올해 가장 잘 산 물건 ' } : c.id === 2 ? { ...c, custom: '   ' } : c.id === 21 ? { ...c, custom: '올해 고마웠던 일 말하기' } : c));
  const room = make({ missions: draft });
  saveRoom(room, store);
  const saved = loadRooms(store)[0];
  const text = (r, id) => r.missionCards.find((c) => c.id === id).text;
  assert.equal(text(saved, 1), '올해 가장 잘 산 물건');
  assert.equal(text(saved, 2), missions.find((c) => c.id === 2).text);
  assert.equal(text(saved, 21), '올해 고마웠던 일 말하기');
  assert.equal(saved.missionCards.find((c) => c.id === 21).target, draft.find((c) => c.id === 21).target, '글을 고쳐도 지명은 그대로');
  assert.equal(text(saved, 3), missions.find((c) => c.id === 3).text, '안 고친 카드는 그대로');
  assert.equal(text(startGame(saved), 1), '올해 가장 잘 산 물건', '한 판 더 해도 그대로');
  assert.equal(text(make(), 1), missions.find((c) => c.id === 1).text, '다른 방은 원래 글');
  assert.deepEqual(refitTargets(draft, 4, 2).map(cardText), draft.map(cardText), '인원을 바꿔도 고친 글은 그대로');
});

test('지명을 넣고, 빼고, 다른 사람으로 바꿀 수 있다', () => {
  const picks = { 1: 3, 21: 0, 22: 4 }; // 1번은 원래 지명이 없고, 21·22번은 지명 카드
  const m = drawTargets(missions, 4).map((c) => (c.id in picks ? { ...c, pick: picks[c.id] } : c));
  const room = make({ missions: m });
  assert.deepEqual([1, 21, 22].map((id) => room.missionCards.find((c) => c.id === id).target), [3, null, 4]);
  assert.deepEqual(room.missionCards.map((c) => c.target), m.map(cardTarget), '설정 창에서 본 지명 그대로');
  assert.equal(pickCard({ ...room, phase: 'cardPicking', cardChoices: [1, 2, 3] }, 0).doerId, 'p3', '지명을 넣으면 그 사람이 한다');
  // 원래대로(pick을 지움) 하면 처음에 정해진 번호로 돌아간다
  assert.equal(cardTarget({ ...m[20], pick: undefined }), m[20].target);
});

test('직접 고른 지명은 인원이 바뀌어도 그대로이고, 그 참가자가 빠질 때만 다시 정한다', () => {
  for (let n = 0; n < 200; n++) {
    const cards = drawTargets(missions, 6).map((c) => (c.id === 1 ? { ...c, pick: 2 } : c.id === 2 ? { ...c, pick: 6 } : c.id === 21 ? { ...c, pick: 0 } : c));
    const of = (list, id) => cardTarget(list.find((c) => c.id === id));
    const more = refitTargets(cards, 6, 8);
    assert.deepEqual([1, 2, 21].map((id) => of(more, id)), [2, 6, null]);
    const less = refitTargets(cards, 6, 3);
    assert.deepEqual([of(less, 1), of(less, 21)], [2, null]);
    assert.ok(of(less, 2) >= 1 && of(less, 2) <= 3);
  }
});

test('인원을 줄이면 범위를 넘는 지명 번호만 다시 정한다', () => {
  for (let n = 0; n < 200; n++) {
    const before = drawTargets(missions, 8);
    const after = refitTargets(before, 8, 3);
    before.forEach((c, i) => {
      if (!c.named) assert.equal(after[i].target, null);
      else if (c.target <= 3) assert.equal(after[i].target, c.target);
      else assert.ok(after[i].target >= 1 && after[i].target <= 3);
    });
  }
});

test('인원을 늘리면 새로 온 번호도 골고루 지명되고, 나머지 번호는 그대로다', () => {
  const count = Array(9).fill(0);
  for (let n = 0; n < 3000; n++) {
    const before = drawTargets(missions, 4);
    const after = refitTargets(before, 4, 6);
    after.forEach((c, i) => {
      if (!c.named) return;
      count[c.target]++;
      assert.ok(c.target > 4 || c.target === before[i].target);
    });
  }
  const fair = (3000 * missions.filter((c) => c.named).length) / 6; // 6명이 똑같이 나눠 가질 때의 수
  for (let k = 1; k <= 6; k++) assert.ok(Math.abs(count[k] - fair) < fair * 0.08, k + '번: ' + count[k]);
});

test('저장·불러오기·지우기: 같은 방은 한 번만, 최근에 한 방부터', () => {
  const store = fakeStore();
  const a = make({ title: '가' });
  const b = make({ title: '나' });
  assert.deepEqual(loadRooms(store), []);
  assert.ok(saveRoom(a, store, 100));
  assert.ok(saveRoom(b, store, 200));
  assert.deepEqual(loadRooms(store).map((r) => r.title), ['나', '가']);
  assert.ok(saveRoom(beginGame(a), store, 300));
  assert.deepEqual(loadRooms(store).map((r) => [r.title, roomStatus(r)]), [['가', 'playing'], ['나', 'ready']]);
  assert.ok(deleteRoom(a.id, store));
  assert.deepEqual(loadRooms(store).map((r) => r.title), ['나']);
});

test('저장할 자리가 없으면 false이고, 전에 저장한 방은 남아 있다', () => {
  const a = make({ title: '가' });
  const store = fakeStore(JSON.stringify([a]).length + 200);
  assert.ok(saveRoom(a, store));
  assert.equal(saveRoom(make({ title: '나' }), store), false);
  assert.deepEqual(loadRooms(store).map((r) => r.title), ['가']);
});

test('저장된 것이 깨졌거나 저장소가 없으면 빈 목록', () => {
  const store = fakeStore();
  for (const bad of ['{{', 'null', '{"a":1}', '[null, {"id":"x"}, 3]']) {
    store.setItem('board-talk:rooms', bad);
    assert.deepEqual(loadRooms(store), []);
  }
  // 망가진 방이 섞여 있어도 나머지 방은 나온다
  const good = make({ title: '멀쩡한 방' });
  const broken = [{ ...good, id: 'a', players: good.players.slice(1) }, { ...good, id: 'b', turnIndex: 9 }, { ...good, id: 'c', phase: 'finished' }];
  store.setItem('board-talk:rooms', JSON.stringify([...broken, good]));
  assert.deepEqual(loadRooms(store).map((r) => r.title), ['멀쩡한 방']);
  const blocked = { getItem: () => { throw new Error('막힘'); }, setItem: () => { throw new Error('막힘'); }, removeItem: () => { throw new Error('막힘'); } };
  assert.deepEqual(loadRooms(blocked), []);
  assert.equal(saveRoom(make(), blocked), false);
  rememberOpen('x', blocked);
  assert.equal(openRoomId(blocked), null);
});

test('열어 둔 방 기억하기', () => {
  const store = fakeStore();
  rememberOpen('r1', store);
  assert.equal(openRoomId(store), 'r1');
  rememberOpen(null, store);
  assert.equal(openRoomId(store), null);
});

// 저장했다가 다시 불러온 것과 같은 일
const reload = (room) => {
  const store = fakeStore();
  saveRoom(room, store);
  const { updatedAt, ...rest } = loadRooms(store)[0];
  const { updatedAt: _, ...same } = room;
  assert.deepEqual(rest, same);
  return loadRooms(store)[0];
};

test('어느 순간에 껐다 켜도 이어진다: 매번 저장하고 불러오며 끝까지 한 판', () => {
  const seen = new Set();
  for (let game = 0; game < 30; game++) {
    let room = reload(beginGame(make({ missions: missions.map((c) => ({ ...c, seconds: c.id % 2 ? 60 : 0 })) })));
    for (let step = 0; step < 5000 && roomStatus(room) !== 'done'; step++) {
      seen.add(room.phase);
      if (room.phase === 'waiting') room = rollDice(room).room;
      else if (room.phase === 'moving' || (room.phase === 'effect' && room.effect.path)) {
        const next = applyCell(room);
        room = next === room ? nextTurn(room) : next;
      } else if (room.phase === 'cardReady') room = dealCards(room);
      else if (room.phase === 'cardPicking') room = pickCard(room, step % 3);
      else if (missionReady(room)) room = room.drawnCard.seconds ? startMission(room, 1000) : nextTurn(room);
      else if (room.phase === 'mission') {
        assert.equal(missionLeft(room, 1000 + 20000), 40); // 20초 뒤에 다시 켜면 40초 남아 있다
        const stop = reload(pauseMission(room, 21000)); // 멈춘 채 껐다 켜면 40초에 멈춰 있다
        assert.equal(missionLeft(stop, 9e9), 40);
        room = reload(resumeMission(stop, 500000));
        assert.equal(missionLeft(room, 510000), 30);
        room = nextTurn(room);
      } else room = nextTurn(room);
      room = reload(room);
    }
    assert.equal(roomStatus(room), 'done');
  }
  assert.deepEqual([...seen].sort(), ['cardPicking', 'cardReady', 'effect', 'mission', 'moving', 'waiting']);
});
