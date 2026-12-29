import { useMemo } from "react";
import { bubbleSpot, chooseSide, noteY, pageAt, pagesOf, speechAt, textWidth, wrapText } from "../model/stage/bubble.js";
import { endOf, membersOf } from "../model/flow/flow.js";
import { upLabelY } from "./StageFloor.jsx";

const FONT = 16; // styles.css의 .bubble 글자 크기와 같아야 한다
const LINE = 20; // 줄 높이
const PAD = 7;
const WIDTH = 13; // 한 줄에 들어가는 글자 수
const ROWS = 2; // 한 번에 보여 주는 줄 수. 긴 대사는 이만큼씩 넘어간다
const SAMPLES = 12; // 대사 하나를 이만큼 나눠서 본다. 드문드문 보면 걷는 도중에 남을 가리는 것을 놓친다

// 지금 하는 대사를 말하는 사람 옆에, 지문과 효과는 무대 위쪽에 띄운다
// spotAt(id, t)는 그 순간 그 사람의 자리를, walkDots(t)는 그 순간 보이는 화살표 위의 점들을 그림(SVG) 좌표로 알려 준다
// scale과 backstage는 spotAt, walkDots의 답을 바꾸는 값이다
export default function Bubbles({ show, act, scale, backstage, now, at, spotAt, walkDots, dotSize, view, faded }) {
  const { bubbles, notes } = speechAt(act.items, at);
  const noteAt = noteY(view.y, upLabelY(show.stage, scale));
  const bounds = { left: view.x + 4, right: view.x + view.width - 4, top: noteAt + 8, bottom: view.y + view.height - 4 }; // 지금 보이는 범위
  const ownerOf = (line) => show.groups.find((g) => g.id === line.groupId) ?? show.people.find((p) => p.id === line.personId);

  const middle = (ids, t) => {
    const spots = ids.map((id) => spotAt(id, t));
    const mean = (key) => spots.reduce((sum, s) => sum + s[key], 0) / spots.length;
    return { x: mean("x"), y: mean("y") };
  };
  const dotBox = (id, t) => {
    const { x, y } = spotAt(id, t);
    return { x: x - dotSize, y: y - dotSize, width: dotSize * 2, height: dotSize * 2 };
  };

  const boxAt = (bubble, time) => ({ ...bubble.size, ...bubbleSpot(bubble.side, bubble.size, middle(bubble.speakers, time), bubble.gap, bounds) });

  // 말풍선의 크기와 방향. 모든 사람의 자리를 여러 순간씩 봐야 해서 오래 걸린다
  // 재생 중에는 1초에 60번 그리지만, 하는 대사가 그대로면 전에 정한 것을 쓴다
  const speaking = bubbles.flat().map((line) => line.id).join();
  const chosen = useMemo(chooseSides, [show, act, speaking, scale, backstage, view.x, view.y, view.width, view.height]);
  const placed = chosen.map((bubble) => ({ ...bubble, rows: pageAt(bubble.pages, (at - bubble.t) / bubble.d), box: boxAt(bubble, now) }));

  function chooseSides() {
    const done = []; // 먼저 놓은 말풍선. 뒤의 것이 이것도 피한다
    for (const lines of bubbles) done.push(chooseOne(lines, done));
    return done;
  }

  function chooseOne(lines, done) {
    const owners = lines.map(ownerOf).filter(Boolean);
    const speakers = [...new Set(lines.flatMap(membersOf))];
    const name = speakers.length > 1 ? owners.map((o) => o.name).join("·") : null;
    const pages = pagesOf(wrapText(lines[0].text, WIDTH, Infinity), ROWS);
    const size = {
      width: Math.max(...pages.flat().map(textWidth), Math.min(WIDTH, textWidth(name ?? "") * 0.85), 1.5) * FONT + PAD * 2,
      height: (pages[0].length + (name ? 1 : 0)) * LINE + PAD * 1.4,
    };

    const { t, d } = lines[0];
    const last = Math.min(...lines.map(endOf));
    const ys = speakers.map((id) => spotAt(id, t).y);
    const gap = (Math.max(...ys) - Math.min(...ys)) / 2 + dotSize + 11; // 여럿이면 앞뒤로 선 만큼 더 띄운다
    const moments = Array.from({ length: SAMPLES + 1 }, (_, i) => t + ((last - t) * i) / SAMPLES).map((time) => ({
      at: middle(speakers, time),
      others: [...show.people.map((p) => dotBox(p.id, time)), ...done.map((b) => boxAt(b, time)), ...walkDots(time).map(({ x, y }) => ({ x: x - 10, y: y - 10, width: 20, height: 20 }))],
    }));
    return { id: lines[0].id, t, d, pages, name, size, speakers, gap, side: chooseSide(size, moments, gap, bounds), color: owners[0]?.color ?? "#777" };
  }

  return (
    <g className="bubbles" opacity={faded ? 0.3 : 1}>
      {notes.length > 0 && <text className="stage-note" x={view.x + view.width / 2} y={noteAt}>{wrapText(notes.map((n) => n.text).join(" · "), 38, 1)[0]}</text>}
      {placed.map(({ id, rows, name, speakers, side, color, box }) => (
        <g key={id} className="bubble" stroke={color}>
          <rect {...box} rx="5" />
          {speakers.length === 1 && <path d={tail(side, box, spotAt(speakers[0], now), dotSize)} />}
          <text x={box.x + box.width / 2} y={box.y + PAD * 0.7 - 5}>
            {name && <tspan className="bubble-name" x={box.x + box.width / 2} dy={LINE} fill={color}>{wrapText(name, WIDTH, 1)[0]}</tspan>}
            {rows.map((row, i) => <tspan key={i} x={box.x + box.width / 2} dy={LINE}>{row}</tspan>)}
          </text>
        </g>
      ))}
    </g>
  );
}

// 말풍선에서 말하는 사람 쪽으로 나온 꼬리
function tail(side, box, at, dotSize) {
  const near = (value, from, length) => Math.min(from + length - 10, Math.max(from + 10, value));
  const reach = dotSize + 3;
  if (side.startsWith("up") || side.startsWith("down")) {
    const x = near(at.x, box.x, box.width);
    const y = side.startsWith("up") ? box.y + box.height : box.y;
    return `M${x - 4} ${y}L${at.x} ${at.y + (side.startsWith("up") ? -reach : reach)}L${x + 4} ${y}`;
  }
  const y = near(at.y, box.y, box.height);
  const x = side === "left" ? box.x + box.width : box.x;
  return `M${x} ${y - 4}L${at.x + (side === "left" ? -reach : reach)} ${at.y}L${x} ${y + 4}`;
}
