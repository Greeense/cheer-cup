// 게임 화면. 대기실에서 순서를 섞은 방(start)을 받아 한 판을 진행하고, 골인하면 끝난 방을 onFinish로 돌려준다.
// 방이 바뀔 때마다 곧바로 onSave로 저장한다 (움직임을 보여 주기 전에). 그래서 언제 껐다 켜도 그 자리에서 이어진다(resume).
// 왼쪽 등수 목록, 가운데 3D 보드판, 그 위에 겹친 버튼과 팝업.
// 규칙은 game.js가 정하고, 3D 장면(BoardScene)과 주사위(DiceView)는 그 결과를 보여 주기만 한다.
import { html, useState, useRef, useEffect, wait } from '../lib.js';
import {
  rollDice, applyCell, dealCards, pickCard, startMission, pauseMission, resumeMission, resetMission, redrawCard, nextTurn,
  currentPlayer, playerById, goalIndex, rankPlayers, cardById,
} from '../game/game.js';
import { BoardView } from '../components/BoardView.js';
import { Brand, DiceIcon } from '../components/Brand.js';
import { TurnList } from '../components/TurnList.js';
import { DicePopup } from '../components/DicePopup.js';
import { CardDrawPopup } from '../components/CardDrawPopup.js';
import { CardPicker, SHUFFLE_MS, FLIP_MS } from '../components/CardPicker.js';
import { MissionPopup } from '../components/MissionPopup.js';
import { EffectPopup, effectNotice, restingNotice } from '../components/EffectPopup.js';
import { NextTurnPopup } from '../components/NextTurnPopup.js';
import { GoalPopup } from '../components/GoalPopup.js';
import { AskPopup } from '../components/AskPopup.js';
import { SettingsPopup } from '../components/SettingsPopup.js';
import { SoundButton } from '../components/SoundButton.js';
import { HomeIcon } from '../components/icons.js';
import { t, who } from '../lang/lang.js';
import { hushMusic, musicNow, play, played, playMusic } from '../sound/sound.js';

const INTRO_MS = 2000; // 시작할 때 맵 전체를 보여 주는 시간
const RESULT_MS = 1300; // 나온 숫자 면을 정면으로 돌린 뒤 보여 주는 시간
const ARRIVE_MS = 600; // 도착한 칸을 보여 주고 다음 일로 넘어가기 전
const NEXT_MS = 1800; // "다음 차례는 ○○님!" 창을 보여 주는 시간 (누르면 바로 닫힌다)
const EFFECT_MS = 2000; // 효과 팝업(앞으로·뒤로·쉬기)을 보여 주는 시간

const CardIcon = () => html`
  <svg width="56" height="56" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeLinejoin="round">
    <rect x="3.5" y="5" width="10" height="14" rx="2" transform="rotate(-10 8.5 12)"></rect>
    <rect x="10.5" y="5" width="10" height="14" rx="2" fill="#FFFFFF" fillOpacity="0.35" transform="rotate(8 15.5 12)"></rect>
  </svg>
`;

// 저장된 방의 말은 이미 옮겨져 있다. 효과(앞으로·뒤로)를 보여 주던 중이었으면 옮기기 전 칸에 세워 두고 다시 보여 준다.
const heldAt = (room) => (room.phase === 'effect' && room.effect.path ? { [room.effect.playerId]: room.effect.from } : {});

