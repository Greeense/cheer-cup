// 게임 기록: 주사위, 이동, 카드, 골인, 오류를 시각과 함께 이 기기에 쌓아 둔다 (localStorage의 board-talk:log).
// 서버가 없어서 logs/ 폴더에 바로 쓰지는 못한다. 저장된 방 화면의 "게임 기록 받기"로 글 파일(.txt)을 받아 logs/play/에 넣는다.
// 무슨 일이 있었는지는 방의 앞뒤 상태만 보고 안다(describe). 그래서 game.js와 화면 코드는 기록을 몰라도 된다.
import { currentPlayer, goalIndex, missionLeft, missionPaused, missionReady, playerById, rankPlayers, timeText } from './game.js';
import { MAPS } from '../data/maps.js';

const LOG = 'board-talk:log';
export const MAX_LINES = 2000; // 넘으면 오래된 것부터 버린다 (8명이 한 판 하면 많아야 몇백 줄)

const mapName = (id) => MAPS.find((m) => m.id === id)?.name ?? id;
const cellName = (room, i) => (i === 0 ? '출발' : i === goalIndex(room) ? '골' : i + '번 칸');
// 미션 시간 버튼 가운데 무엇을 눌렀는지. 남은 초는 멈춰 둔 쪽의 방에서 읽는다
function timerStep(before, room) {
  const all = room.drawnCard.seconds;
  if (missionReady(before)) return '시작 (' + timeText(all) + ')';
  if (!missionPaused(room)) return '이어서 (' + timeText(missionLeft(before)) + ' 남음)';
  return room.missionPausedMs === all * 1000 ? '초기화 (' + timeText(all) + ')' : '멈춤 (' + timeText(missionLeft(room)) + ' 남음)';
}
const trip = (room, { from, to }) => cellName(room, from) + ' → ' + cellName(room, to);

// 방이 before에서 room으로 바뀌는 동안 있었던 일: [[종류, 내용], ...]. 새로 만든 방이면 before가 null.
export function describe(before, room) {
  const name = (id) => playerById(room, id).name;
  const me = currentPlayer(room).name;
  const order = room.order.map(name).join(' → ');
  if (!room.started) {
    if (!before) return [['방', '"' + room.title + '" 만듦 (' + room.players.length + '명, 맵 ' + mapName(room.mapId) + ')'], ['순서', order]];
    return [['순서', (before.phase === 'finished' ? '한 판 더. ' : '다시 섞음. ') + order]];
  }
  if (!before?.started) return [['시작', '게임 시작. 첫 차례: ' + me]];

  const { phase, effect, drawnCard: card, lastRoll } = room;
  const out = [];
  if (before.phase === 'mission') {
    if (phase === 'mission') return [['미션', name(room.doerId) + ' ' + timerStep(before, room)]];
    const left = missionLeft(before); // 시간이 없는 카드면 null
    const end = left === null ? ' 완료' : left > 0 ? ' 완료 (' + timeText(left) + ' 남음)' : ' 종료';
    out.push(phase === 'cardPicking' ? ['카드', me + ' 다시 뽑기'] : ['미션', name(before.doerId) + end]);
  }
  if (phase === 'moving' || (phase === 'finished' && !effect)) out.push(['주사위', me + ' ' + lastRoll.value + ' (' + trip(room, lastRoll) + ')']);
  if (phase === 'cardReady') out.push(['칸', me + ' 미션칸 도착']);
  if (phase === 'cardPicking') {
    const left = room.missionCards.length - room.used.length;
    out.push(['카드', '미션카드 3장 펼침 (' + room.cardChoices.map((id) => id + '번').join(', ') + '). 남은 카드 ' + left + '장']);
  }
  if (phase === 'mission') {
    const who = card.target ? ' → ' + card.target + '번 참가자 ' + name(room.doerId) : '';
    out.push(['카드', me + ' 미션카드 ' + card.id + '번 뽑음: ' + card.text + (card.seconds ? ' (' + timeText(card.seconds) + ')' : '') + who]);
  }
  if (effect?.path) out.push(['이동', name(effect.playerId) + ' ' + (effect.kind === 'forward' ? '앞으로 ' : '뒤로 ') + effect.path.length + '칸 (' + trip(room, effect) + ')']);
  if (effect?.kind === 'rest') out.push(['쉬기', name(effect.playerId) + ' ' + effect.value + '턴 쉬기']);
  if (phase === 'waiting') {
    for (const s of room.skipped) out.push(['쉬기', name(s.playerId) + ' 이번 차례 쉼 (' + s.left + '턴 남음)']);
    out.push(['차례', me]);
  }
  if (phase === 'finished') {
    const ranks = rankPlayers(room).map((r) => r.rank + '등 ' + name(r.playerId) + '(' + r.left + '칸 남음)');
    out.push(['골인', name(room.winnerId) + ' 1등. 순위: ' + ranks.join(', ')]);
  }
  return out;
}

// 한 줄 = [시각, 방 id, 종류, 내용]. 방과 상관없는 일(게임 켬, 오류)은 방 id가 null.
// 저장을 막아 둔 브라우저나 깨진 기록이면 빈 목록이다.
export function loadLog(store) {
  try {
    const list = JSON.parse((store ?? localStorage).getItem(LOG) ?? '[]');
    return Array.isArray(list) ? list.filter((l) => Array.isArray(l) && l.length === 4) : [];
  } catch {
    return [];
  }
}

// 기록을 못 남겨도 게임은 그대로 해야 하므로, 실패하면 false만 돌려준다.
function write(lines, store) {
  try {
    (store ?? localStorage).setItem(LOG, JSON.stringify(lines));
    return true;
  } catch {
    return false;
  }
}

// items: [[종류, 내용], ...]
export function addLog(roomId, items, store, now = Date.now()) {
  return write([...loadLog(store), ...items.map(([kind, text]) => [now, roomId, kind, text])].slice(-MAX_LINES), store);
}

// 방이 바뀐 것을 기록한다. 기록하다가 문제가 생겨도 게임은 멈추지 않는다.
export function logRoom(before, room, store) {
  try {
    return addLog(room.id, describe(before?.id === room.id ? before : null, room), store);
  } catch {
    return false;
  }
}

// 방을 지우면 그 방의 기록도 지운다 (참가자 이름이 들어 있다)
export function dropRoomLog(roomId, store) {
  return write(loadLog(store).filter((l) => l[1] !== roomId), store);
}

export function clearLog(store) {
  try {
    (store ?? localStorage).removeItem(LOG);
  } catch {
    // 저장을 막아 둔 브라우저: 지울 것도 없다
  }
}

const two = (n) => String(n).padStart(2, '0');
const day = (d, gap = '-') => [d.getFullYear(), two(d.getMonth() + 1), two(d.getDate())].join(gap);
const clock = (d, gap = ':') => [d.getHours(), d.getMinutes(), d.getSeconds()].map(two).join(gap);

// 파일로 받을 글과 파일 이름
export function logText(store, now = new Date()) {
  const lines = loadLog(store).map(([time, , kind, text]) => {
    const d = new Date(time);
    return day(d) + ' ' + clock(d) + ' [' + kind + '] ' + text;
  });
  return ['Cheer Cup! 게임 기록', '받은 때: ' + day(now) + ' ' + clock(now), '', ...lines, ''].join('\n');
}
export const logFileName = (now = new Date()) => 'play_' + day(now, '') + '_' + clock(now, '') + '.txt';
