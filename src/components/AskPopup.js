// 묻는 창: 방 열기(비밀번호), 방 지우기, 게임에서 나가기.
// check를 주면 비밀번호 칸이 생기고, 비밀번호가 맞을 때만 onYes를 부른다.
import { html, useState } from '../lib.js';
import { t } from '../lang/lang.js';

export function AskPopup({ title, text, check, yes, no = t('취소'), onYes, onClose }) {
  const [password, setPassword] = useState('');
  const [wrong, setWrong] = useState(false);

  const submit = (e) => {
    e.preventDefault();
    if (check && !check(password)) {
      setWrong(true);
      setPassword('');
      return;
    }
    onYes();
  };

  return html`
    <div className="overlay">
      <form className="dialog ask-dialog" role="dialog" aria-label=${title} onSubmit=${submit}>
        <h2>${title}</h2>
        ${text && html`<p>${text}</p>`}
        ${check &&
        html`
          <input
            className="field"
            type="password"
            autoComplete="off"
            autoFocus
            aria-label=${t('비밀번호')}
            placeholder=${t('비밀번호')}
            value=${password}
            onChange=${(e) => {
              setPassword(e.target.value);
              setWrong(false);
            }}
          />
          <p className="ask-wrong" role="alert">${wrong ? t('비밀번호가 달라요. 다시 적어 주세요.') : ''}</p>
        `}
        <div className="ask-buttons">
          <button type="button" className="btn btn-white" onClick=${onClose}>${no}</button>
          <button type="submit" className="btn btn-red" disabled=${!!check && !password}>${yes}</button>
        </div>
      </form>
    </div>
  `;
}
