// 컵 고르기 창: 참가자 한 명의 컵 색, 표정, 내용물, 사진. 왼쪽에 3D 컵이 바로 바뀌어 보인다.
// 색은 서로 겹치지 않는다. 다른 사람이 쓰는 색을 고르면 두 사람 색을 맞바꾼다 (CreateRoom.js).
import { html, useEffect, useRef, useState } from '../lib.js';
import { CupView, cupPicture } from '../scene/cupView.js';
import { CUP_COLORS, inkOn } from '../data/players.js';
import { DRINKS } from '../data/drinks.js';
import { FACES } from '../data/faces.js';
import { faceIcon } from '../scene/faces.js';
import { SceneCanvas } from './SceneCanvas.js';
import { PhotoPicker } from './PhotoPicker.js';
import { CloseButton } from './icons.js';
import { t } from '../lang/lang.js';

// 참가자 칸에 넣는 작은 컵 그림
export function CupPicture({ color, base, drink, face }) {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    const timer = setTimeout(() => setSrc(cupPicture({ color, base, drink, face }))); // 화면을 먼저 보여 준 뒤에 그린다
    return () => clearTimeout(timer);
  }, [color, drink, face]);
  return html`<span className="cup-picture">${src && html`<img src=${src} alt="" />`}</span>`;
}

// person: { num, name, color, base, drink, face, photo }, owners: 색마다 쓰고 있는 사람 번호
export function CupPicker({ person, owners, quality, onChange, onColor, onError, onClose }) {
  const viewRef = useRef(null);
  const { color, base, drink, photo, num } = person;
  const face = FACES.some((f) => f.id === person.face) ? person.face : 'smile';
  const name = person.name.trim() || num + '번';
  const title = person.name.trim() ? t('{name}님의 컵', { name }) : t('{n}번 참가자의 컵', { n: num });

  useEffect(() => viewRef.current.show({ name, color, base, drink, face, photo }), [color, drink, face, photo]);

  return html`
    <div className="overlay">
      <div className="dialog cup-dialog" role="dialog" aria-label=${t('{title} 고르기', { title })}>
        <${CloseButton} onClick=${onClose} />
        <${SceneCanvas}
          className="cup-view"
          label=${t('고른 컵')}
          quality=${quality}
          make=${(canvas) => (viewRef.current = new CupView(canvas, { quality }))}
        />
        <div className="cup-options">
          <h2>${title}</h2>
          <section>
            <h3>${t('컵 색')} <small>${t('다른 사람 색을 고르면 서로 바꿔요')}</small></h3>
            <div className="cup-colors">
              ${CUP_COLORS.map((c) => {
                const on = c.color === color;
                const owner = owners[c.color];
                return html`
                  <button
                    key=${c.color}
                    type="button"
                    className=${'cup-color' + (on ? ' is-on' : '')}
                    style=${{ background: c.color, color: inkOn(c.color) }}
                    aria-label=${t(c.name) + (owner && !on ? ' ' + t('({n}번이 쓰는 색)', { n: owner }) : '')}
                    aria-pressed=${on}
                    onClick=${() => onColor(c)}
                  >
                    ${on ? '✓' : owner ?? ''}
                  </button>
                `;
              })}
            </div>
          </section>
          <section>
            <h3>${t('표정')} <small>${t(FACES.find((f) => f.id === face).name)}</small></h3>
            <div className="cup-faces">
              ${FACES.map(
                (f) => html`
                  <button
                    key=${f.id}
                    type="button"
                    className=${'cup-face' + (f.id === face ? ' is-on' : '')}
                    aria-label=${t(f.name)}
                    aria-pressed=${f.id === face}
                    onClick=${() => onChange({ face: f.id })}
                  >
                    <img src=${faceIcon(f.id, color)} alt="" />
                  </button>
                `,
              )}
            </div>
          </section>
          <section>
            <h3>${t('컵에 담을 것')}</h3>
            <div className="cup-drinks">
              ${DRINKS.map(
                (d) => html`
                  <button
                    key=${d.id}
                    type="button"
                    className=${'cup-drink' + (d.id === drink ? ' is-on' : '')}
                    aria-pressed=${d.id === drink}
                    onClick=${() => onChange({ drink: d.id })}
                  >
                    <i style=${{ background: d.color }}></i>${t(d.name)}
                  </button>
                `,
              )}
            </div>
          </section>
          <section className="cup-photo">
            <${PhotoPicker} className="btn btn-white" onPhoto=${(p) => onChange({ photo: p })} onError=${onError}>${photo ? t('사진 바꾸기') : t('사진 넣기')}<//>
            ${photo && html`<button type="button" className="btn btn-white" onClick=${() => onChange({ photo: null })}>${t('사진 빼기')}</button>`}
            <button type="button" className="btn btn-red" onClick=${onClose}>${t('다 골랐어요')}</button>
          </section>
        </div>
      </div>
    </div>
  `;
}
