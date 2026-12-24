// 방 만들기: 제목, 비밀번호, 맵, 참가자(2~8명의 이름·사진·컵), 미션카드 설정(글, 지명, 시간). 시안은 design/CreateRoom.dc.html.
// 적던 것(draft)은 App이 들고 있어서, 홈에 갔다 와도 그대로 있다.
import { html, useEffect, useState } from '../lib.js';
import { drawTargets, refitTargets, MIN_PLAYERS, MAX_PLAYERS } from '../game/game.js';
import { applyDeck, deleteDeck, loadDecks, renameDeck, saveDeck } from '../game/decks.js';
import { defaultTitle, lang, t } from '../lang/lang.js';
import { closePictures } from '../scene/cupView.js';
import { MAPS } from '../data/maps.js';
import { inkOn, startCup } from '../data/players.js';
import { PhotoPicker } from '../components/PhotoPicker.js';
import { CupPicker, CupPicture } from '../components/CupPicker.js';
import { CardDecks } from '../components/CardDecks.js';
import { CardSettings } from '../components/CardSettings.js';
import { BackButton, CameraIcon, PlusIcon } from '../components/icons.js';

const START_COUNT = 4;
// 멀리서도 읽히게 짧게. 영어 글자는 한글보다 좁아서 조금 더 쓸 수 있다
const nameMax = () => (lang() === 'en' ? 9 : 6);
const titleMax = () => (lang() === 'en' ? 22 : 14);

// 빈 방 만들기 종이. 참가자 칸은 늘 8개를 두고 앞에서부터 count개만 쓴다 (인원을 줄였다 늘려도 적은 이름이 남아 있게).
export const newDraft = (missions) => ({
  title: '',
  password: '',
  mapId: MAPS[0].id,
  count: START_COUNT,
  people: Array.from({ length: MAX_PLAYERS }, (_, i) => ({ name: '', photo: null, ...startCup(i) })),
  missions: drawTargets(missions, START_COUNT),
  deckId: null, // 고른 카드 묶음 (null이면 기본 카드)
  deckDirty: false, // 묶음에 저장하지 않은 고친 카드가 있나
});

const mapPicture = (m) => new URL('../images/' + m.picture, import.meta.url).href;

