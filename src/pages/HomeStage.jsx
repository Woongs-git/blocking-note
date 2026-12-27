import StageFloor from "../stage/StageFloor.jsx";

const STAGE = { width: 12, depth: 8 };
// 첫 화면에서 한 번 걸어가는 배우들. 길은 그림의 칸으로 적었다(무대 가운데 끝이 0 500). wait: 몇 초 뒤에 출발하는지
const WALKS = [
  { name: "햄릿", color: "#c94a2c", from: [-280, 385], path: "M-280 385C-200 270 -120 270 -60 185", wait: 0.4 },
  { name: "왕비", color: "#2f855a", from: [285, 95], path: "M285 95C215 135 165 240 95 270", wait: 1.1 },
  { name: "왕", color: "#2b6cb0", from: [-130, 445], path: "M-130 445C-40 440 70 410 180 390", wait: 1.8 },
];

// 첫 화면의 무대 그림. 진짜 공연이 아니라 앱이 무엇을 하는지 보여 주는 그림이다
export default function HomeStage() {
  return (
    <svg className="home-stage" viewBox="-480 -40 960 920" aria-hidden="true">
      <StageFloor stage={STAGE} numbered={false} />
      {WALKS.map(({ name, color, from, path, wait }) => (
        <g key={name} style={{ "--wait": `${wait}s` }}>
          <g className="walk" stroke={color}>
            <path className="halo" d={path} pathLength="1" />
            <path d={path} pathLength="1" />
          </g>
          <circle className="from" cx={from[0]} cy={from[1]} r="7" fill={color} />
          <g className="dot" style={{ offsetPath: `path("${path}")` }}>
            <circle className="body" r="25" fill={color} />
            <text y="6" fontSize="18">{name}</text>
          </g>
        </g>
      ))}
      <g className="says">
        <path d="M-22 108h150v46h-128l-26 20 4 -20z" stroke={WALKS[0].color} strokeWidth="1.5" />
        <text x="53" y="137">죽느냐, 사느냐</text>
      </g>
    </svg>
  );
}
