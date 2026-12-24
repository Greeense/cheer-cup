// 미션카드 설정 (방 만들기에서 묶음을 고른 다음, CardDecks.js): 카드를 진짜 카드처럼 10장씩 펼쳐 놓고 넘겨 본다. 이야기 카드와 행동 카드는 나눠서 보여 준다.
// 카드를 누르면 그 카드 한 장을 크게 보며 고친다(CardEditor). 글은 카드 위에 바로 쓰고, 지명할 사람과 시간은 옆에서 고른다.
// 고친 글은 카드의 custom, 고른 지명은 pick, 시간(초)은 seconds에 들어가고, 방을 만들 때 그 방의 카드가 된다 (game.js의 cardText, cardTarget).
// 시간을 넣은 카드만 게임에서 타이머가 나온다.
// 여기서 본 지명 번호가 게임에서도 그대로 나온다 (game.js의 drawTargets, refitTargets).
import { html, useEffect, useRef, useState } from '../lib.js';
import { CARD_TEXT_MAX, MISSION_TIMES, cardTarget, cardText } from '../game/game.js';
import { cardWords, lang, t, textSize, timeWords, who } from '../lang/lang.js';
import { SaveDeckPopup } from './CardDecks.js';
import { CardFace } from './CardFace.js';
import { CupPicture } from './CupPicker.js';
import { Medal } from './TurnList.js';
import { CARD_IMAGE } from './kinds.js';
import { BackButton, ClockIcon, CloseButton, NextIcon, PencilIcon, PrevIcon } from './icons.js';

const GROUPS = [['이야기', false], ['행동', true]]; // [이름, 카드의 act]
const PAGE = 10; // 한 번에 펼치는 카드 수
const LONG = 24; // 이보다 긴 글은 작은 카드에서 글씨를 줄인다
const isChanged = (card) => cardText(card) !== card.text || cardTarget(card) !== card.target || !!card.seconds;

