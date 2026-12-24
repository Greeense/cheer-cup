// 카드 묶음 고르기 (방 만들기의 "미션카드 설정"을 누르면 처음 나오는 화면). 기본 카드와 저장해 둔 묶음을 카드 더미로 보여 준다.
// 더미를 누르면 그 묶음을 고르고, "카드 보고 고치기"로 50장을 펼쳐 본다(CardSettings). 묶음 저장은 src/game/decks.js.
import { html, useState } from '../lib.js';
import { nameTaken } from '../game/decks.js';
import { lang, t } from '../lang/lang.js';
import { AskPopup } from './AskPopup.js';
import { CloseButton, PencilIcon, TrashIcon } from './icons.js';

// 멀리서도 읽히게 짧게. 영어 글자는 한글보다 좁아서 조금 더 쓸 수 있다
const nameMax = () => (lang() === 'en' ? 16 : 10);

// decks: 저장된 묶음, deckId: 고른 묶음 (null이면 기본 카드), dirty: 저장하지 않은 고친 카드가 있나
// onChoose(묶음 또는 null), onRename(id, 이름)과 onDelete(id)는 저장했으면 true
export function CardDecks({ decks, deckId, dirty, onChoose, onRename, onDelete, onOpen, onClose }) {
  const [asking, setAsking] = useState(null); // null | { act: 'choose' | 'rename' | 'delete', deck }
  const done = () => setAsking(null);
  const choose = (deck) => {
    if (dirty) setAsking({ act: 'choose', deck });
    else onChoose(deck);
  };
  const nameOf = (deck) => (deck ? deck.name : t('기본 카드'));

  const pile = (deck) => {
    const id = deck?.id ?? null;
    const on = id === deckId;
    const n = deck ? Object.keys(deck.edits).length : 0;
    return html`
      <li key=${id ?? 'base'} className=${'deck' + (on ? ' is-on' : '')}>
        <button type="button" className="deck-open" aria-pressed=${on} onClick=${() => choose(deck)}>
          <span className="deck-pile" aria-hidden="true"><i className="card-mark"></i><i className="card-mark"></i><i className="card-mark"></i></span>
          <span className="deck-words">
            <b>${nameOf(deck)}</b>
            <small>${on && dirty ? t('저장하지 않은 카드가 있어요') : deck ? t('{n}장을 바꾼 묶음', { n }) : t('처음 그대로 50장')}</small>
          </span>
        </button>
        ${deck &&
        html`
          <span className="deck-tools">
            <button type="button" aria-label=${t('{name} 이름 바꾸기', { name: deck.name })} onClick=${() => setAsking({ act: 'rename', deck })}><${PencilIcon} size=${44} /></button>
            <button type="button" aria-label=${t('{name} 지우기', { name: deck.name })} onClick=${() => setAsking({ act: 'delete', deck })}><${TrashIcon} size=${44} /></button>
          </span>
        `}
      </li>
    `;
  };

  return html`
    <div className="cards-page decks-page" role="dialog" aria-label=${t('미션카드 고르기')}>
      <${CloseButton} onClick=${onClose} />
      <header className="cards-head"><h1>${t('미션카드 고르기')}</h1></header>
      <ul className="deck-list">
        ${pile(null)} ${decks.map(pile)}
        ${!decks.length && html`<li key="hint" className="deck-hint">${t('카드를 고친 뒤 묶음으로 저장하면 여기에 나와요.')}</li>`}
      </ul>
      <footer className="deck-foot">
        <button type="button" className="btn btn-white" onClick=${onOpen}><${PencilIcon} size=${52} />${t('카드 보고 고치기')}</button>
        <button type="button" className="btn btn-red" onClick=${onClose}>${t('이 카드로 할게요')}</button>
      </footer>

      ${asking?.act === 'choose' &&
      html`<${AskPopup}
        title=${t('고친 카드를 버릴까요?')}
        text=${t('저장하지 않은 카드가 있어요. "{name}"(으)로 바꾸면 사라져요.', { name: nameOf(asking.deck) })}
        yes=${t('버리고 바꾸기')}
        onYes=${() => {
          onChoose(asking.deck);
          done();
        }}
        onClose=${done}
      />`}
      ${asking?.act === 'delete' &&
      html`<${AskPopup}
        title=${t('"{name}" 묶음을 지울까요?', { name: asking.deck.name })}
        text=${t('지우면 되돌릴 수 없어요. 이미 만든 방의 카드는 그대로예요.')}
        yes=${t('지우기')}
        onYes=${() => {
          onDelete(asking.deck.id);
          done();
        }}
        onClose=${done}
      />`}
      ${asking?.act === 'rename' &&
      html`<${NamePopup}
        title=${t('묶음 이름 바꾸기')}
        start=${asking.deck.name}
        taken=${(name) => nameTaken(decks, name, asking.deck.id)}
        onSave=${(name) => onRename(asking.deck.id, name)}
        onClose=${done}
      />`}
    </div>
  `;
}

