// 노래의 시간(초)과 막대의 때를 잇는다. 파일은 musicStore.js가 따로 갖고 있다
import { secondsAt, timeAtSecond } from "./flow.js";

export { secondsAt, timeAtSecond };

const DRIFT = 0.1; // 초. 이보다 조금 어긋난 것은 눈에 띄지 않는다
// heard: 지금 들리는 소리의 때. 화면의 때(now)와 어긋나면 소리에 맞춘다. 소리가 안 나면 null
export function syncTime(now, heard) {
  return heard === null || Math.abs(secondsAt(now - heard)) < DRIFT ? now : heard;
}

// 창고의 파일 이름표(ids) 가운데 저장된 글(texts) 어디에도 적혀 있지 않은 것
// 공연의 모양을 따지지 않고 글자로 찾는다. 그래야 읽지 못해 따로 남겨 둔 공연의 음악도 지키게 된다
export const unusedFiles = (ids, texts) => ids.filter((id) => !texts.some((text) => text.includes(id)));

// ── 시간 눈금 ──
const STEPS = [1, 2, 5, 10, 15, 30, 60]; // 몇 초마다 적을지
const LABEL_ROOM = 55; // 글자 하나에 필요한 폭(픽셀)

// width: 1초의 폭(픽셀)
export const tickStep = (width) => STEPS.find((step) => step * width >= LABEL_ROOM) ?? STEPS.at(-1);
// from초부터 length초 동안의 눈금들
export function ticksOf(length, step, from = 0) {
  const first = Math.ceil(from / step - 0.001);
  const last = Math.floor((from + length) / step + 0.001);
  return Array.from({ length: Math.max(0, last - first + 1) }, (_, i) => (first + i) * step);
}
export const clockText = (seconds) => lengthText(Math.floor(seconds + 0.001)); // 소수 계산이 아주 조금 모자라도 그 초로 본다

// 75 → "1:15"
export const lengthText = (seconds) => `${Math.floor(Math.round(seconds) / 60)}:${String(Math.round(seconds) % 60).padStart(2, "0")}`;