// people: 참가자 [{ num, name, color, base, drink, photo }] (지명할 사람). onEdit(id, 바뀐 부분)
// deck: 지금 고치는 묶음 (기본 카드면 null), dirty: 저장하지 않은 고친 카드가 있나, onSave(묶음 id 또는 null, 이름)은 저장했으면 true
export function CardSettings({ cards, people, decks, deck, dirty, onEdit, onSave, onBack, onClose }) {
  const [saving, setSaving] = useState(false); // 묶음으로 저장하는 창
  const [act, setAct] = useState(false); // 보고 있는 묶음: 이야기(false) | 행동(true)
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState(null); // 고치는 중인 카드가 몇 번째인지 (펼쳐 보는 중이면 null)

  const groupOf = (which) => cards.filter((c) => !!c.act === which);
  if (editing !== null) {
    const card = cards[editing];
    const move = (step) => setEditing((editing + step + cards.length) % cards.length);
    return html`<${CardEditor}
      key=${card.id}
      card=${card}
      people=${people}
      onChange=${(part) => onEdit(card.id, part)}
      onPrev=${() => move(-1)}
      onNext=${() => move(1)}
      onClose=${() => {
        // 마지막으로 고친 카드가 보이는 자리로 돌아간다
        setAct(!!card.act);
        setPage(Math.floor(groupOf(!!card.act).indexOf(card) / PAGE));
        setEditing(null);
      }}
    />`;
  }

  const changed = cards.filter(isChanged).length;
  const shown = groupOf(act);
  const pages = Math.ceil(shown.length / PAGE);
  return html`
    <div className="cards-page" role="dialog" aria-label=${t('미션카드 설정')}>
      <${CloseButton} onClick=${onClose} />
      <header className="cards-head">
        <${BackButton} label="묶음 고르기로" onClick=${onBack} />
        <h1>${t('미션카드')}</h1>
        <div className="cards-tabs" role="group" aria-label=${t('카드 묶음')}>
          ${GROUPS.map(
            ([name, which]) => html`
              <button
                key=${name}
                type="button"
                className=${which === act ? 'is-on' : ''}
                aria-pressed=${which === act}
                onClick=${() => {
                  setAct(which);
                  setPage(0);
                }}
              >
                ${t('{name} {n}장', { name: t(name), n: groupOf(which).length })}
              </button>
            `,
          )}
        </div>
        ${dirty
          ? html`<button type="button" className="btn btn-red cards-save" onClick=${() => setSaving(true)}>${t('묶음으로 저장')}</button>`
          : deck && html`<span className="cards-saved">${t('"{name}"에 저장됨', { name: deck.name })}</span>`}
      </header>
      <div className="cards-spread">
        <button type="button" className="btn btn-white cards-arrow" aria-label=${t('앞 카드들')} disabled=${page === 0} onClick=${() => setPage(page - 1)}><${PrevIcon} size=${64} /></button>
        <ul key=${act + '-' + page}>
          ${shown.slice(page * PAGE, (page + 1) * PAGE).map(
            (c, i) => html`<li key=${c.id} style=${{ animationDelay: i * 0.025 + 's' }}><${MiniCard} card=${c} people=${people} onClick=${() => setEditing(cards.indexOf(c))} /></li>`,
          )}
        </ul>
        <button type="button" className="btn btn-white cards-arrow" aria-label=${t('다음 카드들')} disabled=${page === pages - 1} onClick=${() => setPage(page + 1)}><${NextIcon} size=${64} /></button>
      </div>
      <footer className="cards-foot">
        <span className="cards-dots" aria-label=${t('{all}쪽 중 {n}쪽', { all: pages, n: page + 1 })}>
          ${Array.from({ length: pages }, (_, i) => html`<i key=${i} className=${i === page ? 'is-on' : ''}></i>`)}
        </span>
        <p>${changed ? html`<b>${t('{n}장을 바꿨어요.', { n: changed })}</b> ${dirty && t('저장하지 않으면 이 방에서만 나와요.')}` : t('카드를 누르면 내 마음대로 바꿀 수 있어요.')}</p>
      </footer>
      ${saving && html`<${SaveDeckPopup} decks=${decks} deck=${deck} onSave=${onSave} onClose=${() => setSaving(false)} />`}
    </div>
  `;
}

// 펼쳐 놓은 작은 카드 한 장
function MiniCard({ card, people, onClick }) {
  const pal = people.find((p) => p.num === cardTarget(card));
  const text = cardWords(cardText(card));
  return html`
    <button type="button" className=${'mini-card' + (isChanged(card) ? ' is-changed' : '')} aria-label=${t('{n}번 카드 바꾸기: {text}', { n: card.id, text })} onClick=${onClick}>
      <span className="mini-num">${card.id}</span>
      ${isChanged(card) && html`<span className="mini-pen"><${PencilIcon} size=${28} /></span>`}
      <span className=${'mini-text' + (textSize(text) > LONG ? ' is-long' : '')}>${text}</span>
      <img src=${CARD_IMAGE} alt="" draggable=${false} />
      <span className="mini-tags">
        ${pal && html`<span><${Medal} person=${pal} size=${38} /><b>${who(pal)}</b></span>`}
        ${!!card.seconds && html`<span className="is-time"><${ClockIcon} size=${30} />${timeWords(card.seconds)}</span>`}
      </span>
    </button>
  `;
}

