// 미션카드 묶음: 고친 카드 50장을 이름 붙여 이 기기에 저장해 두고, 방을 만들 때 골라 쓴다 (localStorage의 board-talk:decks).
// 묶음 하나 = { id, name, updatedAt, edits }. edits에는 원래 카드(missions.json)와 다른 것만 카드 번호별로 적는다: 글 custom, 지명 pick, 시간 seconds.
// 고치지 않은 카드는 원래 카드 그대로다. 방에는 카드 내용이 통째로 들어가므로, 묶음을 고치거나 지워도 이미 만든 방은 바뀌지 않는다.
import { refitTargets } from './game.js';

const DECKS = 'board-talk:decks';

const looksRight = (d) => typeof d?.id === 'string' && typeof d.name === 'string' && !!d.edits && typeof d.edits === 'object';

// 저장된 묶음 (먼저 만든 것부터). 깨졌거나 저장소를 쓸 수 없으면 빈 목록. store는 테스트할 때만 넣는다.
export function loadDecks(store) {
  try {
    const list = JSON.parse((store ?? localStorage).getItem(DECKS) ?? '[]');
    return Array.isArray(list) ? list.filter(looksRight) : [];
  } catch {
    return [];
  }
}

function write(decks, store) {
  try {
    (store ?? localStorage).setItem(DECKS, JSON.stringify(decks));
    return true;
  } catch {
    return false; // 자리가 꽉 찼거나 저장을 막아 둔 브라우저
  }
}

// 카드들에서 고친 것만 뽑는다. 지명 카드에 랜덤으로 정해진 번호(target)는 묶음에 넣지 않는다 (방마다 새로 정한다).
export function editsOf(cards) {
  const edits = {};
  for (const c of cards) {
    const e = {};
    const custom = c.custom?.trim();
    if (custom && custom !== c.text) e.custom = custom;
    if (c.pick !== undefined && c.pick !== null) e.pick = c.pick;
    if (c.seconds) e.seconds = c.seconds;
    if (Object.keys(e).length) edits[c.id] = e;
  }
  return edits;
}

// 카드를 묶음대로 바꾼다. deck이 없으면 기본 카드로 되돌린다. 지명한 번호가 인원보다 크면 인원 안에서 다시 정한다.
export function applyDeck(cards, deck, count, random = Math.random) {
  const next = cards.map(({ custom, pick, seconds, ...card }) => ({ ...card, ...deck?.edits[card.id] }));
  return refitTargets(next, count, count, random);
}

// 같은 이름의 다른 묶음이 있나
export const nameTaken = (decks, name, exceptId = null) => decks.some((d) => d.id !== exceptId && d.name === name.trim());

// 묶음을 저장한다. id가 있으면 그 묶음을 바꾸고 없으면 새로 만든다. 저장한 묶음을 돌려주고, 저장하지 못하면 null.
export function saveDeck({ id, name, cards }, store, now = Date.now()) {
  const decks = loadDecks(store);
  const deck = { id: id ?? 'd' + now.toString(36) + Math.random().toString(36).slice(2, 8), name: name.trim(), updatedAt: now, edits: editsOf(cards) };
  const next = decks.some((d) => d.id === deck.id) ? decks.map((d) => (d.id === deck.id ? deck : d)) : [...decks, deck];
  return write(next, store) ? deck : null;
}

export function renameDeck(id, name, store) {
  return write(loadDecks(store).map((d) => (d.id === id ? { ...d, name: name.trim() } : d)), store);
}

export function deleteDeck(id, store) {
  return write(loadDecks(store).filter((d) => d.id !== id), store);
}
