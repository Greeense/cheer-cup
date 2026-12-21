// 로비: 이 기기에 저장된 방 목록 (홈의 "이어 하기"로 들어온다). 시안은 design/Lobby.dc.html.
// 방을 누르면 비밀번호를 물어보고 이어서 하고, 휴지통을 누르면 한 번 더 물어보고 지운다.
// 맨 아래 "게임 기록 받기"는 이 기기에 쌓인 기록(log.js)을 글 파일로 받는다.
import { html, useState } from '../lib.js';
import { currentPlayer, playerById, roomStatus } from '../game/game.js';
import { checkPassword } from '../game/password.js';
import { loadLog, logFileName, logText } from '../game/log.js';
import { saveFile } from '../saveFile.js';
import { Medal } from '../components/TurnList.js';
import { AskPopup } from '../components/AskPopup.js';
import { BackButton, DownloadIcon, LockIcon, PlusIcon, TrashIcon } from '../components/icons.js';
import { t, who } from '../lang/lang.js';

const STATUS = { ready: '대기 중', playing: '진행 중', done: '끝남' };

function progress(room) {
  const status = roomStatus(room);
  if (status === 'ready') return t('아직 시작 전');
  if (status === 'done') return t('1등 {name}', { name: who(playerById(room, room.winnerId)) });
  const far = Math.max(...room.players.map((p) => p.position));
  return t('{name}님 차례', { name: who(currentPlayer(room)) }) + ' · ' + (far === 0 ? t('모두 출발 칸') : t('{n}번 칸까지 진행', { n: far }));
}

export function Lobby({ rooms, onOpen, onDelete, onNew, onBack }) {
  const [asking, setAsking] = useState(null); // null | { room, act: 'open' | 'delete' }
  const [logNote, setLogNote] = useState(''); // 기록 받기를 누른 뒤의 안내
  const saveLog = () => {
    if (!loadLog().length) return setLogNote(t('아직 게임 기록이 없어요.'));
    const name = logFileName();
    saveFile(name, logText());
    return setLogNote(t('다운로드 폴더에 {name} 파일로 받았어요.', { name }));
  };
  const checker = (room) => (room.passwordHash ? (password) => checkPassword(room, password) : null);
  const ask = (room, act) => (act === 'open' && !room.passwordHash ? onOpen(room) : setAsking({ room, act }));

  return html`
    <div className="lobby">
      <header className="page-head">
        <${BackButton} onClick=${onBack} />
        <h1>${t('저장된 방')}</h1>
        <button type="button" className="btn btn-red lobby-new" onClick=${onNew}><${PlusIcon} size=${52} />${t('새 게임')}</button>
      </header>

      ${rooms.length === 0
        ? html`<p className="lobby-empty">${t('저장된 방이 없어요')}</p>`
        : html`
            <ul className="lobby-list">
              ${rooms.map(
                (room) => html`
                  <li key=${room.id} className="room">
                    <button type="button" className="room-open" onClick=${() => ask(room, 'open')} aria-label=${t('{title} 열기', { title: room.title })}>
                      <span className="room-title">
                        <b>${room.title}</b>
                        ${room.passwordHash && html`<${LockIcon} size=${40} />`}
                      </span>
                      <span className="room-sub">${t('{n}명', { n: room.players.length })} · ${progress(room)}</span>
                      <span className="room-foot">
                        <span className="room-faces">${room.players.map((p) => html`<${Medal} key=${p.id} person=${p} size=${64} />`)}</span>
                        <span className=${'room-status is-' + roomStatus(room)}>${t(STATUS[roomStatus(room)])}</span>
                      </span>
                    </button>
                    <button type="button" className="room-delete" aria-label=${t('{title} 지우기', { title: room.title })} onClick=${() => ask(room, 'delete')}>
                      <${TrashIcon} size=${48} />
                    </button>
                  </li>
                `,
              )}
            </ul>
          `}
      <footer className="lobby-foot">
        <p className="page-note" role="status">${logNote || t('방과 게임 기록은 이 기기, 이 브라우저에만 저장돼요.')}</p>
        <button type="button" className="btn btn-white lobby-log" onClick=${saveLog}><${DownloadIcon} size=${40} />${t('게임 기록 받기')}</button>
      </footer>

      ${asking?.act === 'open' &&
      html`<${AskPopup}
        title=${asking.room.title}
        text=${t('방을 열려면 비밀번호를 적어 주세요.')}
        check=${checker(asking.room)}
        yes=${t('열기')}
        onYes=${() => onOpen(asking.room)}
        onClose=${() => setAsking(null)}
      />`}
      ${asking?.act === 'delete' &&
      html`<${AskPopup}
        title=${t('이 방을 지울까요?')}
        text=${t('"{title}" 방과 참가자 사진, 게임 기록이 이 기기에서 지워져요. 되돌릴 수 없어요.', { title: asking.room.title })}
        check=${checker(asking.room)}
        yes=${t('지우기')}
        onYes=${() => {
          onDelete(asking.room);
          setAsking(null);
        }}
        onClose=${() => setAsking(null)}
      />`}
    </div>
  `;
}
