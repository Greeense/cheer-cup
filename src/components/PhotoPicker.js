// 누르면 사진 파일을 고르는 버튼. 고른 사진은 작게 줄여서 onPhoto(사진)로 돌려준다.
import { html, useRef } from '../lib.js';
import { t } from '../lang/lang.js';
import { shrinkPhoto } from '../photo.js';

export function PhotoPicker({ className, label, style, onPhoto, onError, children }) {
  const inputRef = useRef(null);
  const pick = async (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // 같은 사진을 다시 골라도 되게
    if (!file) return;
    try {
      onPhoto(await shrinkPhoto(file));
    } catch {
      onError(t('이 사진은 열 수 없어요. JPG나 PNG 사진으로 골라 주세요.'));
    }
  };
  return html`
    <button type="button" className=${className} aria-label=${label} style=${style} onClick=${() => inputRef.current.click()}>${children}</button>
    <input ref=${inputRef} type="file" accept="image/*" hidden onChange=${pick} />
  `;
}
