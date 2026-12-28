import { useLayoutEffect, useState } from "react";
import { rulerMarks } from "../model/stage/camera.js";

const DOWN = 12; // 아래 자의 두께. styles.css의 .stage-area와 같다
const SIDE = 15; // 왼쪽 자의 두께

// 무대 화면의 아래와 왼쪽에 붙는 자. 가로는 센터가 0, 세로는 다운 끝이 0이다
// 무대 그림(SVG)은 칸에 맞춰 늘었다 줄었다 하므로, 그림의 자리를 화면 픽셀로 바꿔서 그린다
export default function Rulers({ svgRef, view, scale, stage }) {
  const [size, setSize] = useState(null); // 무대 그림이 차지한 칸의 크기(픽셀)

  useLayoutEffect(() => {
    const svg = svgRef.current;
    const measure = () => setSize({ width: svg.clientWidth, height: svg.clientHeight });
    measure();
    const watcher = new ResizeObserver(measure);
    watcher.observe(svg);
    return () => watcher.disconnect();
  }, []);

  if (!size) return null;
  const fit = Math.min(size.width / view.width, size.height / view.height); // 그림 1칸이 몇 픽셀인지
  const meter = scale * fit;
  const centerX = size.width / 2 - (view.x + view.width / 2) * fit; // 센터의 자리
  const downY = size.height / 2 + (500 - view.y - view.height / 2) * fit; // 다운 끝의 자리
  const half = stage.width / 2;

  return (
    <>
      <svg className="measure down" aria-hidden="true">
        <rect className="on-stage" x={centerX - half * meter} width={stage.width * meter} height={DOWN} />
        {rulerMarks(-centerX / meter, (size.width - centerX) / meter, meter).map(({ at, big }) => (
          <g key={at} transform={`translate(${centerX + at * meter} 0)`} className={Math.abs(at) > half ? "off" : undefined}>
            <line y2={big ? DOWN : 4} />
            {big && <text x="3" y="10">{Math.abs(at)}</text>}
          </g>
        ))}
      </svg>
      <svg className="measure left" aria-hidden="true">
        <rect className="on-stage" y={downY - stage.depth * meter} width={SIDE} height={stage.depth * meter} />
        {rulerMarks((downY - size.height) / meter, downY / meter, meter).map(({ at, big }) => (
          <g key={at} transform={`translate(0 ${downY - at * meter})`} className={at < 0 || at > stage.depth ? "off" : undefined}>
            <line x1={SIDE} x2={SIDE - (big ? SIDE : 4)} />
            {big && at >= 0 && <text x="1" y="-2">{at}</text>}
          </g>
        ))}
      </svg>
      <span className="measure-unit" title="단위: 미터">m</span>
    </>
  );
}
