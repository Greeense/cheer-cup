// Cheer Cup! 게임 규칙.
// 화면(React)도 3D(Three.js)도 전혀 모른다. 방 상태를 받아서 새 방 상태를 돌려주기만 한다.
// 그래서 브라우저 없이 node로 규칙만 따로 테스트할 수 있다 (tests/game.test.js).
//
// 여기에 있는 것: 방 만들기(카드 지명 번호), 순서 섞기, 주사위와 이동, 칸 효과, 카드, 쉬기, 순위.
// 방을 이 기기에 저장하고 지우는 것은 storage.js, 비밀번호는 password.js가 한다.
//
// 한 차례의 흐름 (phase):
//   waiting ─rollDice→ moving ─applyCell→ 미션칸: cardReady ─dealCards→ cardPicking ─pickCard→ mission
//                                         앞으로·뒤로·쉬기칸: effect · 빈칸: moving 그대로 · 골: finished
//   mission: 시간이 없는 카드(보통): 다 하면 nextTurn, 또는 redrawCard(cardPicking으로 돌아가 다시 고르기)
//            시간을 넣은 카드: startMission(세기 시작) 또는 redrawCard.
//              시작한 뒤에는 pauseMission(멈춤) · resumeMission(이어서 세기) · resetMission(처음 시간으로)
//              시작했으면 시간이 남아 있어도 nextTurn으로 끝낼 수 있다
//   effect: 앞으로·뒤로로 옮겨 갔으면 그 칸에도 applyCell (말이 선 칸의 일은 늘 한다). 더 할 일이 없으면 nextTurn
//   mission·effect·moving(빈칸) ─nextTurn→ waiting (다음 사람)

export const DICE_SIDES = 6;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const MISSION_TIMES = [10, 20, 30, 60, 120, 180, 300]; // 방 만들기에서 카드에 넣을 수 있는 시간(초)
export const CARD_CHOICES = 3; // 한 번에 펼치는 카드 수
export const MAX_CELL_MOVES = 3; // 한 차례에 앞으로·뒤로칸이 말을 옮기는 횟수. 두 칸 사이를 끝없이 오가지 않게 한다
export const CARD_TEXT_MAX = 40; // 방 만들기에서 고쳐 쓰는 카드 글의 길이

// 카드에 나올 글. 방을 만들 때 고쳐 쓴 글(custom)이 있으면 그 글이고, 비었으면 원래 글(text)이다.
export const cardText = (card) => card.custom?.trim() || card.text;
// 지명 번호 (없으면 null). 방을 만들 때 고른 것(pick, 0이면 지명 없음)이 있으면 그것이고, 없으면 랜덤으로 정해 둔 번호(target)다.
export const cardTarget = (card) => (card.pick ?? card.target) || null;

// 초를 읽기 쉽게: 30 → "30초", 60 → "1분", 90 → "1분 30초"
export const timeText = (s) => [s >= 60 && Math.floor(s / 60) + '분', (s % 60 || s < 60) && (s % 60) + '초'].filter(Boolean).join(' ');

const pickNumber = (count, random) => Math.min(count, Math.floor(random() * count) + 1); // 1 ~ count

// 지명 카드(named)마다 지명 번호(target)를 참가자 수 안에서 랜덤으로 정한다. 지명 카드가 아니면 null.
export function drawTargets(cards, count, random = Math.random) {
  return cards.map((c) => ({ ...c, target: c.named ? pickNumber(count, random) : null }));
}

// 방을 만드는 중에 참가자 수가 바뀌었을 때 지명 번호 맞추기. 되도록 이미 정한 번호를 그대로 둔다.
// 줄이면: 범위를 넘는 번호만 다시 정한다. 늘리면: 새로 온 번호도 똑같은 가능성으로 지명되게, 그만큼만 새 번호로 바꾼다.
// 직접 고른 번호(pick)는 그 참가자가 빠질 때만 다시 정한다.
export function refitTargets(cards, before, after, random = Math.random) {
  return cards.map((card) => {
    const c = card.pick > after ? { ...card, pick: pickNumber(after, random) } : card;
    if (!c.named) return c;
    if (c.target > after) return { ...c, target: pickNumber(after, random) };
    const k = after > before ? pickNumber(after, random) : 0;
    return k > before ? { ...c, target: k } : c;
  });
}

const cellsOf = (board) => board.map((c, i) => ({ index: i, type: c.type, value: c.value ?? null }));

