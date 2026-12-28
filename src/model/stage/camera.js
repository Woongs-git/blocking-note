// 무대의 어디를 얼마나 크게 볼지. view는 { zoom: 배율, x, y: 보이는 범위의 왼쪽 위 }
// 그림을 통째로 늘리지 않고 1미터의 길이만 늘린다. 그래서 확대해도 점과 글자는 같은 크기다
import { clamp, wingsOf } from "./stage.js";

const FLOOR = 500; // 다운 끝의 y
const MAX_ZOOM = 5;
export const FULL = { zoom: 1, x: 0, y: 0 }; // 백스테이지와 객석까지 전부. 자리는 fitView가 맞춘다

// 센터가 늘 한가운데 오도록 양옆을 넓은 쪽 윙만큼 비워 둔다
const sideOf = (stage) => stage.width / 2 + Math.max(...Object.values(wingsOf(stage)));

// 배율이 1일 때 1미터가 그림에서 몇 칸인지
export const stageScale = (stage) => Math.min(1200 / (sideOf(stage) * 2), 500 / stage.depth);

export const viewSize = (stage) => ({ width: 1280, height: stage.depth * stageScale(stage) + 150 });

// 배율과 자리가 무대를 벗어나지 않게 한다
export function fitView(view, stage) {
  const { width, height } = viewSize(stage);
  const zoom = clamp(view.zoom, 1, MAX_ZOOM);
  const scale = stageScale(stage);
  const side = 640 + sideOf(stage) * scale * (zoom - 1);
  const top = FLOOR - stage.depth * scale * zoom - 70;
  return { zoom, x: clamp(view.x, -side, side - width), y: clamp(view.y, top, FLOOR + 80 - height) };
}

// 기본 화면. 연기하는 무대(stage)가 꽉 차고 양옆 윙까지 보인다. seen: 백스테이지까지 넣은 크기
const ABOVE = 30; // 업 끝 위의 글자 자리
const BELOW = 50; // 다운 끝 아래의 글자와 자의 자리
export function homeView(stage, seen) {
  const { width, height } = viewSize(seen);
  const scale = stageScale(seen);
  const zoom = Math.min((height - ABOVE - BELOW) / (stage.depth * scale), width / (sideOf(stage) * 2 * scale));
  return fitView({ zoom, x: -width / 2, y: FLOOR + BELOW - height }, seen);
}

// at(보이는 범위 안의 자리)에 있는 것이 그대로 있게 확대한다
export function zoomAt(view, zoom, at, stage) {
  const from = fitView(view, stage);
  const next = clamp(zoom, 1, MAX_ZOOM);
  const ratio = next / from.zoom;
  return fitView({
    zoom: next,
    x: (from.x + at.x) * ratio - at.x,
    y: FLOOR - (FLOOR - from.y - at.y) * ratio - at.y,
  }, stage);
}

// box(그림 좌표의 네모)가 가운데에 꽉 차게 확대한다
export function zoomToBox(view, box, stage) {
  const { width, height } = viewSize(stage);
  const from = fitView(view, stage);
  const zoom = clamp(from.zoom * Math.min(width / box.width, height / box.height), 1, MAX_ZOOM);
  const ratio = zoom / from.zoom;
  return fitView({
    zoom,
    x: (box.x + box.width / 2) * ratio - width / 2,
    y: FLOOR - (FLOOR - box.y - box.height / 2) * ratio - height / 2,
  }, stage);
}

export function moveView(view, by, stage) {
  const from = fitView(view, stage);
  return fitView({ ...from, x: from.x + by.x, y: from.y + by.y }, stage);
}

// 자의 [숫자 간격, 작은 눈금 간격] (미터)
const RULER = [[0.5, 0.1], [1, 0.5], [2, 1], [5, 1], [10, 5]];

// from에서 to미터까지의 자 눈금. meter는 1미터가 화면에서 몇 픽셀인지. big인 눈금에 숫자를 적는다
export function rulerMarks(from, to, meter) {
  const [step, small] = RULER.find(([step]) => step * meter >= 36) ?? RULER.at(-1);
  const marks = [];
  // 0.1을 계속 더하면 0.30000000000000004처럼 어긋나서, 몇 번째 눈금인지를 정수로 센다
  for (let n = Math.ceil(from / small); n * small <= to; n++) {
    marks.push({ at: Math.round(n * small * 10) / 10 + 0, big: n % Math.round(step / small) === 0 });
  }
  return marks;
}

export function viewBox(view, stage) {
  const { width, height } = viewSize(stage);
  const { x, y } = fitView(view, stage);
  return `${x} ${y} ${width} ${height}`;
}
