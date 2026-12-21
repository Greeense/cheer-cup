// 미션 화면: 왼쪽에 뽑은 카드, 오른쪽에 할 일.
// 시간이 없는 카드(보통): "미션 완료"와 "다시 뽑기"
// 시간을 넣은 카드 (방 만들기의 미션카드 설정):
//   시작 전: "미션 시작"과 "다시 뽑기"
//   하는 중: 카운트다운과, 영상 재생기 모양의 초기화 · 멈춤(멈춘 동안에는 다시) 버튼. 일찍 다 했으면 "미션 완료"
//   끝난 뒤: "미션 종료"를 눌러야 닫힌다. 초기화를 누르면 처음부터 다시 셀 수 있다.
// "미션 완료"나 "미션 종료"를 누르면 다음 사람 차례로 넘어간다.
import { html, useState, useEffect, useRef } from '../lib.js';
import { missionLeft, missionPaused, missionReady, timeText } from '../game/game.js';
import { play } from '../sound/sound.js';
import { CardFace } from './CardFace.js';
import { Medal } from './TurnList.js';
import { PauseIcon, PlayIcon, ResetIcon } from './icons.js';

const RING = 2 * Math.PI * 88;
const clock = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); // 150 → "2:30"

export function MissionPopup({ room, people, doer, onStart, onPause, onResume, onReset, onRedraw, onEnd }) {
  const [, redrawScreen] = useState(0);
  const { seconds } = room.drawnCard; // 이 미션을 할 시간(초). 시간이 없는 카드면 비어 있다
  const long = seconds > 60; // 1분이 넘으면 "2:30"처럼, 아니면 초만 크게 보여 준다
  const ready = missionReady(room);
  const paused = missionPaused(room);
  const left = missionLeft(room); // 그릴 때마다 지금 시각으로 다시 센다
  const over = left === 0;
  const running = !ready && !paused && !over;

  useEffect(() => {
    if (!running) return undefined;
    const timer = setInterval(() => redrawScreen((n) => n + 1), 200);
    return () => clearInterval(timer);
  }, [running]);

  // 남은 5초부터 1초마다 똑, 다 되면 땡땡땡. 세는 중에 초가 줄었을 때만 낸다 (화면을 다시 열거나 멈춰 둔 동안에는 조용히)
  const before = useRef({ left, running });
  useEffect(() => {
    const was = before.current;
    before.current = { left, running };
    if (!was.running || left >= was.left) return;
    if (over) play('over');
    else if (running && left <= 5) play('tick', { left });
  }, [left, running]);

  const RoundButton = (label, look, Icon, onClick, disabled = false) => html`
    <button type="button" className=${'btn round-btn ' + look} aria-label=${label} onClick=${onClick} disabled=${disabled}><${Icon} size=${108} /></button>
  `;

  return html`
    <div className="overlay card-stage" role="dialog" aria-label="미션">
      <div className="stage-card"><${CardFace} card=${room.drawnCard} people=${people} /></div>
      <div className="stage-side">
        <span className="stage-who"><${Medal} person=${doer} size=${ready ? 150 : 84} /><b>${doer.name}님</b></span>
        ${ready
          ? html`
              <p className="stage-talk">${seconds ? '준비되면 시작해요. ' + timeText(seconds) + ' 안에 해 주세요.' : '미션을 다 하면 눌러 주세요.'}</p>
              <button type="button" className="btn btn-red stage-btn" onClick=${seconds ? onStart : onEnd}>${seconds ? '미션 시작' : '미션 완료'}</button>
              <button type="button" className="btn btn-white stage-btn" onClick=${onRedraw}>다시 뽑기</button>
            `
          : html`
              <div className=${'mission-timer' + (over ? ' is-over' : paused ? ' is-paused' : '') + (long ? ' is-long' : '')}>
                <svg viewBox="0 0 200 200" aria-hidden="true">
                  <circle cx="100" cy="100" r="88" fill="none" strokeWidth="14"></circle>
                  <circle
                    cx="100" cy="100" r="88" fill="none" strokeWidth="14" strokeLinecap="round"
                    strokeDasharray=${RING} strokeDashoffset=${RING * (1 - left / seconds)} transform="rotate(-90 100 100)"
                  ></circle>
                </svg>
                <span className="mission-left" role="timer">
                  ${over ? html`<b>끝!</b>` : html`<b>${long ? clock(left) : left}</b><small>${paused ? '멈춤' : long ? '남음' : '초 남음'}</small>`}
                </span>
              </div>
              <div className="mission-foot">
                ${RoundButton('처음부터 다시 세기', 'btn-white', ResetIcon, onReset, room.missionPausedMs === seconds * 1000)}
                ${!over && (paused ? RoundButton('이어서 세기', 'btn-red', PlayIcon, onResume) : RoundButton('멈춤', 'btn-red', PauseIcon, onPause))}
                <button type="button" className=${'btn stage-btn ' + (over ? 'btn-red' : 'btn-white')} onClick=${onEnd}>${over ? '미션 종료' : '미션 완료'}</button>
              </div>
            `}
      </div>
    </div>
  `;
}
