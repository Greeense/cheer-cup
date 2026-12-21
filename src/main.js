// 화면 시작점. 보드 칸·맵·카드를 불러오고, 화면을 바꿔 가며 보여 준다.
// 홈 → (새 게임) 방 만들기 → 대기실 → 게임 → 결과 → (한 판 더) 대기실
// 홈 → (이어 하기) 로비 → 방이 멈춘 곳 (대기실 · 게임 · 결과)
// 주소 뒤에 붙일 수 있는 것 (확인용):
//   ?players=2 ~ 8   방을 만들지 않고 시험용 참가자로 바로 시작 (저장하지 않음)
//   ?mission=5       시간을 안 넣은 카드에 모두 이 시간(초)을 넣는다. 타이머를 빨리 시험할 때만 쓴다
//   ?quality=low     느린 기기용 (그림자 끄고 해상도 낮춤)
//   #debug           window.boardTalk 로 상태를 볼 수 있음
import { html, ReactDOM, useEffect, useRef, useState } from './lib.js';
import { mountStage } from './stage.js';
import { startGame, beginGame, roomStatus, upgradeRoom } from './game/game.js';
import { createRoom, loadRooms, saveRoom, deleteRoom, rememberOpen, openRoomId } from './game/storage.js';
import { addLog, clearLog, dropRoomLog, logRoom } from './game/log.js';
import { Home } from './pages/Home.js';
import { Lobby } from './pages/Lobby.js';
import { CreateRoom, newDraft } from './pages/CreateRoom.js';
import { WaitingRoom } from './pages/WaitingRoom.js';
import { Game } from './pages/Game.js';
import { Result } from './pages/Result.js';
import { samplePlayers } from './data/players.js';
import { MAPS } from './data/maps.js';
import { fontReady } from './scene/looks.js';
import { mountSound, musicNow, playMusic, readyMusic } from './sound/sound.js';
import { defaultTitle, lang, learnCards, onLang, t } from './lang/lang.js';

const params = new URLSearchParams(location.search);
const quality = params.get('quality') === 'low' ? 'low' : 'high';
const testSeconds = Math.max(0, Number(params.get('mission')) || 0);
const testTimes = (cards) => (testSeconds ? cards.map((c) => ({ ...c, seconds: c.seconds || testSeconds })) : cards);
const debug = location.hash.includes('debug');

async function loadJSON(path) {
  const res = await fetch(new URL('./data/' + path, import.meta.url));
  if (!res.ok) throw new Error(path + ' (' + res.status + ')');
  return res.json();
}

async function loadData() {
  const [board, missions, ...maps] = await Promise.all(
    ['board.json', 'missions.json', ...MAPS.map((m) => m.file)].map(loadJSON),
  );
  return {
    cells: board.cells,
    missions: missions.cards,
    maps: Object.fromEntries(MAPS.map((m, i) => [m.id, maps[i]])),
  };
}

function hasWebGL() {
  const c = document.createElement('canvas');
  return !!(c.getContext('webgl2') || c.getContext('webgl'));
}

// 방이 멈춘 곳의 화면
const pageOf = (room) => ({ ready: 'waiting', playing: 'game', done: 'result' })[roomStatus(room)];

// 저장된 방 목록. 예전 규칙으로 저장한 방은 지금 규칙에 맞춰서 연다.
const savedRooms = (cells) => loadRooms().map((r) => upgradeRoom(r, cells));

// 처음 보여 줄 화면: 시험용이면 바로 대기실, 새로고침한 것이면 열어 두었던 방, 아니면 홈
function firstView({ cells, missions }) {
  if (params.has('players')) {
    const test = createRoom({ title: t('시험용 게임'), players: samplePlayers(Number(params.get('players'))), board: cells, missions: testTimes(missions) });
    return { page: 'waiting', room: { ...test, id: null } };
  }
  const open = openRoomId();
  const room = open && savedRooms(cells).find((r) => r.id === open);
  return room ? { page: pageOf(room), room } : { page: 'home', room: null };
}