// 고친 카드를 저장하는 창. 저장된 묶음을 고친 것이면 그 묶음에 저장할지 새 묶음으로 저장할지 먼저 묻는다.
export function SaveDeckPopup({ decks, deck, onSave, onClose }) {
  const [fresh, setFresh] = useState(!deck); // 새 묶음으로
  const [failed, setFailed] = useState(false);
  if (fresh) {
    return html`<${NamePopup} title=${t('묶음 이름을 지어 주세요')} start="" taken=${(name) => nameTaken(decks, name)} onSave=${(name) => onSave(null, name)} onClose=${onClose} />`;
  }
  return html`
    <div className="overlay">
      <div className="dialog ask-dialog save-dialog" role="dialog" aria-label=${t('어디에 저장할까요?')}>
        <${CloseButton} onClick=${onClose} />
        <h2>${t('어디에 저장할까요?')}</h2>
        <button type="button" className="btn btn-red" onClick=${() => (onSave(deck.id, deck.name) ? onClose() : setFailed(true))}>${t('"{name}"에 저장', { name: deck.name })}</button>
        <button type="button" className="btn btn-white" onClick=${() => setFresh(true)}>${t('새 묶음으로 저장')}</button>
        ${failed && html`<p className="ask-wrong" role="alert">${t('이 기기에 저장하지 못했어요.')}</p>`}
      </div>
    </div>
  `;
}

// 이름을 적는 창. taken(이름)이 true면 쓸 수 없는 이름이다. onSave(이름)이 false면 저장하지 못한 것이다.
function NamePopup({ title, start, taken, onSave, onClose }) {
  const [name, setName] = useState(start);
  const [wrong, setWrong] = useState('');
  const submit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    if (taken(name)) setWrong(t('같은 이름의 묶음이 있어요. 다른 이름을 적어 주세요.'));
    else if (onSave(name.trim())) onClose();
    else setWrong(t('이 기기에 저장하지 못했어요.'));
  };
  return html`
    <div className="overlay">
      <form className="dialog ask-dialog" role="dialog" aria-label=${title} onSubmit=${submit}>
        <h2>${title}</h2>
        <input
          className="field"
          type="text"
          autoComplete="off"
          autoFocus
          maxLength=${Math.max(nameMax(), start.length)}
          aria-label=${t('묶음 이름')}
          placeholder=${t('예: 연말정산')}
          value=${name}
          onChange=${(e) => {
            setName(e.target.value);
            setWrong('');
          }}
        />
        <p className="ask-wrong" role="alert">${wrong}</p>
        <div className="ask-buttons">
          <button type="button" className="btn btn-white" onClick=${onClose}>${t('취소')}</button>
          <button type="submit" className="btn btn-red" disabled=${!name.trim()}>${t('저장')}</button>
        </div>
      </form>
    </div>
  `;
}
