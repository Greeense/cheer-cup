// React와 htm을 한곳에서 꺼내 쓰기.
// React·ReactDOM은 index.html이 vendor/의 브라우저용 파일로 먼저 불러온다 (window.React, window.ReactDOM).
// htm은 JSX 대신 쓰는 도구다: html`<div class="a">${x}</div>` 처럼 쓴다 (빌드 필요 없음).
import htm from 'htm';

export const React = window.React;
export const ReactDOM = window.ReactDOM;
export const html = htm.bind(React.createElement);
export const { useState, useEffect, useLayoutEffect, useRef, useCallback, useMemo } = React;

export const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
