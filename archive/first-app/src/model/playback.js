// 재생: 지난 시간을 "몇 번째 줄의 어디쯤"으로 바꾼다
import { isBackstage, pathLength } from "./path.js";
import { shownPath } from "./show.js";

const SPEED = 6; // 1초에 넘버 6칸
const PAUSE = 800; // 줄마다 도착한 뒤 멈추는 시간(밀리초)

const moveTime = (length) => Math.min(4, Math.max(1, length / SPEED)) * 1000; // 1초보다 짧거나 4초보다 길지 않게

// 줄마다 가장 긴 길의 길이. 무대 뒤로 가는 길은 보이지 않으니 기다리지 않는다.
export function rowLengths(show) {
  return show.cues.map((cue) => {
    const paths = Object.keys(cue.moves).map((id) => shownPath(show, id, cue.id));
    return Math.max(0, ...paths.filter((p) => !isBackstage(p)).map(pathLength));
  });
}

export function playbackAt(ms, lengths) {
  let left = ms;
  for (let index = 0; index < lengths.length; index++) {
    const time = moveTime(lengths[index]);
    if (left < time + PAUSE) return { index, progress: Math.min(1, left / time), done: false };
    left -= time + PAUSE;
  }
  return { index: lengths.length - 1, progress: 1, done: true };
}
