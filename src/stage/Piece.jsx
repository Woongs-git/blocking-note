export const PIECE_COLOR = "#8a6a3a"; // 대도구의 막대와 길. 배역의 색과 겹치지 않는 나무색

import { labelSpot } from "../model/stage/piece.js";

// 무대 위의 대도구 그림
function Shape({ piece, scale, ...rest }) {
  const w = piece.w * scale;
  const d = piece.d * scale;
  if (piece.shape === "round") return <ellipse rx={w / 2} ry={d / 2} {...rest} />;
  if (piece.shape === "free") return <polygon points={piece.points.map((p) => `${p.x * w},${-p.y * d}`).join(" ")} {...rest} />;
  return <rect x={-w / 2} y={-d / 2} width={w} height={d} rx="2" {...rest} />;
}

const placeOf = (piece, scale) => `translate(${piece.x * scale} ${500 - piece.y * scale})`;

export default function Piece({ piece, scale, picked }) {
  const label = labelSpot(piece);
  return (
    <g data-piece={piece.id} className={picked ? "piece picked" : "piece"} transform={placeOf(piece, scale)}>
      <title>{piece.name}</title>
      <g transform={`rotate(${piece.angle})`}>
        <Shape piece={piece} scale={scale} className="hit" />{/* 얇은 벽도 잡기 쉽게 보이지 않는 테두리를 두른다 */}
        <Shape piece={piece} scale={scale} className="body" />
      </g>
      <text x={label.x * scale} y={5 - label.y * scale}>{piece.name}</text>
    </g>
  );
}

// 고른 대도구의 손잡이. 네 귀퉁이는 크기, 위의 동그라미는 방향
export function PieceHandles({ piece, scale, below }) {
  const w = (piece.w * scale) / 2;
  const d = (piece.d * scale) / 2;
  const side = below ? 1 : -1;
  return (
    <g className="handles" transform={`${placeOf(piece, scale)} rotate(${piece.angle})`}>
      <line y1={side * d} y2={side * (d + 26)} />
      <circle data-handle="turn" className="turn" cy={side * (d + 32)} r="8" />
      {[[-1, 1], [1, 1], [1, -1], [-1, -1]].map(([i, j]) => (
        <rect key={`${i}${j}`} data-handle={`${i},${j}`} x={i * w - 6} y={-j * d - 6} width="12" height="12" rx="2" />
      ))}
    </g>
  );
}

// 그리는 중인 모양. piece는 네모나 원, line은 직접 그리는 선, corners는 눌러서 찍은 꼭짓점
export function PieceSketch({ piece, line, corners, scale }) {
  const at = (p) => `${p.x * scale},${500 - p.y * scale}`;
  return (
    <g className="sketch">
      {piece && <g transform={placeOf(piece, scale)}><Shape piece={piece} scale={scale} /></g>}
      {line && <polyline points={line.map(at).join(" ")} />}
      {corners.length > 0 && <circle cx={corners[0].x * scale} cy={500 - corners[0].y * scale} r="8" />}
    </g>
  );
}
