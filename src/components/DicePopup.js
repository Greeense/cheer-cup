// 주사위 창: 화면 전체에서 3D 주사위를 손가락이나 마우스로 잡아서 던진다. 놓으면 굴러가서 숫자를 알려 준다.
// 끌지 않고 톡 누르기만 해도 굴러간다.
import { html, useEffect, useRef, useState } from '../lib.js';
import { DiceView } from '../scene/dice.js';
import { pixelRatio, onStageResize } from '../stage.js';
import { play } from '../sound/sound.js';
import { Medal } from './TurnList.js';
import { t, who } from '../lang/lang.js';

const josa = (v) => (v === 2 || v === 4 || v === 5 ? '가' : '이');

export function DicePopup({ person, phase, value, onRoll, viewRef, quality }) {
  const canvasRef = useRef(null);
  const pointer = useRef(null); // 주사위를 잡고 있는 손가락(마우스) 번호
  const [held, setHeld] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const view = new DiceView(canvas, { quality });
    view.onHit = (power) => play('dice', { power });
    const fit = () => view.setSize(canvas.clientWidth, canvas.clientHeight, pixelRatio(quality));
    fit();
    const off = onStageResize(fit);
    viewRef.current = view;
    return () => {
      off();
      viewRef.current = null;
      view.dispose();
    };
  }, []);

  const grab = (e) => {
    if (phase !== 'ready' || pointer.current !== null || e.button > 0) return;
    if (!viewRef.current?.grab(e.clientX, e.clientY)) return;
    pointer.current = e.pointerId;
    e.currentTarget.setPointerCapture(e.pointerId); // 주사위 밖이나 창 밖으로 나가도 계속 잡고 있게
    setHeld(true);
    play('grab');
  };
  const drag = (e) => {
    if (e.pointerId === pointer.current) viewRef.current?.drag(e.clientX, e.clientY);
  };
  const drop = (e, roll) => {
    if (e.pointerId !== pointer.current) return;
    pointer.current = null;
    setHeld(false);
    if (!roll) {
      viewRef.current?.cancel();
      return;
    }
    viewRef.current?.release();
    onRoll();
  };
  // 마우스·터치는 위에서 다 처리한다. 여기는 화면 읽기 프로그램처럼 "누르기"만 보내는 경우.
  const press = (e) => {
    if (e.detail === 0 && pointer.current === null) onRoll();
  };

  const hint =
    phase === 'rolling' ? t('데굴데굴…')
    : phase === 'result' ? t('{n}{josa} 나왔어요! {n}칸 이동', { n: value, josa: josa(value) })
    : held ? t('놓으면 굴러가요!')
    : t('주사위를 잡아서 휙 던져요');

  return html`
    <div className="overlay dice-overlay" role="dialog" aria-label=${t('주사위 굴리기')}>
      <button
        type="button"
        className=${'dice-button' + (held ? ' is-held' : '')}
        disabled=${phase !== 'ready'}
        aria-label=${t('주사위 굴리기')}
        onPointerDown=${grab}
        onPointerMove=${drag}
        onPointerUp=${(e) => drop(e, true)}
        onPointerCancel=${(e) => drop(e, false)}
        onClick=${press}
      >
        <canvas ref=${canvasRef}></canvas>
      </button>
      <div className="dice-head">
        <${Medal} person=${person} size=${72} />
        <h2>${t('{name}님 차례예요', { name: who(person) })}</h2>
      </div>
      <p className=${'dice-hint' + (phase === 'result' ? ' is-result' : '')}>
        ${hint}
        ${phase === 'ready' && !held && html`<small>${t('톡 눌러도 굴러가요')}</small>`}
      </p>
    </div>
  `;
}
