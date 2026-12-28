import { memo } from "react";
import { HALL_DEPTH, ROWS, aisleX, backWallY, rowY, seatRows, wallX } from "../model/stage/seats.js";

const TOP = 9; // 무대 끝에서 벽이 시작하는 자리
const SIDES = [-1, 1]; // 하수 쪽, 상수 쪽

// 위에서 내려다본 극장 안: 벽, 통로, 좌석, 문, 부스. 창이 낮으면 무대 가까운 쪽만 보인다
// memo: 재생하는 동안 무대는 계속 다시 그려지지만, 객석은 크기가 바뀔 때만 다시 그린다
export default memo(function Hall({ half, zoom }) {
  // 좌석이 수백 개라서 하나씩 그리지 않고 선 두 개로 이어 그린다
  const seats = seatRows(half).flat();
  const cushions = seats.map(({ x, y }) => `M${x - 6} ${y + 2}h12v9h-12z`).join("");
  const backs = seats.map(({ x, y }) => `M${x - 10} ${y + 5}v7q0 5 5 5h10q5 0 5 -5v-7`).join(""); // 팔걸이와 등받이. 무대를 보고 앉는다

  const [front, back] = [wallX(half, TOP), wallX(half, HALL_DEPTH)];
  const walls = `M${-half} ${TOP}H${-front}L${-back} ${HALL_DEPTH}Q0 ${backWallY(half, 0) * 2 - HALL_DEPTH} ${back} ${HALL_DEPTH}L${front} ${TOP}H${half}`;
  const aisle = aisleX(half);
  const steps = SIDES.flatMap((side) => Array.from({ length: ROWS }, (_, row) => `M${side * aisle} ${rowY(half, row, aisle) + 10}h0`)).join("");
  const alongWall = (side, y) => `${side * wallX(half, y)} ${y}`;

  return (
    <g className="hall" transform={`translate(0 500) scale(${zoom})`}>
      <defs>
        <linearGradient id="hall-light" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="near" />
          <stop offset="1" className="far" />
        </linearGradient>
      </defs>
      <path d={walls} className="walls" fill="url(#hall-light)" />
      <rect x={-half} y="0" width={half * 2} height="7" className="lip" />
      {SIDES.map((side) => (
        <g key={side}>
          <path d={`M${side * aisle} ${TOP + 12}V${backWallY(half, aisle) - 4}`} className="aisle" />
          <path d={`M${side * aisle - 15} ${backWallY(half, aisle)}h30`} className="door" />
          <path d={`M${alongWall(side, 60)}L${alongWall(side, 92)}`} className="exit" />
        </g>
      ))}
      <path d={steps} className="steps" />
      <path d={cushions} className="cushion" />
      <path d={backs} className="back" />
      <rect x="-80" y={HALL_DEPTH - 10} width="160" height="32" rx="3" className="booth" />
      <text x="0" y={HALL_DEPTH + 11}>음향·조명 부스</text>
    </g>
  );
});