// 카드 한 장 고치기: 왼쪽 카드에 글을 바로 쓰고, 오른쪽에서 할 사람과 시간을 고른다. 고치는 대로 바로 바뀐다.
// 엔터를 치면 다음 카드로 넘어가서 여러 장을 이어서 쓸 수 있다.
function CardEditor({ card, people, onChange, onPrev, onNext, onClose }) {
  const target = cardTarget(card);
  const text = card.custom ?? cardWords(card.text);
  const max = lang() === 'en' ? 60 : CARD_TEXT_MAX; // 영어는 글자가 좁아서 더 쓸 수 있다
  const inputRef = useRef(null);

  // 글 칸의 높이를 글에 맞춘다 (카드 가운데에 놓이게)
  useEffect(() => {
    const el = inputRef.current;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }, [text, target]);
  // 마우스를 쓰는 기기에서는 바로 쓸 수 있게. 터치 기기는 글을 누를 때만 (화면 자판이 카드를 가리지 않게)
  useEffect(() => {
    if (!matchMedia('(pointer: fine)').matches) return;
    inputRef.current.focus();
    inputRef.current.setSelectionRange(text.length, text.length);
  }, []);

  const choice = (on, name, onClick, inside) => html`
    <button key=${name} type="button" className=${on ? 'is-on' : ''} aria-pressed=${on} aria-label=${name} onClick=${onClick}>${inside}</button>
  `;
  return html`
    <div className="cards-page card-editor" role="dialog" aria-label=${t('미션카드 {n}번 바꾸기', { n: card.id })}>
      <button type="button" className="btn btn-white cards-arrow" aria-label=${t('이전 카드')} onClick=${onPrev}><${PrevIcon} size=${64} /></button>
      <div className="editor-card">
        <${CardFace} card=${{ ...card, text, target }} people=${people}>
          <textarea
            ref=${inputRef}
            className=${'card-text' + (textSize(text) > 28 ? ' is-long' : '')}
            rows="1"
            maxLength=${max}
            aria-label=${t('카드 내용')}
            placeholder=${cardWords(card.text)}
            value=${text}
            onChange=${(e) => onChange({ custom: e.target.value.replace(/\s*\n\s*/g, ' ') })}
            onKeyDown=${(e) => {
              if (e.key !== 'Enter' || e.nativeEvent.isComposing) return;
              e.preventDefault();
              onNext();
            }}
          ></textarea>
        <//>
        <p><${PencilIcon} size=${34} />${t('글은 카드에 바로 쓰면 돼요')} <b>${[...text].length}/${max}</b></p>
        <div className="editor-tools">
          <button
            type="button"
            className="btn btn-white"
            onClick=${() => {
              onChange({ custom: '' });
              inputRef.current.focus();
            }}
          >
            ${t('새로 쓰기')}
          </button>
          <button type="button" className="btn btn-white" disabled=${!isChanged(card)} onClick=${() => onChange({ custom: undefined, pick: undefined, seconds: undefined })}>${t('원래대로')}</button>
        </div>
      </div>
      <button type="button" className="btn btn-white cards-arrow" aria-label=${t('다음 카드')} onClick=${onNext}><${NextIcon} size=${64} /></button>
      <div className="editor-side">
        <section>
          <h2>${t('누가 할까요?')}</h2>
          <div className="editor-who" role="group" aria-label=${t('지명')}>
            ${choice(!target, t('뽑은 사람'), () => onChange({ pick: 0 }), html`<i className="card-mark" aria-hidden="true"></i><span>${t('뽑은 사람')}</span>`)}
            ${people.map((p) =>
              choice(p.num === target, t('{n}번 {name}', { n: p.num, name: who(p) }), () => onChange({ pick: p.num }), html`<${CupPicture} color=${p.color} base=${p.base} drink=${p.drink} face=${p.face} /><span>${who(p)}</span>`),
            )}
          </div>
        </section>
        <section>
          <h2>${t('시간을 잴까요?')}</h2>
          <div className="editor-time" role="group" aria-label=${t('시간')}>
            ${[0, ...MISSION_TIMES].map((s) => choice(s === (card.seconds || 0), s ? timeWords(s) : t('안 재요'), () => onChange({ seconds: s }), s ? timeWords(s) : t('안 재요')))}
          </div>
        </section>
        <button type="button" className="btn btn-red editor-done" onClick=${onClose}>${t('다 바꿨어요')}</button>
      </div>
    </div>
  `;
}