// 새 게임(방)을 만든다.
// players: [{ id?, name, photo?, color, base, drink, face }] (색, 컵 내용물, 표정은 규칙에 쓰지 않고 그대로 들고만 있는다)
// board: [{ type, value? }], missions: [{ id, text, custom?, named?, target?, pick?, seconds? }]
// seconds는 그 미션을 할 시간(초)이다. 없으면 시간을 재지 않는다.
// 지명 번호(target)는 방 만들기 화면에서 정해 온 것을 쓰고, 없으면 여기서 정한다. 그 방에서는 바뀌지 않는다.
export function createGame({
  players,
  board,
  mapId = 'field',
  missions = [],
  random = Math.random,
}) {
  if (!Array.isArray(players) || players.length < MIN_PLAYERS || players.length > MAX_PLAYERS) {
    throw new Error('참가자는 ' + MIN_PLAYERS + '~' + MAX_PLAYERS + '명이어야 해요');
  }
  if (!Array.isArray(board) || board.length < 2) throw new Error('보드 칸이 없어요');
  const list = players.map((p, i) => {
    const name = p.name?.trim() || i + 1 + '번'; // 이름을 비우면 번호로 부른다
    return { ...p, id: p.id ?? 'p' + (i + 1), num: i + 1, name, photo: p.photo ?? null, position: 0, skipTurns: 0 };
  });
  const target = (c) => {
    if (!(c.pick ?? c.named)) return null;
    const t = cardTarget(c);
    return t >= 1 && t <= list.length ? t : pickNumber(list.length, random);
  };
  return {
    mapId,
    board: cellsOf(board),
    players: list,
    order: list.map((p) => p.id), // 진행 순서. 처음에는 참가자 번호 순서이고 startGame이 섞는다
    turnIndex: 0,
    // waiting: 주사위를 기다림 · moving: 굴려서 이동함 · cardReady: 카드 뽑기를 기다림 · cardPicking: 3장 중 고르는 중
    // mission: 미션카드를 뽑음 (missionEndsAt과 missionPausedMs가 둘 다 비어 있으면 시간을 재기 전이거나, 시간이 없는 카드) · effect: 앞으로·뒤로·쉬기를 보여 주는 중 · finished: 누가 골인해서 끝남
    phase: 'waiting',
    lastRoll: null,
    winnerId: null,
    missionCards: missions.map((c) => ({ id: c.id, text: cardText(c), target: target(c), seconds: c.seconds || null })),
    used: [], // 이번 판에 뽑은 카드 id
    skipped: [], // 이번 차례가 오기 전에 쉬어서 건너뛴 사람 [{ playerId, left }]
    started: false, // 대기실에서 "게임 시작"을 눌렀는지
    ...noCard,
  };
}

// 한 차례 동안만 쓰는 칸들. 차례가 넘어가면 비운다.
const noCard = {
  cardChoices: [], // 펼친 3장의 id
  drawnCard: null, // 고른 카드
  doerId: null, // 그 카드를 할 사람 (지명 카드면 지명된 사람)
  missionEndsAt: null, // 미션이 끝나는 시각. 세는 중이 아니면 null (새로고침해도 처음부터 다시 세지 않게 시각으로 둔다)
  missionPausedMs: null, // 멈춰 두었을 때 남은 시간(1000분의 1초). 멈춘 동안에는 missionEndsAt이 null이다
  effect: null, // { kind: 'forward' | 'back' | 'rest', playerId, value, from?, to?, path?, moves? } (moves: 이번 차례에 칸이 말을 옮긴 횟수)
};

// 한 판 준비: 진행 순서를 랜덤으로 섞고, 모두 출발 칸에서 쉬는 턴 없이 시작한다.
// 대기실에 들어올 때, "다시 섞기", "한 판 더" 모두 이 함수를 부른다.
// 참가자 번호와 지명 번호는 방을 만들 때 정한 그대로이고, 카드는 이번 판에 하나도 안 쓴 상태가 된다.
export function startGame(room, random = Math.random) {
  return {
    ...room,
    ...noCard,
    players: room.players.map((p) => ({ ...p, position: 0, skipTurns: 0 })),
    order: shuffle(room.players.map((p) => p.id), random),
    turnIndex: 0,
    phase: 'waiting',
    lastRoll: null,
    winnerId: null,
    used: [],
    skipped: [],
    started: false,
  };
}

// 예전 규칙으로 저장한 방을 지금 규칙에 맞춘다
export const upgradeRoom = (old, board) => timePerCard(withoutPenalty(old, board));

