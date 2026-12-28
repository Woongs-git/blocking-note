// 메트로놈의 계산. 소리는 useMetronome.js가 낸다
import { clamp } from "../stage/stage.js";

export const BPM = { min: 30, max: 300, first: 100 }; // 1분에 몇 박

// 적은 글을 빠르기로 읽는다. 숫자가 아니면 쓰던 값(old)을 지킨다
export function readBpm(text, old = BPM.first) {
  const bpm = Math.round(Number(text));
  return bpm > 0 ? clamp(bpm, BPM.min, BPM.max) : old;
}

// 적은 글을 첫 박의 초로 읽는다. length: 노래의 길이(초). 빈칸도 숫자가 아닌 것으로 본다
export function readFirstBeat(text, old, length) {
  const seconds = text.trim() ? Number(text) : NaN;
  return Number.isNaN(seconds) ? old : clamp(Math.round(seconds * 100) / 100, 0, length);
}

const BAR = 4; // 4분의 4박: 한 마디에 네 박

// 노래의 from초부터 to초 전까지 울릴 박들 { at(노래의 몇 초), strong(마디의 첫 박인지) }
// firstBeat: 첫 박이 노래의 몇 초인지. 그 앞에서는 울리지 않는다
export function beatsIn({ bpm, firstBeat = 0 }, from, to) {
  const beat = 60 / readBpm(bpm);
  const beats = [];
  for (let k = Math.max(0, Math.ceil((from - firstBeat) / beat)); k < (to - firstBeat) / beat; k += 1) beats.push({ at: firstBeat + k * beat, strong: k % BAR === 0 });
  return beats;
}
