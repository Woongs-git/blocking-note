import Piece from "../stage/Piece.jsx";
import StageFloor from "../stage/StageFloor.jsx";
import { stageScale } from "../model/stage/camera.js";
import { positionAt } from "../model/stage/act.js";
import { fullPiece } from "../model/stage/piece.js";
import { clamp } from "../model/stage/stage.js";

// 목록에서 고른 공연의 첫 장. 장을 시작할 때의 배역과 대도구를 보여 주기만 한다
export default function ShowPreview({ show }) {
  const { stage, people, acts: [act] } = show;
  const scale = stageScale(stage);
  const top = 500 - stage.depth * scale;
  const dotSize = clamp(scale * 0.4, 8, 21);
  // 백스테이지는 보여 주지 않으므로 거기서 기다리는 배역과 대도구도 뺀다
  const onStage = (id) => {
    const spot = positionAt(act, id, 0, stage);
    return spot && spot.y <= stage.depth ? spot : null;
  };
  // 공연 화면처럼 넓은 것부터 그려서 작은 대도구가 위에 오게 한다
  const pieces = act.setPieces.filter((p) => onStage(p.id)).map((p) => ({ ...fullPiece(p), ...onStage(p.id) })).sort((a, b) => b.w * b.d - a.w * a.d);

  return (
    <svg className="home-stage" viewBox={`-640 ${top - 30} 1280 ${500 - top + 170}`} aria-hidden="true">
      <StageFloor stage={stage} scale={scale} numbered={false} />
      <g key={show.id} className="cast">
        {pieces.map((piece) => <Piece key={piece.id} piece={piece} scale={scale} />)}
        {people.map(({ id, name, mark, color }) => {
          const spot = onStage(id);
          const label = mark ?? [...name].slice(0, 4).join("");
          return spot && (
            <g key={id} className="dot" transform={`translate(${spot.x * scale} ${500 - spot.y * scale})`}>
              <circle r={dotSize} className="body" fill={color} />
              <text y={dotSize * 0.3} fontSize={dotSize * ([0.86, 0.86, 0.86, 0.62][label.length] ?? 0.55)}>{label}</text>
            </g>
          );
        })}
      </g>
    </svg>
  );
}
