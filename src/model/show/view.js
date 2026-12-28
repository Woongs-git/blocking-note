// 새로고침해도 보던 곳으로 돌아오게, 몇 장의 언제를 보고 있었는지 읽는다
import { totalOf } from "../flow/flow.js";
import { clamp } from "../stage/stage.js";

// 막대를 지워 장이 짧아졌을 때, "지금"이 장의 끝을 넘지 않게 한다
export const nowIn = (show, actIndex, now) => clamp(now, 0, totalOf(show.acts[actIndex].items));

export function readView(show, text) {
  const start = { actIndex: 0, now: 0 };
  try {
    const { actIndex, now } = JSON.parse(text);
    if (!show.acts[actIndex] || !Number.isFinite(now)) return start;
    return { actIndex, now: nowIn(show, actIndex, now) };
  } catch {
    return start; // 기억한 것이 없거나 읽을 수 없다
  }
}
