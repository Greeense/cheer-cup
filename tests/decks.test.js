// 미션카드 묶음 시험. 실행: node --test tests/*.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { applyDeck, deleteDeck, editsOf, loadDecks, nameTaken, renameDeck, saveDeck } from '../src/game/decks.js';
import { cardTarget, cardText, drawTargets } from '../src/game/game.js';
import { createRoom } from '../src/game/storage.js';

const load = (name) => JSON.parse(readFileSync(new URL('../src/data/' + name, import.meta.url), 'utf8'));
const base = load('missions.json').cards;
const fakeStore = (full = false) => {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      if (full) throw new Error('QuotaExceededError');
      map.set(k, v);
    },
  };
};
const edit = (cards, id, part) => cards.map((c) => (c.id === id ? { ...c, ...part } : c));

test('고친 글, 지명, 시간만 묶음에 들어간다', () => {
  let cards = drawTargets(base, 4);
  assert.deepEqual(editsOf(cards), {}); // 랜덤 지명 번호는 넣지 않는다
  cards = edit(cards, 1, { custom: ' 올해 가장 웃긴 일 ', seconds: 180 });
  cards = edit(cards, 2, { pick: 3 });
  cards = edit(cards, 3, { custom: '  ' }); // 비운 글은 원래 글
  cards = edit(cards, 4, { pick: 0, seconds: 0 }); // 0은 "지명 없음"을 고른 것
  assert.deepEqual(editsOf(cards), { 1: { custom: '올해 가장 웃긴 일', seconds: 180 }, 2: { pick: 3 }, 4: { pick: 0 } });
});

test('저장한 묶음을 다시 열어 카드에 넣고, 기본 카드로 되돌린다', () => {
  const store = fakeStore();
  const deck = saveDeck({ name: ' 연말정산 ', cards: edit(drawTargets(base, 4), 1, { custom: '올해의 나', seconds: 60 }) }, store);
  assert.equal(deck.name, '연말정산');
  const [saved] = loadDecks(store);
  assert.deepEqual(saved, deck);

  const other = edit(drawTargets(base, 4), 5, { custom: '다른 글' });
  const cards = applyDeck(other, saved, 4);
  assert.equal(cards.length, 50);
  assert.equal(cardText(cards[0]), '올해의 나');
  assert.equal(cards[0].seconds, 60);
  assert.equal(cardText(cards[4]), base[4].text); // 전에 고친 것은 남지 않는다
  assert.deepEqual(editsOf(applyDeck(cards, null, 4)), {});
});

test('지명한 번호가 인원보다 크면 인원 안에서 다시 정하고, 묶음은 그대로다', () => {
  const deck = { id: 'd1', name: '8명', edits: { 1: { pick: 7 }, 2: { pick: 2 } } };
  for (let i = 0; i < 30; i++) {
    const cards = applyDeck(drawTargets(base, 3), deck, 3);
    assert.ok(cardTarget(cards[0]) >= 1 && cardTarget(cards[0]) <= 3);
    assert.equal(cardTarget(cards[1]), 2);
  }
  assert.equal(deck.edits[1].pick, 7);
});

test('같은 묶음에 저장, 이름 바꾸기, 지우기', () => {
  const store = fakeStore();
  const a = saveDeck({ name: '가', cards: base }, store);
  const b = saveDeck({ name: '나', cards: base }, store);
  saveDeck({ id: a.id, name: '가', cards: edit(base, 1, { seconds: 30 }) }, store);
  assert.deepEqual(loadDecks(store).map((d) => [d.name, Object.keys(d.edits).length]), [['가', 1], ['나', 0]]); // 순서도 그대로
  assert.ok(nameTaken(loadDecks(store), ' 나 '));
  assert.ok(!nameTaken(loadDecks(store), '나', b.id)); // 자기 이름은 괜찮다
  assert.ok(renameDeck(b.id, '다', store));
  assert.ok(deleteDeck(a.id, store));
  assert.deepEqual(loadDecks(store).map((d) => d.name), ['다']);
});

test('묶음을 지워도 이미 만든 방의 카드는 그대로다', () => {
  const store = fakeStore();
  const deck = saveDeck({ name: '모임', cards: edit(drawTargets(base, 2), 1, { custom: '우리만 아는 이야기' }) }, store);
  const missions = applyDeck(drawTargets(base, 2), deck, 2);
  const room = createRoom({ players: [{ name: '가' }, { name: '나' }], board: load('board.json').cells, missions });
  deleteDeck(deck.id, store);
  assert.equal(room.missionCards.find((c) => c.id === 1).text, '우리만 아는 이야기');
});

test('저장소가 깨졌거나 꽉 차도 멈추지 않는다', () => {
  assert.deepEqual(loadDecks({ getItem: () => '{깨짐' }), []);
  assert.deepEqual(loadDecks({ getItem: () => '[null, {"id":1}]' }), []);
  assert.equal(saveDeck({ name: '가', cards: base }, fakeStore(true)), null);
});
