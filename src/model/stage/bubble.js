// 무대 위 말풍선: 누구의 말을, 몇 줄로, 어느 쪽에 띄울지 정한다
import { EPS, endOf, membersOf } from "../flow/flow.js";
import { clamp } from "./stage.js";

// 한글은 한 칸, 영어·숫자·빈칸·문장 부호는 반 칸쯤 차지한다
export const textWidth = (text) => [...text].reduce((sum, c) => sum + (c.charCodeAt(0) < 0x2e80 && c !== "…" ? 0.55 : 1), 0);

// SVG의 글은 저절로 줄이 바뀌지 않아서 직접 나눈다
export function wrapText(text, width, maxLines) {
  const lines = [""];
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const joined = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (textWidth(joined) <= width) {
      lines[lines.length - 1] = joined;
      continue;
    }
    if (lines.at(-1)) lines.push("");
    for (const c of word) { // 한 낱말이 한 줄보다 길면 글자에서 나눈다
      if (textWidth(lines.at(-1) + c) > width) lines.push("");
      lines[lines.length - 1] += c;
    }
  }
  return lines.length > maxLines ? [...lines.slice(0, maxLines - 1), `${lines[maxLines - 1]}…`] : lines;
}

// 줄들을 count줄씩 나눈다. 뒤에 글이 더 있으면 끝에 …을 붙인다
export function pagesOf(rows, count) {
  const pages = [];
  for (let i = 0; i < rows.length; i += count) pages.push(rows.slice(i, i + count));
  return pages.map((page, i) => (i < pages.length - 1 ? [...page.slice(0, -1), `${page.at(-1)}…`] : page));
}

// 대사를 share(0~1)만큼 말했을 때 보여 줄 쪽. 글이 많은 쪽을 오래 보여 준다
// 5를 더하는 것은 몇 글자만 남은 쪽도 읽을 틈을 주려는 것이다
export function pageAt(pages, share) {
  const weights = pages.map((rows) => rows.reduce((sum, row) => sum + textWidth(row), 5));
  let left = share * weights.reduce((sum, w) => sum + w, 0);
  return pages.find((_, i) => (left -= weights[i]) < 0) ?? pages.at(-1);
}

// t에 하고 있는 말. bubbles는 말풍선마다 대사 막대들(다 같이 하는 같은 말은 하나로), notes는 지문·음향·조명
export function speechAt(items, t) {
  const running = items.filter((i) => i.type === "line" && i.t <= t + EPS && endOf(i) > t + EPS).sort((a, b) => a.t - b.t);
  const bubbles = [];
  for (const line of running.filter((l) => membersOf(l).length > 0)) {
    const together = bubbles.find((b) => b[0].text === line.text && Math.abs(b[0].t - line.t) < EPS);
    if (together) together.push(line);
    else bubbles.push([line]);
  }
  return { bubbles, notes: running.filter((l) => membersOf(l).length === 0) };
}

const SIDES = ["up", "down", "right", "left", "up-right", "up-left", "down-right", "down-left"]; // 앞에 있을수록 먼저 고른다
const CORNER = 14; // 비스듬한 자리가 사람 위에 걸치는 폭

// 말풍선 네모의 왼쪽 위 자리. gap은 사람의 한가운데에서 떨어질 거리
export function bubbleSpot(side, { width, height }, at, gap, bounds) {
  const [first, second] = side.split("-"); // "down-right"는 아래쪽에서 오른쪽으로 치우친 자리
  let x = at.x - width / 2;
  let y = at.y - height / 2;
  if (first === "up") y = at.y - gap - height;
  if (first === "down") y = at.y + gap;
  if (first === "left") x = at.x - gap - width;
  if (first === "right") x = at.x + gap;
  if (second === "left") x = at.x + CORNER - width;
  if (second === "right") x = at.x - CORNER;
  return { x: clamp(x, bounds.left, bounds.right - width), y: clamp(y, bounds.top, bounds.bottom - height) };
}

const covered = (a, b) =>
  Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x)) *
  Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));

// 가장 덜 가리는 쪽을 고른다. moments는 말하는 동안의 몇 순간 [{ at, others: 가리면 안 되는 네모들 }]
// 한 대사 동안 같은 쪽을 쓰려고 여러 순간을 한꺼번에 본다. 재생 중에 말풍선이 이쪽저쪽으로 튀지 않게
export function chooseSide(size, moments, gap, bounds) {
  const hidden = (side) =>
    moments.reduce((sum, { at, others }) => {
      const box = { ...size, ...bubbleSpot(side, size, at, gap, bounds) };
      return sum + others.reduce((s, other) => s + covered(box, other), 0);
    }, 0);
  return SIDES.reduce((best, side) => (hidden(side) < hidden(best) - 1 ? side : best));
}

// 지문을 적을 높이(글자 밑줄의 y). 보이는 범위(top)의 위쪽이고, "업" 글자(label)와 겹치면 그 바로 아래다
export function noteY(top, label) {
  const y = top + 32;
  return y > label - 20 && y < label + 24 ? label + 30 : y;
}