function App({ cells, missions, maps }) {
  // page: 'home' 홈 | 'lobby' 저장된 방 | 'create' 방 만들기 | 'waiting' 대기실 | 'game' 게임 | 'result' 결과
  const [{ page, room }, setView] = useState(() => firstView({ cells, missions }));
  const [draft, setDraft] = useState(() => newDraft(missions)); // 방 만들기에 적던 것
  const [rooms, setRooms] = useState(() => savedRooms(cells));
  const [unsaved, setUnsaved] = useState(false);
  const [, setLang] = useState(lang); // 언어가 바뀌면 모든 화면을 다시 그린다
  useEffect(() => onLang(setLang), []);

  const lastRef = useRef(room); // 마지막으로 본 방. 다음에 바뀐 방과 견주어 무슨 일이 있었는지 기록한다

  // 방이 바뀔 때마다 저장하고 기록한다. 시험용 방(id 없음)은 저장도 기록도 하지 않는다.
  // 저장할 자리가 꽉 찼으면 방이 먼저다: 게임 기록을 지우고 다시 저장해 본다.
  const keep = (next) => {
    if (!next.id) return next;
    let saved = saveRoom(next);
    if (!saved) {
      clearLog();
      saved = saveRoom(next);
    }
    setUnsaved(!saved);
    if (saved) logRoom(lastRef.current, next);
    lastRef.current = next;
    return next;
  };
  const open = (next) => {
    rememberOpen(next.id);
    lastRef.current = next;
    setView({ page: pageOf(next), room: next });
  };
  const leave = (to) => {
    rememberOpen(null);
    setUnsaved(false);
    setRooms(savedRooms(cells));
    setView({ page: to, room: null });
  };
  const goHome = () => leave('home');

  const create = () => {
    const { title, password, mapId, count, people } = draft;
    open(keep(createRoom({ title: title.trim() || defaultTitle(), password, mapId, players: people.slice(0, count), missions: testTimes(draft.missions), board: cells })));
    setDraft(newDraft(missions));
  };
  const shuffle = () => open(keep(startGame(room)));

  // 배경음악
  useEffect(() => {
    playMusic(page === 'game' ? 'game' : 'home');
    if (page === 'waiting') readyMusic('game');
  }, [page]);

  if (debug && page !== 'game') window.boardTalk = { page, room: () => room, music: musicNow };

  const pages = {
    home: () => html`<${Home} map=${maps.field} cells=${cells} savedCount=${rooms.length} quality=${quality} onNew=${() => leave('create')} onContinue=${() => leave('lobby')} />`,
    lobby: () => html`<${Lobby}
      rooms=${rooms}
      onOpen=${(r) => {
        addLog(r.id, [['방', '"' + r.title + '" 이어서 열기']]);
        open(r);
      }}
      onDelete=${(r) => {
        deleteRoom(r.id);
        dropRoomLog(r.id);
        setRooms(savedRooms(cells));
      }}
      onNew=${() => leave('create')}
      onBack=${goHome}
    />`,
    create: () => html`<${CreateRoom} draft=${draft} setDraft=${setDraft} quality=${quality} onCreate=${create} onBack=${goHome} />`,
    waiting: () => html`<${WaitingRoom} key=${room.id} room=${room} onShuffle=${shuffle} onStart=${() => open(keep(beginGame(room)))} onExit=${goHome} />`,
    game: () => html`<${Game}
      key=${room.id}
      map=${maps[room.mapId] ?? maps.field}
      start=${room}
      quality=${quality}
      debug=${debug}
      onSave=${keep}
      onFinish=${open}
      onExit=${() => {
        if (room.id) addLog(room.id, [['방', '홈으로 나감']]);
        goHome();
      }}
    />`,
    result: () => html`<${Result} room=${room} onAgain=${shuffle} onExit=${goHome} />`,
  };

  return html`
    ${pages[page]()}
    ${unsaved && html`<p className="unsaved" role="alert">${t('이 기기에 저장하지 못했어요. 게임은 할 수 있지만, 창을 닫으면 사라져요.')}</p>`}
  `;
}

// 오류도 기록한다. 화면을 그릴 때마다 같은 오류가 나면 기록이 넘치므로, 같은 오류는 한 번만 적는다.
const seenErrors = new Set();
function logError(text) {
  if (seenErrors.has(text)) return;
  seenErrors.add(text);
  addLog(openRoomId(), [['오류', text]]);
}
window.addEventListener('error', (e) => logError(e.message + ' (' + (e.filename ?? '').split('/').pop() + ':' + e.lineno + ')'));
window.addEventListener('unhandledrejection', (e) => logError(String(e.reason?.stack ?? e.reason).split('\n').slice(0, 2).join(' ')));

function showError(stage, text) {
  logError(text);
  stage.innerHTML = '';
  const p = document.createElement('p');
  p.className = 'load-error';
  p.textContent = text;
  stage.appendChild(p);
}

addLog(openRoomId(), [['켬', '화면 ' + innerWidth + '×' + innerHeight + (openRoomId() ? ', 하던 방으로 돌아옴' : '') + ', ' + navigator.userAgent]]);
const stage = document.getElementById('stage');
mountStage(stage);
mountSound();
if (!hasWebGL()) {
  showError(stage, t('이 브라우저는 3D 그림(WebGL)을 그릴 수 없어요. 최신 크롬·엣지·사파리로 열어 주세요.'));
} else {
  Promise.all([loadData(), fontReady()])
    .then(([data]) => {
      learnCards(data.missions); // 미션카드의 영어 글
      ReactDOM.createRoot(stage).render(html`<${App} ...${data} />`);
    })
    .catch((e) => showError(stage, t('게임 파일을 불러오지 못했어요: ') + e.message));
}