// 벌칙카드가 있던 때(2026-12-17 이전)에 저장한 방. 칸 수는 같아서 말은 제자리에 있다.
// 벌칙카드를 뽑던 중이었으면 그 칸에 막 도착한 때로 돌려서 새 칸 효과를 받게 한다.
function withoutPenalty(old, board) {
  if (!old.penaltyCards) return old;
  const { penaltyCards, cardKind, ...rest } = old;
  const room = { ...rest, board: cellsOf(board), used: old.used?.mission ?? [] };
  if (cardKind !== 'penalty') return room;
  const applied = old.phase === 'effect' && old.effect.kind !== 'act'; // 뒤로·쉬기 카드는 이미 적용되어 있다
  return { ...room, ...noCard, phase: applied ? 'effect' : 'moving', effect: applied ? old.effect : null };
}

// 모든 미션이 60초이던 때(2026-12-20 이전)에 저장한 방. 이제 시간은 카드마다 따로 있고, 예전 카드에는 시간이 없다.
// 시간을 재던 중에 껐으면 그 미션만 남은 시간을 이어서 잰다.
function timePerCard(old) {
  if (!('missionSeconds' in old)) return old;
  const { missionSeconds, ...room } = old;
  return inMission(room) && !missionReady(room) ? { ...room, drawnCard: { ...room.drawnCard, seconds: missionSeconds } } : room;
}

// 대기실에서 "게임 시작"을 눌렀을 때
export const beginGame = (room) => ({ ...room, started: true });

// 저장된 방이 어디까지 갔는지: 'ready' 아직 시작 전 · 'playing' 하는 중 · 'done' 끝남
export const roomStatus = (room) => (room.phase === 'finished' ? 'done' : room.started ? 'playing' : 'ready');

// 뒤에서부터 한 자리씩, 아직 안 정해진 것 중 하나를 골라 넣는다. 모든 순서가 나올 가능성이 같다.
function shuffle(list, random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const k = Math.min(i, Math.floor(random() * (i + 1)));
    [out[i], out[k]] = [out[k], out[i]];
  }
  return out;
}

export const goalIndex = (room) => room.board.length - 1;
export const playerById = (room, id) => room.players.find((p) => p.id === id) ?? null;
export const currentPlayer = (room) => playerById(room, room.order[room.turnIndex]);

// 주사위 숫자 하나 (1~6). random은 0 이상 1 미만을 돌려주는 함수.
export function rollDie(random = Math.random) {
  const n = Math.floor(random() * DICE_SIDES) + 1;
  return Math.min(DICE_SIDES, Math.max(1, n));
}

// 지금 차례인 사람이 주사위를 굴린다.
// 돌려주는 것: 주사위 숫자, 지나간 칸 목록(도착 칸 포함), 이동한 방.
// 골은 숫자가 남아도 골에서 멈춘다 (넘어도 도착).
export function rollDice(room, random = Math.random) {
  if (room.phase !== 'waiting') throw new Error('지금은 주사위를 굴릴 수 없어요 (' + room.phase + ')');
  const me = currentPlayer(room);
  const value = rollDie(random);
  const goal = goalIndex(room);
  const path = [];
  for (let k = 1; k <= value && me.position + k <= goal; k++) path.push(me.position + k);
  const to = path.length ? path[path.length - 1] : me.position;
  const finished = to === goal;
  return {
    value,
    path,
    room: {
      ...room,
      players: room.players.map((p) => (p.id === me.id ? { ...p, position: to } : p)),
      lastRoll: { playerId: me.id, value, from: me.position, to },
      phase: finished ? 'finished' : 'moving',
      winnerId: finished ? me.id : null,
    },
  };
}

export const cardById = (room, id) => room.missionCards.find((c) => c.id === id) ?? null;

