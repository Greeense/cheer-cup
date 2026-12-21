// 게임 화면의 보드판 자리. Three.js 그림판(canvas) 하나를 두고 3D 장면을 붙인다.
import { html, useEffect, useRef } from '../lib.js';
import { t } from '../lang/lang.js';
import { BoardScene } from '../scene/scene.js';
import { pixelRatio, onStageResize } from '../stage.js';

// people의 position이 말이 처음 서 있는 칸이다 (이어 하기면 저장된 칸)
export function BoardView({ map, cells, people, quality, onReady }) {
  const boxRef = useRef(null);
  const canvasRef = useRef(null);

  useEffect(() => {
    const box = boxRef.current;
    const scene = new BoardScene(canvasRef.current, { map, board: cells, players: people, quality });
    const fit = () => scene.setSize(box.clientWidth, box.clientHeight, pixelRatio(quality));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(box);
    const off = onStageResize(fit);
    onReady(scene);
    return () => {
      ro.disconnect();
      off();
      scene.dispose();
    };
  }, []);

  return html`
    <div className="board-view" ref=${boxRef}>
      <canvas ref=${canvasRef} aria-label=${t('3D 보드판')}></canvas>
    </div>
  `;
}