export function Game({ map, start, quality, debug, onSave, onFinish, onExit }) {
  const [room, setRoom] = useState(start);
  const [live, setLive] = useState(() => heldAt(start)); // 말이 움직이는 동안의 칸 번호
  const [dice, setDice] = useState(null); // 주사위 창: null | { phase: 'ready' | 'rolling' | 'result', value }
  // 카드 창: null | { step: 'draw'(뽑기 팝업) | 'later'(X로 닫아 둠) | 'shuffle' | 'pick' | 'flip', picked }
  const [card, setCard] = useState(null);
  const [notice, setNotice] = useState(null); // 효과 팝업에 보여 줄 글 (EffectPopup.js)
  const [restingId, setRestingId] = useState(null); // "쉬는 중"이라고 알려 주는 사람
  const [nextId, setNextId] = useState(null); // "다음 차례는 ○○님!" 창에 보여 줄 사람
  const [overview, setOverview] = useState(true);
  const [intro, setIntro] = useState(true);
  const [busy, setBusy] = useState(true); // 시작 소개나 말 이동 중에는 주사위 버튼을 숨김
  const [goalShown, setGoalShown] = useState(false);
  const [leaving, setLeaving] = useState(false); // "홈으로 나갈까요?" 창
  const [settings, setSettings] = useState(false); // 설정 창 (소리 크기)
  const sceneRef = useRef(null);
  const diceRef = useRef(null);
  const roomRef = useRef(room);
  roomRef.current = room;
  const closeNextRef = useRef(null); // "다음 차례" 창을 바로 닫기
  const forceRef = useRef(null); // 확인용(#debug): 다음 주사위 숫자 정하기
  const forceCardsRef = useRef(null); // 확인용(#debug): 다음에 펼칠 카드 3장 정하기
  const goneRef = useRef(false); // 게임 화면을 나갔는지
  useEffect(() => () => void (goneRef.current = true), []);

  // 기다리는 사이에 화면을 나갔으면 거기서 멈춘다 (뒤에 이어질 일을 하지 않는다)
  const pause = async (ms) => {
    await wait(ms);
    if (goneRef.current) await new Promise(() => {});
  };
  const keep = (next) => {
    if (!goneRef.current) onSave(next);
    return next;
  };

  const people = room.players;
  const me = currentPlayer(room);
  const personOf = (id) => playerById(room, id);
  const positions = Object.fromEntries(room.players.map((p) => [p.id, live[p.id] ?? p.position]));
  // 지금 등수 (화면에 보이는 말 자리로). 같은 칸이면 같은 등수이고, 먼저 굴리는 사람이 위에 온다
  const standing = rankPlayers({ ...room, players: room.order.map((id) => ({ id, position: positions[id] })) });
  const skips = Object.fromEntries(room.players.map((p) => [p.id, p.skipTurns]));
  const finished = room.phase === 'finished';
  const resumed = start.lastRoll !== null; // 새 판이 아니라 하던 판을 이어서 하는 중인지
  const inMission = room.phase === 'mission';
  const popupOpen = !!dice || !!notice || nextId !== null || inMission || (!!card && card.step !== 'later');

  // 미션을 하는 동안에는 말소리가 잘 들리게 배경음악을 줄인다
  useEffect(() => {
    hushMusic(inMission);
    return () => hushMusic(false);
  }, [inMission]);

  // 3D 장면이 준비되면: 맵 전체를 2초쯤 보여 준 뒤 첫 사람 말로 다가간다
  const onReady = (scene) => {
    sceneRef.current = scene;
    scene.sound = play; // 발소리와 깜짝 놀라는 소리
    scene.overview();
    scene.snap();
    if (!resumed) play('cheers');
    pause(INTRO_MS).then(() => {
      const turn = currentPlayer(start).id;
      scene.setTurn(turn);
      scene.follow(turn);
      setOverview(false);
      setIntro(false);
      resume(start);
    });
  };

  // 저장된 때에 하던 일부터 이어서 한다. 새로 시작한 판이면 'waiting'이라 주사위 버튼만 뜬다.
  const resume = (now) => {
    if (now.phase === 'waiting') setBusy(false);
    else if (now.phase === 'moving') arrive(now);
    else if (now.phase === 'cardReady') setCard({ step: 'draw' });
    else if (now.phase === 'cardPicking') setCard({ step: 'pick' });
    else if (now.phase === 'effect') playEffect(now);
    // 'mission'이면 미션 화면이 저절로 뜬다. 세는 중이었으면 남은 시간부터 세고, 멈춰 두었으면 멈춘 그대로다
  };

  // "주사위 굴리기" 버튼: 전체보기 중이었으면 차례로 돌아가고, 주사위 창을 연다
  const openDice = () => {
    if (busy || dice || roomRef.current.phase !== 'waiting') return;
    if (overview) {
      sceneRef.current.follow(currentPlayer(roomRef.current).id);
      setOverview(false);
    }
    setDice({ phase: 'ready', value: null });
  };

  // 주사위를 누르면: 숫자는 game.js가 정하고 → 3D 주사위가 그 숫자로 멈추고
  // → 나온 숫자 면을 화면 정면으로 돌려 보여 준 뒤 → 말이 달려간다
  const roll = async () => {
    if (!dice || dice.phase !== 'ready') return;
    const forced = forceRef.current;
    forceRef.current = null;
    const before = roomRef.current;
    const who = currentPlayer(before);
    const r = rollDice(before, forced ? () => (forced - 1) / 6 + 0.01 : Math.random);
    keep(r.room);
    setDice({ phase: 'rolling', value: r.value });
    await diceRef.current?.roll(r.value);
    setDice({ phase: 'result', value: r.value });
    play('number');
    await diceRef.current?.showFront();
    await pause(RESULT_MS);
    setDice(null);
    setBusy(true);
    await walk(who.id, r.path);
    if (r.room.phase === 'finished') return finish(r.room);
    return arrive(r.room);
  };

  // 도착한 칸의 효과. 주사위로 왔을 때도, 앞으로·뒤로칸 때문에 옮겨 왔을 때도 부른다
  const arrive = async (there) => {
    setRoom(there);
    setLive({});
    await pause(ARRIVE_MS);
    const next = applyCell(there);
    if (next === there) return endTurn(there); // 빈칸처럼 더 할 일이 없는 칸
    keep(next);
    if (next.effect) return playEffect(next);
    play('mission');
    setRoom(next);
    return setCard({ step: 'draw' });
  };

  // 말을 칸 목록대로 움직인다. 화면은 그 말을 따라간다.
  const walk = async (id, path, back = false) => {
    const scene = sceneRef.current;
    let k = 0;
    scene.follow(id);
    setOverview(false);
    await scene.movePawn(id, path, (cell) => {
      play('cell', { k: k++, back });
      setLive((m) => ({ ...m, [id]: cell }));
    });
  };

  // 누가 골인: 맵 전체를 보여 준 뒤 골인 화면
  const finish = async (end) => {
    setRoom(end);
    setLive({});
    const scene = sceneRef.current;
    scene.setTurn(null);
    scene.overview();
    setOverview(true);
    await pause(1200);
    setGoalShown(true);
    playMusic(null); // 나팔 소리가 잘 들리게
    play('goal');
  };

  // 차례 넘기기: 쉬는 사람은 "쉬는 중"을 잠깐 보여 주고 건너뛴 뒤, 다음 사람이 누구인지 알려 준다
  const endTurn = async (done) => {
    const scene = sceneRef.current;
    const next = keep(nextTurn(done));
    setRoom(next);
    setLive({});
    setOverview(false);
    for (const s of next.skipped) {
      scene.setTurn(s.playerId);
      scene.follow(s.playerId);
      setRestingId(s.playerId);
      setNotice(restingNotice(personOf(s.playerId), s.left));
      play('rest');
      await pause(EFFECT_MS);
    }
    setNotice(null);
    setRestingId(null);
    const nid = currentPlayer(next).id;
    scene.setTurn(nid);
    scene.follow(nid);
    setBusy(true); // 창이 떠 있는 동안에는 주사위 버튼을 숨긴다
    setNextId(nid);
    play('turn');
    await Promise.race([pause(NEXT_MS), new Promise((close) => (closeNextRef.current = close))]);
    setNextId(null);
    setBusy(false);
  };

  // 효과 보여 주기: 팝업을 잠깐 보여 준 뒤 → 앞으로·뒤로면 말을 옮기고 선 칸의 일을 이어서 하고, 쉬기면 다음 사람.
  // 누르는 것 없이 저절로 넘어간다.
  const playEffect = async (next) => {
    const e = next.effect;
    // 규칙에서는 이미 옮겼지만, 등수 목록은 말이 움직일 때 바뀌게 지금 자리를 붙잡아 둔다
    if (e.path) setLive({ [e.playerId]: e.from });
    setRoom(next.phase === 'finished' ? { ...next, phase: 'effect' } : next);
    if (e.path) sceneRef.current.follow(e.playerId);
    setOverview(false);
    setNotice(effectNotice(e, personOf(e.playerId), goalIndex(next)));
    play(e.kind);
    await pause(EFFECT_MS);
    setNotice(null);
    if (e.path?.length) {
      await walk(e.playerId, e.path, e.kind === 'back');
      return next.phase === 'finished' ? finish(next) : arrive(next);
    }
    return endTurn(next);
  };

  // 카드 뽑기 팝업을 X로 닫았다가, 보드 아래 버튼으로 다시 열기
  const openDraw = () => {
    if (overview) {
      sceneRef.current.follow(currentPlayer(roomRef.current).id);
      setOverview(false);
    }
    setCard({ step: 'draw' });
  };

  // 뽑기: 펼칠 3장은 game.js가 정하고 → 카드 섞는 모습 → 3장 펼치기
  const spread = async (dealt) => {
    if (forceCardsRef.current) {
      dealt.cardChoices = forceCardsRef.current;
      forceCardsRef.current = null;
    }
    setRoom(keep(dealt));
    setCard({ step: 'shuffle' });
    play('shuffle');
    await pause(SHUFFLE_MS);
    setCard({ step: 'pick' });
    play('spread');
  };

  const draw = () => spread(dealCards(roomRef.current));

  // 미션 화면의 버튼: 시작하기 전에는 다시 뽑을 수 있고, 시작한 뒤에는 "미션 완료"나 "미션 종료"로 닫는다
  // 시간 버튼(시작, 멈춤, 다시, 초기화)은 game.js의 함수 하나씩이다. 바뀐 것이 없으면 저장하지 않는다.
  const timer = (step) => () => {
    const next = step(roomRef.current);
    if (next !== roomRef.current) setRoom(keep(next));
  };
  const redraw = () => spread(redrawCard(roomRef.current));

  // 한 장 고르기: 카드를 뒤집어 보여 준 뒤, 그 카드를 왼쪽에 두는 미션 화면으로 넘어간다
  const pick = async (index) => {
    const next = keep(pickCard(roomRef.current, index));
    setCard({ step: 'flip', picked: index });
    play('flip');
    await pause(FLIP_MS);
    setCard(null);
    setRoom(next);
  };

  // "맵 전체보기" ↔ "차례로 돌아가기"
  const toggleOverview = () => {
    const scene = sceneRef.current;
    if (!scene || popupOpen) return;
    if (overview) scene.follow(currentPlayer(roomRef.current).id);
    else scene.overview();
    setOverview(!overview);
  };

  if (debug) {
    window.boardTalk = {
      room: () => roomRef.current,
      scene: () => sceneRef.current,
      nextDice: (v) => (forceRef.current = v),
      nextCards: (ids) => (forceCardsRef.current = ids),
      state: () => ({ dice, card, notice, restingId, nextId, busy, overview, intro, goalShown }),
      played: () => [...played], // 최근에 낸 소리 이름
      music: musicNow, // 지금 나오는 배경음악
    };
  }

  return html`
    <div className="game">
      <aside className="side">
        <${Brand} sub=${room.title + ' · ' + t('{n}명', { n: people.length })} />
        <${TurnList} people=${standing.map((r) => personOf(r.playerId))} ranks=${Object.fromEntries(standing.map((r) => [r.playerId, r.rank]))} positions=${positions} skips=${skips} currentId=${finished ? null : me.id} restingId=${restingId} goal=${goalIndex(room)} />
      </aside>

      <div className="board-col">
        <div className="game-top">
          <${SoundButton} onClick=${() => setSettings(true)} />
          ${!finished &&
          html`<button type="button" className="btn btn-white top-btn exit-btn" onClick=${() => setLeaving(true)} disabled=${popupOpen}>
            <${HomeIcon} size=${46} />${t('나가기')}
          </button>`}
        </div>
        <main className="board-area" aria-label=${t('보드판')}>
          <${BoardView}
            map=${map}
            cells=${start.board}
            people=${start.players.map((p) => ({ ...p, position: heldAt(start)[p.id] ?? p.position }))}
            quality=${quality}
            onReady=${onReady}
          />
          ${intro && html`<div className="toast">${t(resumed ? '이어서 해요! 지금은 {name}님 차례' : '게임 시작! 첫 차례는 {name}님', { name: who(me) })}</div>`}
          ${!intro &&
          !finished &&
          html`<button type="button" className="btn btn-white map-btn" onClick=${toggleOverview} disabled=${popupOpen}>
            ${overview ? t('차례로 돌아가기') : t('맵 전체보기')}
          </button>`}
          ${!busy &&
          !dice &&
          !finished &&
          html`<button type="button" className="btn btn-red roll-btn" onClick=${openDice}>
            <${DiceIcon} />
            <span className="roll-text"><small>${t('{name}님 차례', { name: who(me) })}</small><b>${t('주사위 굴리기')}</b></span>
          </button>`}
          ${card?.step === 'later' &&
          html`<button type="button" className="btn btn-card roll-btn" onClick=${openDraw}>
            <${CardIcon} />
            <span className="roll-text"><small>${t('{name}님 차례', { name: who(me) })}</small><b>${t('미션카드 뽑기')}</b></span>
          </button>`}
        </main>
      </div>

      ${dice &&
      html`<${DicePopup} person=${personOf(me.id)} phase=${dice.phase} value=${dice.value} onRoll=${roll} viewRef=${diceRef} quality=${quality} />`}
      ${card?.step === 'draw' &&
      html`<${CardDrawPopup} person=${personOf(me.id)} onDraw=${draw} onClose=${() => setCard({ step: 'later' })} />`}
      ${card &&
      ['shuffle', 'pick', 'flip'].includes(card.step) &&
      html`<${CardPicker}
        step=${card.step}
        picked=${card.picked}
        cards=${room.cardChoices.map((id) => cardById(room, id))}
        left=${room.missionCards.length - room.used.length}
        person=${personOf(me.id)}
        people=${people}
        onPick=${pick}
      />`}
      ${inMission &&
      !intro &&
      html`<${MissionPopup}
        room=${room}
        people=${people}
        doer=${personOf(room.doerId)}
        onStart=${() => {
          play('start');
          timer((r) => startMission(r))();
        }}
        onPause=${timer((r) => pauseMission(r))}
        onResume=${timer((r) => resumeMission(r))}
        onReset=${timer((r) => resetMission(r))}
        onRedraw=${redraw}
        onEnd=${() => {
          play('done');
          endTurn(roomRef.current);
        }}
      />`}
      ${notice && html`<${EffectPopup} notice=${notice} />`}
      ${nextId !== null && html`<${NextTurnPopup} person=${personOf(nextId)} onClose=${() => closeNextRef.current?.()} />`}
      ${leaving &&
      html`<${AskPopup}
        title=${t('홈으로 나갈까요?')}
        text=${room.id ? t('여기까지 저장돼 있어요. 홈의 "이어 하기"에서 다시 열 수 있어요.') : t('시험용 게임이라 저장되지 않아요.')}
        yes=${t('나가기')}
        no=${t('계속 하기')}
        onYes=${onExit}
        onClose=${() => setLeaving(false)}
      />`}
      ${settings && html`<${SettingsPopup} onClose=${() => setSettings(false)} />`}
      ${goalShown && html`<${GoalPopup} person=${personOf(room.winnerId)} onNext=${() => onFinish(roomRef.current)} />`}
    </div>
  `;
}