// 도착한 칸의 효과. 미션칸이면 카드 뽑기를 기다리고, 앞으로·뒤로칸이면 그만큼 옮기고, 쉬기칸이면 쉬는 턴을 적는다.
// 더 할 일이 없으면(빈칸, 출발, 이미 여러 번 옮긴 뒤의 앞으로·뒤로칸) 받은 방을 그대로 돌려준다 (바로 다음 사람).
// 주사위로 도착했을 때도, 앞으로·뒤로칸 때문에 옮겨 갔을 때도 부른다 (말이 선 칸의 일은 늘 한다).
export function applyCell(room) {
  const moved = room.phase === 'effect' && !!room.effect.path;
  if (room.phase !== 'moving' && !moved) throw new Error('지금은 칸 효과를 쓸 수 없어요 (' + room.phase + ')');
  const me = currentPlayer(room);
  const cell = room.board[me.position];
  if (cell.type === 'mission') return { ...room, ...noCard, phase: 'cardReady' };
  if (cell.type === 'forward' || cell.type === 'back') {
    const moves = moved ? (room.effect.moves ?? 1) : 0; // 2026-12-20 이전에 저장한 방에는 moves가 없다
    if (moves >= MAX_CELL_MOVES) return room;
    return moveBy(room, me.id, cell.type === 'back' ? -cell.value : cell.value, cell.type, moves + 1);
  }
  if (cell.type === 'rest') {
    return {
      ...room,
      phase: 'effect',
      players: room.players.map((p) => (p.id === me.id ? { ...p, skipTurns: p.skipTurns + cell.value } : p)),
      effect: { kind: 'rest', playerId: me.id, value: cell.value },
    };
  }
  return room;
}

// 효과로 옮기기: 출발보다 뒤로, 골보다 앞으로는 가지 않는다. 앞으로 가다 골에 닿으면 바로 끝난다.
function moveBy(room, id, steps, kind, moves) {
  const from = playerById(room, id).position;
  const goal = goalIndex(room);
  const to = Math.min(goal, Math.max(0, from + steps));
  const dir = Math.sign(to - from);
  const path = Array.from({ length: Math.abs(to - from) }, (_, k) => from + dir * (k + 1));
  const finished = to === goal;
  return {
    ...room,
    players: room.players.map((p) => (p.id === id ? { ...p, position: to } : p)),
    phase: finished ? 'finished' : 'effect',
    winnerId: finished ? id : null,
    effect: { kind, playerId: id, value: Math.abs(steps), from, to, path, moves },
  };
}

// 남은 카드 중 3장을 펼친다. 남은 카드가 3장보다 적으면 쓴 카드까지 다시 섞는다.
export function dealCards(room, random = Math.random) {
  if (room.phase !== 'cardReady') throw new Error('지금은 카드를 뽑을 수 없어요 (' + room.phase + ')');
  const all = room.missionCards.map((c) => c.id);
  if (all.length < CARD_CHOICES) throw new Error('카드가 ' + CARD_CHOICES + '장보다 적어요');
  let used = room.used;
  let pool = all.filter((id) => !used.includes(id));
  if (pool.length < CARD_CHOICES) {
    used = [];
    pool = all;
  }
  pool = [...pool];
  const cardChoices = [];
  while (cardChoices.length < CARD_CHOICES) {
    const k = Math.min(pool.length - 1, Math.floor(random() * pool.length));
    cardChoices.push(pool.splice(k, 1)[0]);
  }
  return { ...room, phase: 'cardPicking', cardChoices, used };
}

// 펼친 3장 중 index번째(0~2)를 고른다. 지명 카드면 지명된 번호의 참가자가, 아니면 뽑은 사람이 한다.
// 시간을 넣은 카드면 startMission을 부를 때부터 센다.
export function pickCard(room, index) {
  if (room.phase !== 'cardPicking') throw new Error('지금은 카드를 고를 수 없어요 (' + room.phase + ')');
  const card = cardById(room, room.cardChoices[index]);
  if (!card) throw new Error('없는 카드예요');
  const doer = room.players.find((p) => p.num === card.target) ?? currentPlayer(room);
  return {
    ...room,
    phase: 'mission',
    used: [...room.used, card.id],
    drawnCard: card,
    doerId: doer.id,
    missionEndsAt: null,
    missionPausedMs: null,
  };
}

const inMission = (room) => room.phase === 'mission';
// 시간을 멈춰 둔 상태인지. (이 기능이 생기기 전에 저장한 방에는 missionPausedMs가 아예 없다)
export const missionPaused = (room) => inMission(room) && (room.missionPausedMs ?? null) !== null;
export const missionReady = (room) => inMission(room) && room.missionEndsAt === null && !missionPaused(room); // 시간을 재기 전 (시간이 없는 카드는 늘 이 상태다)
const needsStart = (room) => missionReady(room) && !!room.drawnCard.seconds;

// "미션 시작": now부터 카드에 넣은 시간만큼 뒤를 끝나는 시각으로 적는다
export function startMission(room, now = Date.now()) {
  if (!needsStart(room)) throw new Error('지금은 시간을 잴 수 없어요 (' + room.phase + ')');
  return { ...room, missionEndsAt: now + room.drawnCard.seconds * 1000 };
}

