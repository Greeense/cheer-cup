// 카드 고르기와 미션 화면, 다음 차례 띠 뒤에 천천히 흐르는 무늬 (2026-12-22 승은 요청). 모양은 images/party-pattern.svg, 진하기는 popup.css의 .flow.
import { html, useState } from '../lib.js';

const FLOW_MS = 16000; // 무늬 한 칸(480px)을 흘러가는 시간. popup.css의 flow-drift와 같아야 한다

export function Flow() {
  // 카드 고르기에서 미션 화면으로 바뀔 때 무늬가 튀지 않게, 늘 같은 시계에 맞춰 시작한다
  const [at] = useState(() => -(performance.now() % FLOW_MS) + 'ms');
  return html`<div className="flow" style=${{ '--flow-at': at }} aria-hidden="true"></div>`;
}
