import Hall from "./Hall.jsx";
import { stageScale } from "../model/stage/camera.js";
import { gridLines, numberEvery, wingsOf } from "../model/stage/stage.js";

// 무대 바닥 그림. grid는 격자 한 칸의 크기(미터), 0이면 긋지 않는다. back은 보여 줄 백스테이지의 깊이(미터). numbered는 아래쪽에 객석 대신 미터 숫자를 적을지(공연 화면에는 자가 있어서 적지 않는다). scale은 1미터가 그림에서 몇 칸인지. 확대하면 커진다
const numberStep = (width) => (width > 24 ? 4 : width < 8 ? 1 : 2);

// "업" 글자의 높이. 지문이 이 글자를 피한다
export const upLabelY = (stage, scale) => 500 - stage.depth * scale - 8;

export default function StageFloor({ stage, back = 0, grid = 1, scale = stageScale(stage), numbered = true }) {
  const width = stage.width * scale;
  const height = stage.depth * scale;
  const top = 500 - height; // 그림(SVG)은 y가 아래로 커진다. 다운 끝이 500이다
  const wings = wingsOf(stage);
  const [left, right] = [wings.left * scale, wings.right * scale]; // 하수 윙, 상수 윙

  const numbers = [];
  for (let x = 0; x <= stage.width / 2; x += numberStep(stage.width)) numbers.push(x);

  const { columns, rows } = grid ? gridLines(stage, grid) : { columns: [], rows: [] };
  const hasNumber = ({ at }) => !numbered && at % numberEvery(grid, scale) === 0; // 미리보기는 작아서 줄에 적지 않는다

  return (
    <g className="floor">
      {/* 바닥 가운데에 조명이 떨어진다. 두 색은 모드마다 styles.css에 있다 */}
      <defs>
        <radialGradient id="floor-light" cx="0.5" cy="0.45" r="0.75">
          <stop offset="0" className="lit" />
          <stop offset="1" className="unlit" />
        </radialGradient>
      </defs>
      {back > 0 && (
        <>
          <rect x={-width / 2 - left} y={top - back * scale} width={left + width + right} height={back * scale} className="wing" />
          <text x={-width / 3} y={top - back * scale + 24}>백스테이지</text>
        </>
      )}
      <rect x={-width / 2 - left} y={top} width={left} height={height} className="wing" />
      <rect x={width / 2} y={top} width={right} height={height} className="wing" />
      <rect x={-width / 2} y={top} width={width} height={height} className="boards" fill="url(#floor-light)" />
      <g className="grid">
        {columns.map(({ at, strong }) => <line key={`x${at}`} className={strong ? "strong" : undefined} x1={at * scale} x2={at * scale} y1={top} y2="500" />)}
        {rows.map(({ at, strong }) => <line key={`y${at}`} className={strong ? "strong" : undefined} x1={-width / 2} x2={width / 2} y1={500 - at * scale} y2={500 - at * scale} />)}
      </g>
      <line x1="0" x2="0" y1={top} y2="500" className="center-line" />
      <g className="grid-numbers">
        {columns.filter(hasNumber).map(({ at }) => <text key={`x${at}`} x={at * scale} y="494">{Math.abs(at)}</text>)}
        {rows.filter(hasNumber).map(({ at }) => <text key={`y${at}`} x="0" y={505 - at * scale}>{at}</text>)}
      </g>
      {!numbered && <Hall half={(stage.width / 2) * stageScale(stage)} zoom={scale / stageScale(stage)} />}
      <text x={-width / 2 - left / 2} y="490">하수</text>
      <text x={width / 2 + right / 2} y="490">상수</text>
      <text x="0" y={upLabelY(stage, scale)}>업 (무대 안쪽)</text>
      <text x="0" y={numbered ? 564 : 524}>다운 (객석 쪽){numbered && " · 숫자는 미터"}</text>
      {numbered && numbers.map((x) => <text key={x} x={x * scale} y="530">{x}</text>)}
      {numbered && numbers.slice(1).map((x) => <text key={-x} x={-x * scale} y="530">{x}</text>)}
    </g>
  );
}