// "다시 뽑기": 시간을 재기 전에만 할 수 있다 (시간이 없는 카드는 언제든). 새로 3장을 펼친다.
// 안 하기로 한 카드도 뽑은 카드로 쳐서 이번 판에는 다시 나오지 않는다. 몇 번이든 다시 뽑을 수 있다.
export function redrawCard(room, random = Math.random) {
  if (!missionReady(room)) throw new Error('지금은 다시 뽑을 수 없어요 (' + room.phase + ')');
  return dealCards({ ...room, ...noCard, phase: 'cardReady' }, random);
}

// 멈춤: 남은 시간을 적어 둔다. 누르는 사이에 시간이 다 됐으면 멈출 것이 없으니 그대로 돌려준다.
export function pauseMission(room, now = Date.now()) {
  if (!inMission(room) || room.missionEndsAt === null) throw new Error('시간을 세는 중이 아니에요 (' + room.phase + ')');
  if (now >= room.missionEndsAt) return room;
  return { ...room, missionEndsAt: null, missionPausedMs: room.missionEndsAt - now };
}

// 다시: 멈춘 때 남아 있던 시간부터 이어서 센다
export function resumeMission(room, now = Date.now()) {
  if (!missionPaused(room)) throw new Error('멈춰 둔 미션이 아니에요 (' + room.phase + ')');
  return { ...room, missionEndsAt: now + room.missionPausedMs, missionPausedMs: null };
}

// 초기화: 처음 시간으로 되돌려 멈춰 둔다. 세는 중, 멈춘 때, 시간이 다 된 뒤 모두 할 수 있다.
// 이미 시작한 미션이라서 "다시 뽑기"는 할 수 없다.
export function resetMission(room) {
  if (!inMission(room) || missionReady(room)) throw new Error('미션을 아직 시작하지 않았어요');
  return { ...room, missionEndsAt: null, missionPausedMs: room.drawnCard.seconds * 1000 };
}

// 미션이 몇 초 남았는지 (0이면 끝). 시작하기 전이면 처음 시간 그대로이고, 시간이 없는 카드면 null이다.
export function missionLeft(room, now = Date.now()) {
  if (missionReady(room)) return room.drawnCard.seconds || null;
  return Math.max(0, Math.ceil((room.missionPausedMs ?? room.missionEndsAt - now) / 1000));
}

// 다음 사람 차례로 넘긴다. 쉬는 사람(skipTurns > 0)은 1턴 줄이고 건너뛰고, 누구를 건너뛰었는지 skipped에 적는다.
// 카드를 아직 안 뽑았거나, 시간을 넣은 카드인데 시작하지 않았으면 넘길 수 없다. 미션은 다 했으면 시간이 남아 있어도 넘길 수 있다.
export function nextTurn(room) {
  if (room.phase === 'finished') return room;
  if (room.phase === 'waiting') throw new Error('아직 주사위를 굴리지 않았어요');
  if (room.phase === 'cardReady' || room.phase === 'cardPicking') throw new Error('카드를 먼저 뽑아야 해요');
  if (needsStart(room)) throw new Error('미션을 아직 시작하지 않았어요');
  const n = room.order.length;
  const players = room.players.map((p) => ({ ...p }));
  const byId = (id) => players.find((p) => p.id === id);
  const skipped = [];
  let idx = room.turnIndex;
  // 모두 쉬는 중이어도 1턴씩 줄어들기 때문에 반드시 끝난다
  for (;;) {
    idx = (idx + 1) % n;
    const p = byId(room.order[idx]);
    if (p.skipTurns > 0) {
      p.skipTurns -= 1;
      skipped.push({ playerId: p.id, left: p.skipTurns });
      continue;
    }
    break;
  }
  return { ...room, ...noCard, players, turnIndex: idx, phase: 'waiting', skipped };
}

// 순위: 골까지 남은 칸(left)이 적을수록 앞이다. 골인한 사람은 0칸 남아서 1등이 된다.
// 남은 칸이 같으면 같은 등수이고, 다음 사람은 그 수만큼 건너뛴다 (1, 2, 2, 4).
// 말 위치만 보면 되므로 순위를 방에 따로 저장하지 않는다.
export function rankPlayers(room) {
  const goal = goalIndex(room);
  const left = (p) => goal - p.position;
  return room.players
    .map((p) => ({
      playerId: p.id,
      position: p.position,
      left: left(p),
      rank: 1 + room.players.filter((q) => left(q) < left(p)).length,
    }))
    .sort((a, b) => a.rank - b.rank);
}