export function CreateRoom({ draft, setDraft, quality, onCreate, onBack }) {
  const [cupOf, setCupOf] = useState(null); // 컵을 고르는 중인 참가자 자리 (0~7)
  const [cardsOpen, setCardsOpen] = useState(null); // 미션카드 설정: null 닫힘 | 'decks' 묶음 고르기 | 'cards' 카드 보고 고치기
  const [decks, setDecks] = useState(() => loadDecks()); // 저장된 카드 묶음
  const [problem, setProblem] = useState('');
  useEffect(() => closePictures, []);

  const { count, people } = draft;
  const change = (part) => setDraft((d) => ({ ...d, ...part }));
  const changePerson = (i, part) => {
    setProblem('');
    setDraft((d) => ({ ...d, people: d.people.map((p, k) => (k === i ? { ...p, ...part } : p)) }));
  };
  const setCount = (n) =>
    setDraft((d) => ({ ...d, count: n, missions: refitTargets(d.missions, d.count, n) }));
  const editCard = (id, part) => setDraft((d) => ({ ...d, deckDirty: true, missions: d.missions.map((c) => (c.id === id ? { ...c, ...part } : c)) }));
  // 카드 묶음
  const deck = decks.find((d) => d.id === draft.deckId) ?? null;
  const chooseDeck = (next) => setDraft((d) => ({ ...d, missions: applyDeck(d.missions, next, d.count), deckId: next?.id ?? null, deckDirty: false }));
  const keepDeck = (id, name) => {
    const saved = saveDeck({ id: id ?? undefined, name, cards: draft.missions });
    if (!saved) return false;
    setDecks(loadDecks());
    change({ deckId: saved.id, deckDirty: false });
    return true;
  };
  const nameDeck = (id, name) => {
    const ok = renameDeck(id, name);
    setDecks(loadDecks());
    return ok;
  };
  // 고른 묶음을 지우면 기본 카드로 돌아간다
  const dropDeck = (id) => {
    if (!deleteDeck(id)) return;
    setDecks(loadDecks());
    if (id === draft.deckId) chooseDeck(null);
  };
  // 색은 서로 겹치지 않게: 다른 자리가 쓰던 색을 고르면 둘이 바꾼다
  const setColor = (i, { color, base }) =>
    setDraft((d) => {
      const mine = { color: d.people[i].color, base: d.people[i].base };
      return { ...d, people: d.people.map((p, k) => (k === i ? { ...p, color, base } : p.color === color ? { ...p, ...mine } : p)) };
    });
  const owners = Object.fromEntries(people.slice(0, count).map((p, i) => [p.color, i + 1]));

  return html`
    <div className="create">
      <section className="create-side">
        <header className="page-head">
          <${BackButton} onClick=${onBack} />
          <h1>${t('방 만들기')}</h1>
        </header>

        <label className="field-box">
          <b>${t('방 제목')}</b>
          <input className="field" type="text" maxLength=${titleMax()} placeholder=${defaultTitle()} value=${draft.title} onChange=${(e) => change({ title: e.target.value })} />
        </label>

        <label className="field-box">
          <b>${t('비밀번호')} <small>${t('이 방을 다시 열 때 필요해요')}</small></b>
          <input className="field" type="password" autoComplete="off" placeholder=${t('비우면 잠그지 않아요')} value=${draft.password} onChange=${(e) => change({ password: e.target.value })} />
        </label>

        <div className="field-box" role="group" aria-label=${t('맵')}>
          <b>${t('맵')}</b>
          <div className="map-tiles">
            ${MAPS.map(
              (m) => html`
                <button
                  key=${m.id}
                  type="button"
                  className=${'map-tile' + (m.id === draft.mapId ? ' is-on' : '')}
                  aria-pressed=${m.id === draft.mapId}
                  onClick=${() => change({ mapId: m.id })}
                >
                  <img src=${mapPicture(m)} alt="" width="480" height="240" draggable="false" />
                  <span>${t(m.name)}</span>
                </button>
              `,
            )}
          </div>
        </div>

        <button type="button" className="btn btn-white cards-btn" onClick=${() => setCardsOpen('decks')}>
          <i className="card-mark" aria-hidden="true"></i>
          <span><b>${t('미션카드 설정')}</b><small>${deck ? deck.name : t('기본 카드')}${draft.deckDirty && ' · ' + t('고침')}</small></span>
        </button>
      </section>

      <section className="create-main">
        <header className="people-head">
          <h2>${t('참가자')}</h2>
          <p className=${problem ? 'is-problem' : ''} role=${problem ? 'alert' : undefined}>
            ${problem || t('동그라미는 사진, 컵은 말 고르기예요. 이름을 비우면 번호로 불러요.')}
          </p>
          <div className="stepper" role="group" aria-label=${t('참가 인원')}>
            <button type="button" aria-label=${t('인원 줄이기')} disabled=${count <= MIN_PLAYERS} onClick=${() => setCount(count - 1)}>−</button>
            <b aria-live="polite">${t('{n}명', { n: count })}</b>
            <button type="button" aria-label=${t('인원 늘리기')} disabled=${count >= MAX_PLAYERS} onClick=${() => setCount(count + 1)}>+</button>
          </div>
        </header>

        <ol className="people">
          ${people.map((p, i) => {
            const num = i + 1;
            if (num > count) {
              return html`
                <li key=${num}>
                  <button type="button" className="person-add" onClick=${() => setCount(num)}><${PlusIcon} size=${44} />${t('{n}번', { n: num })}</button>
                </li>
              `;
            }
            const ring = { borderColor: p.photo ? p.color : undefined, backgroundImage: p.photo ? 'url(' + p.photo + ')' : undefined };
            return html`
              <li key=${num} className="person">
                <span className="person-num" style=${{ background: p.color, color: inkOn(p.color) }}>${num}</span>
                <${PhotoPicker}
                  className=${'person-photo' + (p.photo ? ' has-photo' : '')}
                  label=${t(p.photo ? '{n}번 사진 바꾸기' : '{n}번 사진 넣기', { n: num })}
                  style=${ring}
                  onPhoto=${(photo) => changePerson(i, { photo })}
                  onError=${setProblem}
                >
                  ${!p.photo && html`<${CameraIcon} size=${46} />`}
                <//>
                <input
                  className="field person-name"
                  type="text"
                  maxLength=${nameMax()}
                  aria-label=${t('{n}번 이름', { n: num })}
                  placeholder=${t('{n}번 이름', { n: num })}
                  value=${p.name}
                  onChange=${(e) => changePerson(i, { name: e.target.value })}
                />
                <button type="button" className="person-cup" aria-label=${t('{n}번 컵 고르기', { n: num })} onClick=${() => setCupOf(i)}>
                  <${CupPicture} color=${p.color} base=${p.base} drink=${p.drink} face=${p.face} />
                </button>
              </li>
            `;
          })}
        </ol>

        <button type="button" className="btn btn-red create-btn" onClick=${onCreate}>${t('방 만들기')}</button>
      </section>

      ${cupOf !== null &&
      html`<${CupPicker}
        person=${{ ...people[cupOf], num: cupOf + 1 }}
        owners=${owners}
        quality=${quality}
        onChange=${(part) => changePerson(cupOf, part)}
        onColor=${(c) => setColor(cupOf, c)}
        onError=${(text) => {
          setCupOf(null);
          setProblem(text);
        }}
        onClose=${() => setCupOf(null)}
      />`}
      ${cardsOpen === 'decks' &&
      html`<${CardDecks}
        decks=${decks}
        deckId=${deck?.id ?? null}
        dirty=${draft.deckDirty}
        onChoose=${chooseDeck}
        onRename=${nameDeck}
        onDelete=${dropDeck}
        onOpen=${() => setCardsOpen('cards')}
        onClose=${() => setCardsOpen(null)}
      />`}
      ${cardsOpen === 'cards' &&
      html`<${CardSettings}
        cards=${draft.missions}
        people=${people.slice(0, count).map((p, i) => ({ ...p, num: i + 1, name: p.name.trim() || i + 1 + '번' }))}
        decks=${decks}
        deck=${deck}
        dirty=${draft.deckDirty}
        onEdit=${editCard}
        onSave=${keepDeck}
        onBack=${() => setCardsOpen('decks')}
        onClose=${() => setCardsOpen(null)}
      />`}
    </div>
  `;
}
